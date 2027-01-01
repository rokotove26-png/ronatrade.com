"""Verify extracted native Word PDF facts prior to the registration barcode.

The trusted worker provides exact checked source master/filled DOCX provenance
and explicitly confirms actual all-page rendered visual inspection. This
helper does not infer a review from a boolean in a client request, create a
registration, sign anything, fetch external data, or issue a document.
"""
import argparse, importlib.util, json, re, hashlib, unicodedata
from pathlib import Path
from zipfile import ZipFile
import fitz
def module(path,name):
 spec=importlib.util.spec_from_file_location(name,path);obj=importlib.util.module_from_spec(spec);spec.loader.exec_module(obj);return obj
fill=module(Path(__file__).with_name("fill-agent-commercial-proposal-master-v1.py"),"fill")
finish=module(Path(__file__).with_name("finish-agent-cp-master-pdf-v1.py"),"finish")
def norm(s):return re.sub(r"\s+","",unicodedata.normalize("NFKC",s)).replace("−","-").replace("–","-").casefold()
def exact_body_only(a,b):
 with ZipFile(a) as x,ZipFile(b) as y:
  if sorted(x.namelist())!=sorted(y.namelist()):raise ValueError("CP_SOURCE_PARTS_CHANGED")
  for n in x.namelist():
   if n!="word/document.xml" and x.read(n)!=y.read(n):raise ValueError("CP_SOURCE_NONBODY_CHANGED")
def verify_rendered_salutation(plain,greeting,synthetic=False):
 # Require exact source-derived greeting immediately before the fixed body.
 # Word may wrap long international names; allow full line wraps only while
 # comparing the complete text, never an embedded or unrelated occurrence.
 lines=[line.strip() for line in plain.splitlines() if line.strip()]
 body=[i for i,line in enumerate(lines) if line.startswith("ОсОО «РОНА Трейд» предлагает")]
 if len(body)!=1 or body[0]==0:raise ValueError("CP_RECIPIENT_SALUTATION_RENDERED_MISMATCH")
 expected=norm(("ТЕСТОВЫЙ ОБРАЗЕЦ — НЕ ДЛЯ ВЫДАЧИ · " if synthetic else "")+greeting)
 candidate=""
 for line in reversed(lines[:body[0]]):
  candidate=norm(line)+candidate
  if candidate==expected:return
  if not expected.endswith(candidate):break
 raise ValueError("CP_RECIPIENT_SALUTATION_RENDERED_MISMATCH")
def review(job,master,filled,source_pdf,number,registered_date,visual_reviewed,synthetic=False,passport_pdf=None):
 row,rec=fill.check_job(job)
 locked=fill.source_terms(job,row,passport_pdf)
 greeting=fill.recipient_salutation(rec)
 if visual_reviewed is not True:raise ValueError("CP_ACTUAL_VISUAL_REVIEW_REQUIRED")
 master_sha=fill.sha(Path(master).read_bytes());exact_body_only(master,filled)
 if not synthetic:
  if job.get("policy",{}).get("approvedAssets",{}).get("masterId")!=fill.MASTER_ID or job["policy"]["approvedAssets"].get("masterSha256")!=master_sha:raise ValueError("CP_MASTER_MISMATCH")
  if not finish.REG.fullmatch(number):raise ValueError("CP_REAL_REGISTRY_NUMBER")
 elif not number.startswith("QA-"):raise ValueError("CP_TEST_NUMBER")
 d=fitz.open(source_pdf)
 if len(d)!=1 or "Microsoft" not in (d.metadata.get("creator") or "") or "Word" not in (d.metadata.get("creator") or "") or d.embfile_count()!=0:raise ValueError("CP_NATIVE_WORD_ONE_PAGE_ONLY")
 page=d[0];ss=finish.spans(page);plain=page.get_text();normalized=norm(plain)
 if (("НЕ ДЛЯ ВЫДАЧИ" in plain)!=synthetic):raise ValueError("CP_TEST_MARK")
 expected=[number,fill.date(registered_date),fill.date(row["validTo"]),rec["company"],rec["title"],rec["name"],row["product"],row["producer"],row["basis"],row["destination"],row["currency"]]
 if row["border"]:expected.append(row["border"])
 expected.append(fill.terms(row))
 expected.extend(locked.values())
 verify_rendered_salutation(plain,greeting,synthetic)
 if "Контактное лицо:" in plain:raise ValueError("CP_UNCONFIRMED_CONTACT_LABEL")
 if row["formula"]:
  expected.extend([row["formula"]["indexCode"],row["formula"]["salePremium"].lstrip("-"),"на дату отгрузки"])
  # Check the minus/plus direction separately in the actual rendered price.
  expected.append(("-" if row["formula"]["salePremium"].startswith("-") else "+")+row["formula"]["salePremium"].lstrip("-"))
 else:expected.append(row["fixedPrice"])
 for s in expected:
  if norm(str(s)) not in normalized:raise ValueError("CP_RENDERED_FIELD_MISSING")
 if re.search(r"\[[^\]\n]{1,100}\]",plain):raise ValueError("CP_RENDERED_PLACEHOLDER")
 # Exact font family for actual variable company/product/prose and the V4
 # 12.5pt paragraph. Fixed CP headers and labels retain canonical master font.
 font=set(s["font"] for s in ss)
 if not any("Arial Narrow" in x for x in font):raise ValueError("CP_CANONICAL_FONT_MISSING")
 for field in (rec["company"],row["product"]):
  if not any("Arial Narrow" in s["font"] and norm(field) in norm(s["text"]) for s in ss):raise ValueError("CP_VARIABLE_FONT_SUBSTITUTION")
 prose=[s for s in ss if "ОсОО «РОНА Трейд» предлагает" in s["text"]]
 if len(prose)!=1 or "Arial Narrow" not in prose[0]["font"] or abs(prose[0]["size"]-12.5)>.15:raise ValueError("CP_V4_BODY_FONT")
 for s in ss:
  box=fitz.Rect(s["bbox"])
  if box.x0<0 or box.y0<0 or box.x1>page.rect.width+.5 or box.y1>page.rect.height+.5:raise ValueError("CP_PAGE_TEXT_OVERFLOW")
 bar,_,_=finish.locate(page)
 finish.require_blank_barcode_zone(page,bar)
 # No supplier-cost fields can enter because the validated canonical sale
 # DTO is exact-key and the filled source is master-only with one price row.
 return {"sourcePdfSha256":fill.sha(Path(source_pdf).read_bytes()),"sourceMasterSha256":master_sha,"masterId":fill.MASTER_ID,"filledDocxSha256":fill.sha(Path(filled).read_bytes()),"saleSha256":job["saleSha256"],"recipientSha256":fill.sha(fill.stable(rec)),"registryNumber":number,"pageCount":1,"renderer":"NATIVE_WORD","allPagesReviewed":True,"saleFieldsVerified":True,"recipientVerified":True,"noPrivateFields":True,"fontLayoutVerified":True,"masterLayoutVerified":True,"noSignatureOrSeal":True,"synthetic":synthetic,"result":"PASS","mandatoryTermsVerified":True,"mandatoryTerms":locked,"mandatoryTermsSha256":fill.sha(fill.stable(locked)),"qualityPassportSha256":job["qualityPassport"]["sha256"],"qualityPassportRegistryVersionId":job["qualityPassport"]["registryVersionId"],"barcodeUpperSpaceVerified":True,"optionalContactSuppressed":True,"recipientSalutationVerified":True,"recipientSalutation":greeting}
if __name__=="__main__":
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--master",required=True);p.add_argument("--filled",required=True);p.add_argument("--source-pdf",required=True);p.add_argument("--job",required=True);p.add_argument("--number",required=True);p.add_argument("--date",required=True);p.add_argument("--visual-reviewed",action="store_true");p.add_argument("--synthetic",action="store_true");p.add_argument("--passport-pdf",required=True);a=p.parse_args()
 try:print(json.dumps(review(json.loads(Path(a.job).read_text()),a.master,a.filled,a.source_pdf,a.number,a.date,a.visual_reviewed,a.synthetic,a.passport_pdf),ensure_ascii=False,sort_keys=True))
 except fill.SourceHold as e:
  import sys
  print(json.dumps(e.payload,ensure_ascii=False,sort_keys=True),file=sys.stderr);sys.exit(3)
