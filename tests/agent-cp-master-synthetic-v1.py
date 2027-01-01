"""Private template/asset-free regression for one real-shape synthetic job."""
from pathlib import Path
import tempfile, hashlib, json, importlib.util, sys
from zipfile import ZipFile
from lxml import etree
import fitz
from PIL import Image,ImageDraw
def module(path,name):
 spec=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root/"scripts"))
fill=module(root/"scripts/fill-agent-commercial-proposal-master-v1.py","fill")
finish=module(root/"scripts/finish-agent-cp-master-pdf-v1.py","finish")
W=fill.W;A=fill.A
def e(p,n):return etree.SubElement(p,A+n)
def ctrl(p,alias):
 s=e(p,"sdt");pr=e(s,"sdtPr");e(pr,"alias").set(A+"val",alias);rpr=e(pr,"rPr");e(rpr,"sz").set(A+"val","22")
 t=e(e(e(s,"sdtContent"),"r"),"t");t.text="["+alias+"]";return s
def fixture(path):
 doc=etree.Element(A+"document",nsmap={"w":W});body=e(doc,"body")
 p=e(body,"p");e(e(p,"r"),"t").text="КП-";ctrl(p,"номер")
 for a in ("дд.мм.гггг","дд.мм.гггг","компания","должность, фамилия и инициалы","тема предложения"):ctrl(e(body,"p"),a)
 tbl=e(body,"tbl");outer=e(tbl,"sdt");pr=e(outer,"sdtPr");e(pr,"tag").set(A+"val","товар и базис");e(pr,"alias").set(A+"val","товар и базис");content=e(outer,"sdtContent")
 for _ in range(4):
  s=e(content,"sdt");e(s,"sdtPr");row=e(e(s,"sdtContent"),"tr")
  for a in ("товар","ГОСТ или ТУ, производитель","базис","станция или пункт","цена","валюта"):ctrl(e(e(row,"tc"),"p"),a)
 for a in ("паспорт качества, инспекция","вид вагонов, норма загрузки","период или число дней","налоги, тариф, пошлины","аванс, остаток, срок","перечень для покупателя"):ctrl(e(body,"p"),a)
 p=e(body,"p");e(e(p,"r"),"t").text="Контактное лицо:\xa0";ctrl(p,"имя, телефон, e-mail")
 with ZipFile(path,"w") as z:z.writestr("word/document.xml",etree.tostring(doc));z.writestr("word/header1.xml",b"QA PRIVATE-FREE SOURCE HEADER")
def job(formula):
 r={"product":"QA PRODUCT","producer":"QA MAKER","originCountryCode":"AA","destinationCountryCode":"BB","destination":"QA DEST","border":"QA BORDER","basis":"DAP","currency":"USD","unit":"TONNE","transport":"RAIL","minimumWagons":1,"formula":None,"fixedPrice":"750","validFrom":"2027-01-01","validTo":"2027-01-31","buyerPayments":[{"advancePercent":100,"balancePercent":0,"balanceTrigger":None}],"paymentDeadlineBankingDays":None}
 if formula:r.update(formula={"indexCode":"QA_INDEX_FOR_TEST","salePremium":"280.123456","pricingDateBasis":"SHIPMENT_DATE"},fixedPrice=None,buyerPayments=[{"advancePercent":20,"balancePercent":80,"balanceTrigger":"DAP_DELIVERY"},{"advancePercent":0,"balancePercent":100,"balanceTrigger":"DAP_DELIVERY"}],paymentDeadlineBankingDays=5)
 j={"masterId":fill.MASTER_ID,"product":r["product"],"recipient":{"company":"QA COMPANY","title":"Генеральный директор","name":"Тестов Алексей Петрович"},"offers":[r]};j["saleSha256"]=fill.sha(fill.stable(j["offers"]));return j
def bad(fn):
 try:fn()
 except ValueError:return
 raise AssertionError("fail-closed check missing")
assert fill.recipient_salutation({"name":"Тестов Алексей Петрович"})=="Уважаемый Алексей Петрович!"
assert fill.recipient_salutation({"name":"Тестова Анна Петровна"})=="Уважаемая Анна Петровна!"
assert fill.recipient_salutation({"name":"Тестов Алексей Ильич"})=="Уважаемый Алексей Ильич!"
for name in ("Тестов Алексей","Тестов А. П.","Lee Sam","Тестов Алексей Алиев","Тестова Анна","Тестов Алексей Ким"):
 assert fill.recipient_salutation({"name":name})=="Здравствуйте, "+name+"!"
review=module(root/"scripts/review-agent-cp-native-pdf-v1.py","review")
fixed="ОсОО «РОНА Трейд» предлагает Вашей компании поставку нефтепродуктов"
greeting=fill.recipient_salutation({"name":"Тестов Алексей Петрович"})
review.verify_rendered_salutation("QA recipient\n"+greeting+"\n"+fixed,greeting)
review.verify_rendered_salutation("QA recipient\nУважаемый Алексей\nПетрович!\n"+fixed,greeting)
for wrong in (greeting+"\nQA PRODUCT\n"+fixed,"QA recipient\nНеверное обращение!\n"+fixed,"QA recipient\n"+fixed+"\n"+greeting,"QA recipient\nextra "+greeting+"\n"+fixed):
 bad(lambda:review.verify_rendered_salutation(wrong,greeting))
with tempfile.TemporaryDirectory() as td:
 d=Path(td);source=d/"master.docx";fixture(source)
 from reportlab.pdfgen import canvas
 from reportlab.pdfbase import pdfmetrics
 from reportlab.pdfbase.ttfonts import TTFont
 from reportlab.lib.pagesizes import A4
 pdfmetrics.registerFont(TTFont("QA","/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"))
 passport=d/"QA-passport.pdf";pc=canvas.Canvas(str(passport),pagesize=A4);pc.setFont("QA",9)
 for x,y,t in [(57,700,"RONA-DOC-2099-000001"),(57,650,"Product standard"),(57,635,"ГОСТ 1234-2099")]:pc.drawString(x,y,t)
 pc.showPage();pc.save()
 def source_context(j):
  r=j["offers"][0];j["qualityPassport"]={"saleSha256":j["saleSha256"],"registryId":"00000000-0000-4000-8000-000000000001","registryVersionId":"00000000-0000-4000-8000-000000000002","registryNumber":"RONA-DOC-2099-000001","sha256":fill.sha(passport.read_bytes()),"filename":passport.name,"product":r["product"],"producer":r["producer"],"originCountryCode":r["originCountryCode"]};return j
 for form in (False,True):
  n="formula" if form else "fixed";j=source_context(job(form));output=d/(n+".docx")
  result=fill.fill(source,j,"QA-2027-000001","2027-01-01",output,True,passport);assert result["nonBodyPartsIdentical"] and result["oneProductRow"]
  with ZipFile(output) as z:
   rootxml=etree.fromstring(z.read("word/document.xml"));txt=" ".join(rootxml.xpath("//w:t/text()",namespaces=fill.NS));assert "QA COMPANY" in txt and "Тестов Алексей Петрович" in txt and "Уважаемый Алексей Петрович!" in txt and "QA PRODUCT" in txt and not rootxml.xpath("//w:sdt",namespaces=fill.NS)
   assert "ГОСТ 1234-2099" in txt and "01–31.01.2027" in txt and "Товар и ж/д доставка до QA DEST (DAP)" in txt and "Паспорт качества RONA-DOC-2099-000001" in txt and "Контактное лицо:" not in txt
   assert len(rootxml.xpath("//w:tr",namespaces=fill.NS))==1 and z.read("word/header1.xml")==b"QA PRIVATE-FREE SOURCE HEADER"
   if form:assert "QA_INDEX_FOR_TEST" in txt and "280.123456" in txt and "на дату отгрузки" in txt
   else:assert "750" in txt and "100% предоплата" in txt
  bad(lambda:fill.fill(source,j,"RONA-DOC-2027-000001","2027-01-01",d/"bad.docx",False,passport))
  tampered=dict(j,saleSha256="0"*64);bad(lambda:fill.fill(source,tampered,"QA-2027-000001","2027-01-01",d/"bad.docx",True,passport))
  # Missing required evidence yields retryable structured failure, not a document.
  for altered,reason in [(dict(j,qualityPassport=None),"QUALITY_PASSPORT_SOURCE_REQUIRED"),(dict(j,qualityPassport=dict(j["qualityPassport"],sha256="0"*64)),"QUALITY_PASSPORT_BYTES_MISMATCH"),(dict(j,qualityPassport=dict(j["qualityPassport"],producer="WRONG")),"QUALITY_PASSPORT_SCOPE_MISMATCH")]:
   try:fill.fill(source,altered,"QA-2027-000001","2027-01-01",d/"bad.docx",True,passport);raise AssertionError("mandatory source hold missing")
   except fill.SourceHold as exc:assert exc.payload["code"]=="CP_SOURCE_HOLD" and exc.payload["retryable"] is True and exc.payload["reason"]==reason and set(exc.payload["missingFields"])=={"quality","documents"}
   assert not (d/"bad.docx").exists()
  rr=dict(j["offers"][0],validTo="2026-01-01")
  try:fill.source_terms(j,rr,passport);raise AssertionError("invalid period")
  except fill.SourceHold as exc:assert exc.payload["missingFields"]==["shipmentWindow"]
  rr=dict(j["offers"][0],basis="UNKNOWN")
  try:fill.source_terms(j,rr,passport);raise AssertionError("invalid basis")
  except fill.SourceHold as exc:assert exc.payload["missingFields"]==["priceIncludes"]
 # Native master is private; simulate its signing anchors with standard open
 # test font, no logo or business materials.
 from reportlab.pdfgen import canvas
 from reportlab.pdfbase import pdfmetrics
 from reportlab.pdfbase.ttfonts import TTFont
 from reportlab.lib.pagesizes import A4
 pdf=d/"synthetic.pdf";c=canvas.Canvas(str(pdf),pagesize=A4);width,height=A4
 pdfmetrics.registerFont(TTFont("QA","/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"));c.setFont("QA",9)
 for x,y,t in [(57,250,"QA-2027-000001"),(57,275,"КОМУ"),(57,290,"QA COMPANY"),(57,301,"Генеральный директор QA NAME"),(57,340,"СИНТЕТИЧЕСКИЙ ОБРАЗЕЦ — НЕ ДЛЯ ВЫДАЧИ"),(57,350,"Генеральный директор"),(57,580,"Генеральный директор"),(57,592,"ОсОО «РОНА Трейд»"),(387,592,"Юсупов М.М.")]:c.drawString(x,height-y,t)
 c.setLineWidth(.5);c.line(232,height-597,377,height-597);c.showPage();c.save()
 # Two structurally valid title candidates must fail closed.
 amb=d/"ambiguous.pdf";ambc=canvas.Canvas(str(amb),pagesize=A4);ambc.setFont("QA",9)
 for x,y,t in [(57,570,"Генеральный директор"),(57,580,"Генеральный директор"),(57,592,"ОсОО «РОНА Трейд»"),(387,592,"Юсупов М.М."),(57,610,"Контактное лицо: —")]:ambc.drawString(x,height-y,t)
 ambc.setLineWidth(.5);ambc.line(232,height-597,377,height-597);ambc.showPage();ambc.save()
 with fitz.open(amb) as ad:
  bad(lambda:finish.locate(ad[0]))
 u=d/"barcode.pdf";att=finish.prepare(pdf,"QA-2027-000001",u,{},True);assert att["barcodeVerified"] and 250<att["barcodeRect"][1]<330 and att["barcodeRect"][3]<att["signatureRect"][1]
 for n in ("sig","seal"):
  im=Image.new("RGBA",(350,350));draw=ImageDraw.Draw(im);draw.ellipse((35,35,315,315),outline=(40,65,123,180),width=10);im.save(d/(n+".png"))
 profile={"signatureSha256":finish.sha((d/"sig.png").read_bytes()),"sealDerivedSha256":finish.sha((d/"seal.png").read_bytes())}
 approval={"approved":True,"synthetic":True,"unsignedSha256":att["unsignedSha256"],"registryNumber":"QA-2027-000001"}
 bad(lambda:finish.overlay(u,d/"sig.png",d/"seal.png",profile,dict(approval,unsignedSha256="0"*64),d/"bad.pdf",True))
 done=finish.overlay(u,d/"sig.png",d/"seal.png",profile,approval,d/"signed.pdf",True);assert all(done[k] for k in ("barcodeVerified","textIdentity","pageBoxesIdentity","outsideOverlayIdentity","overlayNoReflow","positionsVerified","alphaVerified"))
 # A versioned source lock envelope is independently bound to actual bytes,
 # verified upper barcode geometry and both historical fixed-size contracts.
 compose=module(root/"scripts/compose-agent-cp-worker-proof-v1.py","compose")
 rv={"sourcePdfSha256":fill.sha(pdf.read_bytes()),"synthetic":True,"registryNumber":"QA-2027-000001","masterId":fill.MASTER_ID,"sourceMasterSha256":"1"*64,"saleSha256":"2"*64,"recipientSha256":"3"*64,"renderer":"NATIVE_WORD","pageCount":1,"result":"PASS","mandatoryTerms":{"quality":"QA quality","documents":"QA documents","shipment":"QA shipment","priceIncludes":"QA included"},"qualityPassportSha256":"5"*64,"qualityPassportRegistryVersionId":"00000000-0000-4000-8000-000000000002"}
 rv["mandatoryTermsSha256"]=fill.sha(fill.stable(rv["mandatoryTerms"]))
 rv.update({k:True for k in ("allPagesReviewed","saleFieldsVerified","recipientVerified","noPrivateFields","fontLayoutVerified","masterLayoutVerified","noSignatureOrSeal","mandatoryTermsVerified","barcodeUpperSpaceVerified","optionalContactSuppressed")})
 env=compose.terms_source_proof(rv,att,done,pdf,u,d/"signed.pdf",True)
 assert env["contract"]=="AGENT_CP_SOURCE_TERMS_V1" and env["signedSha256"]==done["signedSha256"] and env["mandatoryTermsSha256"]==rv["mandatoryTermsSha256"]
 bad(lambda:compose.terms_source_proof(dict(rv,mandatoryTermsVerified=False),att,done,pdf,u,d/"signed.pdf",True))
 bad(lambda:compose.terms_source_proof(rv,dict(att,barcodeRect=[10,20,30,40]),done,pdf,u,d/"signed.pdf",True))
 bad(lambda:compose.terms_source_proof(rv,att,done,pdf,u,d/"signed.pdf",False))
 # Existing unsigned/signed proof shapes remain exact and unchanged.
 assert len(compose.proof(rv,att,pdf,u,True))==17 and len(compose.signed_proof(compose.proof(rv,att,pdf,u,True),done,u,d/"signed.pdf",True))==19

print("AGENT_CP_NATIVE_MASTER_SYNTHETIC=PASS fixed/formula, source-locked required terms, structured source holds, omit optional contact, upper Code128, exact nonbody source and 35mm no-reflow overlays")
