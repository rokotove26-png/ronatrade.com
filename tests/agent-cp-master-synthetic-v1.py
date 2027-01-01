"""Private template/asset-free regression for one real-shape synthetic job."""
from pathlib import Path
import tempfile, hashlib, json, importlib.util
from zipfile import ZipFile
from lxml import etree
import fitz
from PIL import Image,ImageDraw
def module(path,name):
 spec=importlib.util.spec_from_file_location(name,path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m
root=Path(__file__).resolve().parents[1]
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
 for a in ("паспорт качества, инспекция","вид вагонов, норма загрузки","период или число дней","налоги, тариф, пошлины","аванс, остаток, срок","перечень для покупателя","имя, телефон, e-mail"):ctrl(e(body,"p"),a)
 with ZipFile(path,"w") as z:z.writestr("word/document.xml",etree.tostring(doc));z.writestr("word/header1.xml",b"QA PRIVATE-FREE SOURCE HEADER")
def job(formula):
 r={"product":"QA PRODUCT","producer":"QA MAKER","originCountryCode":"AA","destinationCountryCode":"BB","destination":"QA DEST","border":"QA BORDER","basis":"DAP","currency":"USD","unit":"TONNE","transport":"RAIL","minimumWagons":1,"formula":None,"fixedPrice":"750","validFrom":"2027-01-01","validTo":"2027-01-31","buyerPayments":[{"advancePercent":100,"balancePercent":0,"balanceTrigger":None}],"paymentDeadlineBankingDays":None}
 if formula:r.update(formula={"indexCode":"QA_INDEX_FOR_TEST","salePremium":"280.123456","pricingDateBasis":"SHIPMENT_DATE"},fixedPrice=None,buyerPayments=[{"advancePercent":20,"balancePercent":80,"balanceTrigger":"DAP_DELIVERY"},{"advancePercent":0,"balancePercent":100,"balanceTrigger":"DAP_DELIVERY"}],paymentDeadlineBankingDays=5)
 j={"masterId":fill.MASTER_ID,"product":r["product"],"recipient":{"company":"QA COMPANY","title":"Генеральный директор","name":"QA NAME"},"offers":[r]};j["saleSha256"]=fill.sha(fill.stable(j["offers"]));return j
def bad(fn):
 try:fn()
 except ValueError:return
 raise AssertionError("fail-closed check missing")
with tempfile.TemporaryDirectory() as td:
 d=Path(td);source=d/"master.docx";fixture(source)
 for form in (False,True):
  n="formula" if form else "fixed";j=job(form);output=d/(n+".docx")
  result=fill.fill(source,j,"QA-2027-000001","2027-01-01",output,True);assert result["nonBodyPartsIdentical"] and result["oneProductRow"]
  with ZipFile(output) as z:
   rootxml=etree.fromstring(z.read("word/document.xml"));txt=" ".join(rootxml.xpath("//w:t/text()",namespaces=fill.NS));assert "QA COMPANY" in txt and "QA NAME" in txt and "QA PRODUCT" in txt and not rootxml.xpath("//w:sdt",namespaces=fill.NS)
   assert len(rootxml.xpath("//w:tr",namespaces=fill.NS))==1 and z.read("word/header1.xml")==b"QA PRIVATE-FREE SOURCE HEADER"
   if form:assert "QA_INDEX_FOR_TEST" in txt and "280.123456" in txt and "на дату отгрузки" in txt
   else:assert "750" in txt and "100% предоплата" in txt
  bad(lambda:fill.fill(source,j,"RONA-DOC-2027-000001","2027-01-01",d/"bad.docx",False))
  tampered=dict(j,saleSha256="0"*64);bad(lambda:fill.fill(source,tampered,"QA-2027-000001","2027-01-01",d/"bad.docx",True))
 # Native master is private; simulate its signing anchors with standard open
 # test font, no logo or business materials.
 from reportlab.pdfgen import canvas
 from reportlab.pdfbase import pdfmetrics
 from reportlab.pdfbase.ttfonts import TTFont
 from reportlab.lib.pagesizes import A4
 pdf=d/"synthetic.pdf";c=canvas.Canvas(str(pdf),pagesize=A4);width,height=A4
 pdfmetrics.registerFont(TTFont("QA","/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"));c.setFont("QA",9)
 for x,y,t in [(57,250,"QA-2027-000001"),(57,290,"QA COMPANY"),(57,300,"СИНТЕТИЧЕСКИЙ ОБРАЗЕЦ — НЕ ДЛЯ ВЫДАЧИ"),(57,320,"Генеральный директор QA NAME"),(57,340,"Генеральный директор"),(57,580,"Генеральный директор"),(57,592,"ОсОО «РОНА Трейд»"),(387,592,"Юсупов М.М."),(57,610,"Контактное лицо: —")]:c.drawString(x,height-y,t)
 c.setLineWidth(.5);c.line(232,height-597,377,height-597);c.showPage();c.save()
 # Two structurally valid title candidates must fail closed.
 amb=d/"ambiguous.pdf";ambc=canvas.Canvas(str(amb),pagesize=A4);ambc.setFont("QA",9)
 for x,y,t in [(57,570,"Генеральный директор"),(57,580,"Генеральный директор"),(57,592,"ОсОО «РОНА Трейд»"),(387,592,"Юсупов М.М."),(57,610,"Контактное лицо: —")]:ambc.drawString(x,height-y,t)
 ambc.setLineWidth(.5);ambc.line(232,height-597,377,height-597);ambc.showPage();ambc.save()
 with fitz.open(amb) as ad:
  bad(lambda:finish.locate(ad[0]))
 u=d/"barcode.pdf";att=finish.prepare(pdf,"QA-2027-000001",u,{},True);assert att["barcodeVerified"]
 for n in ("sig","seal"):
  im=Image.new("RGBA",(350,350));draw=ImageDraw.Draw(im);draw.ellipse((35,35,315,315),outline=(40,65,123,180),width=10);im.save(d/(n+".png"))
 profile={"signatureSha256":finish.sha((d/"sig.png").read_bytes()),"sealDerivedSha256":finish.sha((d/"seal.png").read_bytes())}
 approval={"approved":True,"synthetic":True,"unsignedSha256":att["unsignedSha256"],"registryNumber":"QA-2027-000001"}
 bad(lambda:finish.overlay(u,d/"sig.png",d/"seal.png",profile,dict(approval,unsignedSha256="0"*64),d/"bad.pdf",True))
 done=finish.overlay(u,d/"sig.png",d/"seal.png",profile,approval,d/"signed.pdf",True);assert all(done[k] for k in ("barcodeVerified","textIdentity","pageBoxesIdentity","outsideOverlayIdentity","overlayNoReflow","positionsVerified","alphaVerified"))
print("AGENT_CP_NATIVE_MASTER_SYNTHETIC=PASS fixed/formula, one repeated row, exact nonbody source, reject untrusted hash, rendered Code128 and 35mm no-reflow overlays")
