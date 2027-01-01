"""Populate the exact private RONA personal commercial proposal DOCX master.

This stage has no external I/O, signing, or registration. The caller supplies
an immutable request, trusted approved master hash, reserved registration
number, and an output path. Private source bytes never enter the repository.
The DOCX branding, table geometry, fixed text, artwork, header/footer and every
other ZIP part are retained. The master's placeholder and repeated-item
controls are the only body edits; absent commercial facts are not invented.
"""
import argparse, copy, hashlib, json, re
from collections import Counter
from pathlib import Path
from zipfile import ZipFile
from lxml import etree
from agent_cp_source_terms_v1 import SourceHold, source_terms

MASTER_ID = "RONA-DOC-2026-000081"
W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main"
NS = {"w": W}
A = "{"+W+"}"
HEX = re.compile(r"[0-9a-f]{64}")
FIELDS = {"номер":1,"дд.мм.гггг":2,"компания":1,"должность, фамилия и инициалы":1,
          "тема предложения":1,"товар":1,"ГОСТ или ТУ, производитель":1,"базис":1,
          "станция или пункт":1,"цена":1,"валюта":1,"паспорт качества, инспекция":1,
          "вид вагонов, норма загрузки":1,"период или число дней":1,"налоги, тариф, пошлины":1,
          "аванс, остаток, срок":1,"перечень для покупателя":1,"имя, телефон, e-mail":1}
ROW_KEYS=set("product producer originCountryCode destinationCountryCode destination border basis currency unit transport minimumWagons formula fixedPrice validFrom validTo buyerPayments paymentDeadlineBankingDays".split())
PAY_KEYS={"advancePercent","balancePercent","balanceTrigger"}
FORMULA_KEYS={"indexCode","salePremium","pricingDateBasis"}
PAY_TRIGGER={"SHIPMENT_DATE":"при отгрузке","BORDER_CROSSING":"при пересечении границы","DAP_DELIVERY":"при поставке DAP","DELIVERY":"при поставке","DOCUMENTS_RECEIVED":"при получении документов","PREPAYMENT":"предоплата"}
def sha(b):return hashlib.sha256(b).hexdigest()
def stable(v):return json.dumps(v,ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()
def tag(name):return A+name
def q(node,expr):return node.xpath(expr,namespaces=NS)
def body_font(props):
    # The V4 text standard is applied only to variable content and the
    # actual prose paragraph; fixed design lettering, headings, artwork,
    # table cell sizes/colors, and all non-body parts remain the master.
    fonts=props.find(tag("rFonts"))
    if fonts is None:
        fonts=etree.Element(tag("rFonts"));props.insert(0,fonts)
    for k in ("ascii","hAnsi","eastAsia","cs"):fonts.set(tag(k),"Arial Narrow")
    for k in ("asciiTheme","hAnsiTheme","eastAsiaTheme","cstheme"):fonts.attrib.pop(tag(k),None)

def date(d):
 from datetime import date
 return date.fromisoformat(d).strftime("%d.%m.%Y")
def text_value(v):
 if not isinstance(v,str) or not v.strip() or len(v)>240 or re.search(r"[\x00-\x1f\x7f]",v):raise ValueError("CP_TEXT_FIELD")
 return v
def check_job(job):
 if job.get("masterId")!=MASTER_ID:raise ValueError("CP_MASTER_ID")
 rec=job.get("recipient")
 if not isinstance(rec,dict) or set(rec)!={"company","title","name"}:raise ValueError("CP_RECIPIENT")
 for x in rec.values():text_value(x)
 rows=job.get("offers")
 if not isinstance(rows,list) or len(rows)!=1 or sha(stable(rows))!=job.get("saleSha256"):raise ValueError("CP_SALE_DIGEST")
 r=rows[0]
 if set(r)!=ROW_KEYS or r["product"]!=job.get("product") or r["currency"]!="USD" or r["unit"]!="TONNE":raise ValueError("CP_SALE_SCOPE")
 for k in ("product","producer","destination","basis","validFrom","validTo"):text_value(r[k])
 if r["formula"] is not None:
  f=r["formula"]
  if set(f)!=FORMULA_KEYS or f["pricingDateBasis"]!="SHIPMENT_DATE":raise ValueError("CP_FORMULA_SCOPE")
 elif not re.fullmatch(r"[0-9]+(?:\.[0-9]+)?",r["fixedPrice"]):raise ValueError("CP_PRICE")
 if not r["buyerPayments"] or any(set(p)!=PAY_KEYS or p["advancePercent"]+p["balancePercent"]!=100 or (p["balanceTrigger"] not in PAY_TRIGGER and not (p["advancePercent"]==100 and p["balancePercent"]==0 and p["balanceTrigger"] is None)) for p in r["buyerPayments"]):raise ValueError("CP_PAYMENT")
 return r,rec
def recipient_salutation(rec):
 # The immutable input is explicitly FIO (surname, given name, patronymic).
 # Never infer gender from a given name, job title, or nationality. Only
 # unambiguous conventional Russian patronymic morphology is automated.
 parts=rec["name"].split()
 if len(parts)==3 and all(re.fullmatch(r"[А-ЯЁ][а-яё]+(?:-[А-ЯЁ][а-яё]+)*",p) for p in parts):
  given,patronymic=parts[1:]
  if re.fullmatch(r"[А-ЯЁ][а-яё]*(?:ович|евич)",patronymic) or patronymic in {"Ильич","Фомич","Кузьмич","Лукич","Саввич","Никитич"}:
   return f"Уважаемый {given} {patronymic}!"
  if re.fullmatch(r"[А-ЯЁ][а-яё]*(?:овна|евна|ична|инична)",patronymic):
   return f"Уважаемая {given} {patronymic}!"
 return "Здравствуйте, "+rec["name"]+"!"
def terms(r):
 result=[]
 for p in r["buyerPayments"]:
  if p["advancePercent"]==100:result.append("100% предоплата")
  else:result.append(f"{p['advancePercent']}/{p['balancePercent']} "+PAY_TRIGGER[p["balanceTrigger"]])
 if r["paymentDeadlineBankingDays"]:result.append(f"{r['paymentDeadlineBankingDays']} банк. дн.")
 return "; ".join(result)
def fill(master,job,number,registered_date,output,synthetic=False,passport_pdf=None):
 raw=Path(master).read_bytes();digest=sha(raw)
 if synthetic:
  if not number.startswith("QA-"):raise ValueError("CP_SYNTHETIC_NUMBER")
 else:
  if not re.fullmatch(r"RONA-DOC-[0-9]{4}-[0-9]{6}",number):raise ValueError("CP_REGISTER_NUMBER")
  policy=job.get("policy",{}).get("approvedAssets",{})
  if policy.get("approved") is not True or policy.get("masterId")!=MASTER_ID or policy.get("masterSha256")!=digest:raise ValueError("CP_MASTER_HASH")
 r,rec=check_job(job)
 locked=source_terms(job,r,passport_pdf)
 greeting=recipient_salutation(rec)
 if Path(output).exists():raise ValueError("CP_OUTPUT_EXISTS")
 import io
 z=ZipFile(io.BytesIO(raw))
 doc=etree.fromstring(z.read("word/document.xml"))
 repeated=q(doc,'//w:sdt[w:sdtPr/w:tag[@w:val="товар и базис"]]')
 if len(repeated)!=1:raise ValueError("CP_MASTER_REPEAT")
 outer=repeated[0];items=q(outer,'w:sdtContent/w:sdt')
 if len(items)!=4 or len(q(items[0],'w:sdtContent/w:tr'))!=1:raise ValueError("CP_MASTER_ROW")
 row=copy.deepcopy(q(items[0],'w:sdtContent/w:tr')[0]);outer.getparent().replace(outer,row)
 # In the canonical registration cell the fixed old 'КП-' prefix is replaced
 # by the reserved single authoritative RONA-DOC number (never two numbers).
 exact_num=q(doc,'//w:sdt[w:sdtPr/w:alias[@w:val="номер"]]')
 if len(exact_num)!=1:raise ValueError("CP_MASTER_NUMBER")
 prefix=q(exact_num[0].getparent(),'w:r/w:t[text()="КП-"]')
 if len(prefix)!=1:raise ValueError("CP_MASTER_PREFIX")
 prefix[0].text=""
 price=r["fixedPrice"] if r["formula"] is None else r["formula"]["indexCode"]+(" − " if r["formula"]["salePremium"].startswith("-") else " + ")+r["formula"]["salePremium"].lstrip("-")
 transport=f"ЖД; минимум {r['minimumWagons']} ваг." if r["transport"]=="RAIL" else ("Автомобильный" if r["transport"]=="ROAD" else "")
 if not transport:raise ValueError("CP_TRANSPORT")
 # Mandatory terms are source-locked; absence raises CP_SOURCE_HOLD.
 vals={"номер":[number],"дд.мм.гггг":[date(registered_date),date(r["validTo"])],
       "компания":[rec["company"]],"должность, фамилия и инициалы":[rec["title"]+" "+rec["name"]],
       "тема предложения":[("ТЕСТОВЫЙ ОБРАЗЕЦ — НЕ ДЛЯ ВЫДАЧИ · " if synthetic else "")+greeting],
       "товар":[r["product"]],"ГОСТ или ТУ, производитель":[r["producer"]],
       "базис":[r["basis"]],"станция или пункт":[r["destination"]+((" · "+r["border"]) if r["border"] else "")],
       "цена":[price],"валюта":["USD"],"паспорт качества, инспекция":[locked["quality"]],
       "вид вагонов, норма загрузки":[transport],"период или число дней":[locked["shipment"]],
       "налоги, тариф, пошлины":[locked["priceIncludes"]],"аванс, остаток, срок":[terms(r)],
       "перечень для покупателя":[locked["documents"]],"имя, телефон, e-mail":["—"]}
 if r["formula"] is not None:
  # Keep the fixed design of the price tile. Place the actual reference/date
  # within it; never mislabel quote pricing date as shipment timing.
  f=r["formula"]
  if not re.fullmatch(r"[A-Za-z0-9._/-]{1,20}",f["indexCode"]) or not re.fullmatch(r"-?[0-9]{1,6}(?:[.][0-9]{1,6})?",f["salePremium"]):raise ValueError("CP_FORMULA_LAYOUT_REVIEW_REQUIRED")
  vals["цена"]=[f["indexCode"]+"\n"+("− " if f["salePremium"].startswith("-") else "+ ")+f["salePremium"].lstrip("-")]

 sdts=q(doc,'//w:sdt[w:sdtPr/w:alias]')
 counts=Counter(q(s,'string(w:sdtPr/w:alias/@w:val)') for s in sdts)
 if counts != Counter(FIELDS):raise ValueError("CP_MASTER_FIELD_STRUCTURE")
 seen=Counter()
 for s in sdts:
  alias=q(s,'string(w:sdtPr/w:alias/@w:val)');v=vals[alias][seen[alias]];seen[alias]+=1
  props=q(s,'w:sdtPr/w:rPr');existing=q(s,'w:sdtContent/w:r/w:rPr')
  props=copy.deepcopy(props[0] if props else existing[0]) if props or existing else etree.Element(tag("rPr"))
  for t in q(props,'w:rStyle|w:noProof'):
   props.remove(t)
  body_font(props)
  parent=s.getparent()
  run=etree.Element(tag("r"))
  if r["formula"] is not None and alias in ("цена","валюта"):
   for key in ("sz","szCs"):
    elem=props.find(tag(key))
    if elem is None:elem=etree.SubElement(props,tag(key))
    elem.set(tag("val"),"18" if alias=="цена" else "16")
   spacing=parent.find("./"+tag("pPr")+"/"+tag("spacing"))
   if spacing is not None:
    spacing.set(tag("before"),"40");spacing.set(tag("after"),"0");spacing.set(tag("line"),"190");spacing.set(tag("lineRule"),"exact")
  run.append(props)
  for i,line in enumerate(v.split("\n")):
   if i:etree.SubElement(run,tag("br"))
   t=etree.SubElement(run,tag("t"));t.set("{http://www.w3.org/XML/1998/namespace}space","preserve");t.text=line
  parent.replace(s,run)
  if r["formula"] is not None and alias=="валюта":
   note=etree.SubElement(parent,tag("r"));np=etree.SubElement(note,tag("rPr"))
   for key,val in (("color","D9DCE1"),("sz","15"),("szCs","15")):etree.SubElement(np,tag(key)).set(tag("val"),val)
   etree.SubElement(note,tag("br"));etree.SubElement(note,tag("t")).text="на дату отгрузки"
 # V4's 12.5pt justified normal prose, not a change to the specific CP
 # master title, table or fixed artwork. Locate the one existing paragraph.
 prose=q(doc,'//w:p[w:r/w:t[starts-with(text(),"ОсОО «РОНА Трейд» предлагает")]]')
 if len(prose)!=1 and not synthetic:raise ValueError("CP_MASTER_BODY_PROSE")
 if len(prose)==1:
  pp=prose[0].find(tag("pPr"))
  if pp is None:pp=etree.Element(tag("pPr"));prose[0].insert(0,pp)
  jc=pp.find(tag("jc"))
  if jc is None:jc=etree.SubElement(pp,tag("jc"))
  jc.set(tag("val"),"both")
  for run in q(prose[0],'w:r[w:t]'):
   props=run.find(tag("rPr"))
   if props is None:props=etree.Element(tag("rPr"));run.insert(0,props)
   body_font(props)
   for key,val in (("sz","25"),("szCs","25"),("color","333E50")):
    elem=props.find(tag(key))
    if elem is None:elem=etree.SubElement(props,tag(key))
    elem.set(tag("val"),val)
 if q(doc,'//w:sdt') or q(doc,'//w:t[contains(text(),"[") and contains(text(),"]")]'):
  raise ValueError("CP_MASTER_UNRESOLVED_PLACEHOLDERS")
 # Do not publish an unavailable optional contact as a dash or invent one.
 contact=[x for x in q(doc,"//w:p") if any("Контактное лицо" in (t.text or "") for t in q(x,".//w:t"))]
 if len(contact)!=1:raise ValueError("CP_MASTER_OPTIONAL_CONTACT_STRUCTURE")
 ts=q(contact[0],".//w:t")
 if "".join(t.text or "" for t in ts)!="Контактное лицо:\xa0—":raise ValueError("CP_MASTER_OPTIONAL_CONTACT_VALUE")
 for t in ts:t.text=""
 xml=etree.tostring(doc,xml_declaration=True,encoding="UTF-8",standalone=True)
 with ZipFile(output,"x") as out:
  for info in z.infolist():out.writestr(copy.copy(info),xml if info.filename=="word/document.xml" else z.read(info.filename))
 with ZipFile(output) as out:
  for n in z.namelist():
   if n!="word/document.xml" and z.read(n)!=out.read(n):raise ValueError("CP_MASTER_NONBODY_CHANGED")
 return {"masterSha256":digest,"docxSha256":sha(Path(output).read_bytes()),"synthetic":synthetic,"oneProductRow":True,"nonBodyPartsIdentical":True,"mandatoryTerms":locked,"mandatoryTermsSha256":sha(stable(locked)),"qualityPassportSha256":job["qualityPassport"]["sha256"],"optionalContactSuppressed":True,"recipientSalutation":greeting}
if __name__=="__main__":
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("--master",required=True);p.add_argument("--job",required=True);p.add_argument("--number",required=True);p.add_argument("--date",required=True);p.add_argument("--output",required=True);p.add_argument("--synthetic",action="store_true");p.add_argument("--passport-pdf",required=True)
 a=p.parse_args()
 try:print(json.dumps(fill(a.master,json.loads(Path(a.job).read_text()),a.number,a.date,a.output,a.synthetic,a.passport_pdf),sort_keys=True))
 except SourceHold as e:
  import sys
  print(json.dumps(e.payload,ensure_ascii=False,sort_keys=True),file=sys.stderr);sys.exit(3)
