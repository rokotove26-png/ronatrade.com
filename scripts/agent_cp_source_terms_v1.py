"""Source-locked CP terms; no private service access or authority granting."""
import hashlib, json, re
from datetime import date
from pathlib import Path
from uuid import UUID
import fitz
REG=re.compile(r"RONA-DOC-[0-9]{4}-[0-9]{6}")
class SourceHold(ValueError):
    def __init__(self, fields, reason):
        self.payload={"code":"CP_SOURCE_HOLD","missingFields":sorted(set(fields)),"reason":reason,"retryable":True}
        super().__init__(json.dumps(self.payload,ensure_ascii=False,sort_keys=True))
def hold(fields,reason):raise SourceHold(fields,reason)
def mandatory_sale_terms(r):
    try:
        begin=date.fromisoformat(r["validFrom"]);end=date.fromisoformat(r["validTo"])
        if begin>end:raise ValueError("range")
    except (ValueError,TypeError,KeyError):hold(["shipmentWindow"],"PUBLISHED_VALIDITY_INVALID")
    shipment=(f"{begin.day:02d}–{end.strftime('%d.%m.%Y')}" if (begin.year,begin.month)==(end.year,end.month) else f"{begin.strftime('%d.%m.%Y')}–{end.strftime('%d.%m.%Y')}")
    dest=r.get("destination")
    basis=r.get("basis")
    transport=r.get("transport")
    if not isinstance(dest,str) or not dest.strip() or basis not in {"DAP","FCA","CPT","CIP","FOB","CFR","CIF","EXW","DPU","DDP"} or transport not in {"RAIL","ROAD"}:hold(["priceIncludes"],"PUBLISHED_DELIVERY_TERMS_INVALID")
    # DAP is delivered at the exact named place. Do not invent customs,
    # unloading, insurance or separate freight costs.
    if basis=="DAP":
        mode={"RAIL":"ж/д доставка","ROAD":"автодоставка"}[transport]
        includes=f"Товар и {mode} до {dest} (DAP)"
    else:
        includes=f"Товар на условиях {basis} {dest}"
    return shipment,includes
def get_quality(job,r,passport_pdf):
    q=job.get("qualityPassport")
    fields=["quality","documents"]
    keys={"saleSha256","registryId","registryVersionId","registryNumber","sha256","filename","product","producer","originCountryCode"}
    if not isinstance(q,dict) or set(q)!=keys or not passport_pdf:hold(fields,"QUALITY_PASSPORT_SOURCE_REQUIRED")
    if q["saleSha256"]!=job.get("saleSha256") or any(q[k]!=r.get(k) for k in ("product","producer","originCountryCode")):hold(fields,"QUALITY_PASSPORT_SCOPE_MISMATCH")
    if not all(isinstance(q[k],str) and q[k].strip() for k in keys) or not REG.fullmatch(q["registryNumber"]) or not re.fullmatch(r"[a-f0-9]{64}",q["sha256"]):hold(fields,"QUALITY_PASSPORT_IDENTITY_INVALID")
    try:
        for k in ("registryId","registryVersionId"):
            if str(UUID(q[k]))!=q[k] or UUID(q[k]).int==0:raise ValueError("UUID")
    except (ValueError,TypeError,AttributeError):hold(fields,"QUALITY_PASSPORT_IDENTITY_INVALID")
    if Path(passport_pdf).name!=q["filename"]:hold(fields,"QUALITY_PASSPORT_FILENAME_MISMATCH")
    try:raw=Path(passport_pdf).read_bytes()
    except OSError:hold(fields,"QUALITY_PASSPORT_FILE_MISSING")
    if hashlib.sha256(raw).hexdigest()!=q["sha256"]:hold(fields,"QUALITY_PASSPORT_BYTES_MISMATCH")
    try:
        doc=fitz.open(stream=raw,filetype="pdf")
        if len(doc)<1:hold(fields,"QUALITY_PASSPORT_EMPTY")
        page=doc[0];txt=page.get_text()
        if q["registryNumber"] not in txt:hold(fields,"QUALITY_PASSPORT_REGISTRY_NOT_PRINTED")
        spans=[s for b in page.get_text("dict")["blocks"] if "lines" in b for l in b["lines"] for s in l["spans"] if s["text"].strip()]
        anchors=[s for s in spans if re.search(r"Product standard|Стандарт продукта",s["text"],re.I)]
        standards=[]
        if len(anchors)==1:
            a=fitz.Rect(anchors[0]["bbox"])
            nearby=" ".join(s["text"].strip() for s in spans if a.y0<=s["bbox"][1]<=a.y1+40 and abs(s["bbox"][0]-a.x0)<35)
            standards=list(dict.fromkeys(re.findall(r"(?:СТБ|ГОСТ(?: Р)?|ТУ|ТР ЕАЭС|ТР ТС)\s+[0-9][0-9. /-]*[0-9]",nearby)))
            standards=[x.strip() for x in standards]
        title=[]
        if r["product"]=="СУГ" and any(s["text"].strip()=="СПБТ" and s["bbox"][1]<120 for s in spans):title=["СПБТ"]
        quality=", ".join(title)+(", " if title and standards else "")+"; ".join(standards)
        if not standards:quality="По паспорту качества № "+q["registryNumber"]
        documents="Паспорт качества "+q["registryNumber"]
        return quality,documents
    except SourceHold:raise
    except Exception:hold(fields,"QUALITY_PASSPORT_UNREADABLE")
def source_terms(job,r,passport_pdf):
    failures=[]
    try:quality,documents=get_quality(job,r,passport_pdf)
    except SourceHold as e:failures.append(e.payload)
    try:shipment,includes=mandatory_sale_terms(r)
    except SourceHold as e:failures.append(e.payload)
    if failures:
        if len(failures)==1:hold(failures[0]["missingFields"],failures[0]["reason"])
        exc=SourceHold([f for failure in failures for f in failure["missingFields"]],"MULTIPLE_MANDATORY_SOURCE_FAILURES")
        exc.payload["issues"]=[{"fields":f["missingFields"],"reason":f["reason"]} for f in failures]
        raise exc
    values={"quality":quality,"documents":documents,"shipment":shipment,"priceIncludes":includes}
    invalid=[k if k!="shipment" else "shipmentWindow" for k,v in values.items() if not isinstance(v,str) or not 2<=len(v.strip())<=240 or v.strip() in {"—","–","-","N/A"} or re.search(r"[\x00-\x1f\x7f]",v)]
    if invalid:hold(invalid,"MANDATORY_TERMS_LAYOUT_UNSUPPORTED")
    return values
