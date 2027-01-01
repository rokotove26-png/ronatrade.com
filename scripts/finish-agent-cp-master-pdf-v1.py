"""Non-reflow barcode/signature/seal finishing for the filled exact CP master.

Requires explicit unsigned-file signing approval and a genuinely checked rendered
native template. No service access, authority granting, or automatic signing.
The production worker provides the private assets and exact proof; synthetic
mode requires a visible TEST mark and QA registry number and fake overlays.
"""
import argparse, hashlib, io, json, re
from pathlib import Path
import fitz
from PIL import Image, ImageChops
from reportlab.graphics.barcode import code128
from reportlab.lib.units import mm
HEX=re.compile(r"^[a-f0-9]{64}$")
REG=re.compile(r"^RONA-DOC-[0-9]{4}-[0-9]{6}$")
def sha(b):return hashlib.sha256(b).hexdigest()
def file_bytes(p,expected):
 b=Path(p).read_bytes()
 if not HEX.fullmatch(expected) or sha(b)!=expected:raise ValueError("CP_PRIVATE_ASSET_HASH")
 return b
def derive_seal(master,expected_master,expected_derived):
 # Exact approved JPEG unmatte, no crop, redraw, scaling or signature use.
 import numpy as np
 raw=file_bytes(master,expected_master);im=Image.open(io.BytesIO(raw)).convert("RGB")
 a=np.asarray(im,dtype=np.int32);alpha=255-a.min(axis=2);alpha[alpha<=4]=0
 rgb=np.where(alpha[...,None]>0,255-np.rint((255-a)*255/np.maximum(alpha[...,None],1)).astype(int),255).clip(0,255).astype("uint8")
 out=io.BytesIO();Image.fromarray(np.dstack([rgb,alpha.astype(np.uint8)]),"RGBA").save(out,format="PNG",optimize=False,compress_level=6)
 result=out.getvalue()
 if sha(result)!=expected_derived:raise ValueError("CP_CANONICAL_SEAL_DERIVATION_HASH")
 return result
def as_png(raw):
 im=Image.open(io.BytesIO(raw))
 if im.mode!="RGBA" or im.width!=im.height or im.getchannel("A").getextrema()[0]!=0:raise ValueError("CP_ALPHA_SQUARE")
 out=io.BytesIO();im.save(out,format="PNG",optimize=False,compress_level=6)
 if Image.open(io.BytesIO(out.getvalue())).tobytes()!=im.tobytes():raise ValueError("CP_OVERLAY_PIXEL_CHANGED")
 return out.getvalue()
def spans(page):
 return [s for b in page.get_text("dict")["blocks"] if "lines" in b for l in b["lines"] for s in l["spans"] if s["text"].strip()]
def locate(page):
 ss=spans(page)
 # The addressee may also be a general director (even another
 # Yusupov). Locate the exact standalone issuer title in the canonical
 # issuer block, not a substring or the first occurrence in reading order.
 # The company and signatory share a row, with the title just above them
 # and the optional contact (if present) immediately below. Reject multiple viable blocks.
 boxes=lambda predicate:[fitz.Rect(s["bbox"]) for s in ss if predicate(s["text"].strip())]
 directors=boxes(lambda t:t=="Генеральный директор")
 issuers=boxes(lambda t:t=="ОсОО «РОНА Трейд»")
 names=boxes(lambda t:re.fullmatch(r"Юсупов\s*М[.]\s*М[.]",t) is not None)
 contacts=boxes(lambda t:t.startswith("Контактное лицо:"))
 candidates=[]
 for l in directors:
  for i in issuers:
   if abs(i.x0-l.x0)>2 or not 5<=i.y0-l.y0<=22:continue
   for n in names:
    if n.x0-i.x1<100 or abs(n.y0-i.y0)>3:continue
    # Optional contact paragraph may be entirely absent. The independent
    # canonical issuer company/title/name and designated line remain mandatory.
    if not contacts:candidates.append((l,n,None))
    else:
     for c in contacts:
      if abs(c.x0-i.x0)<=2 and 8<=c.y0-i.y0<=30:candidates.append((l,n,c))
 if len(candidates)!=1:raise ValueError("CP_MASTER_SIGNATURE_ANCHORS")
 l,n,c=candidates[0]
 lines=[d["rect"] for d in page.get_drawings() if abs(d["rect"].height)<1 and d["rect"].width>100 and l.x1+8<d["rect"].x0 and d["rect"].x1<n.x0+2 and n.y0-10<d["rect"].y0<n.y1+8]
 if len(lines)!=1:raise ValueError("CP_MASTER_SIGNATURE_LINE")
 line=lines[0];sz=35*mm;overlap=6*mm
 width=sz*2-overlap;center=(line.x0+line.x1)/2
 left=max(l.x1+8,center-width/2);right=left+width
 if right>n.x0-6:left=n.x0-6-width;right=left+width
 if left<=l.x1+5 or right>=n.x0:raise ValueError("CP_MASTER_OVERLAY_SPACE")
 sig=fitz.Rect(left,line.y0-sz*.40,left+sz,line.y0+sz*.60)
 seal=fitz.Rect(left+sz-overlap,line.y0-sz*.35,right,line.y0+sz*.65)
 if any((sig.intersects(fitz.Rect(s["bbox"])) or seal.intersects(fitz.Rect(s["bbox"]))) for s in ss):raise ValueError("CP_MASTER_OVERLAY_TEXT_COLLISION")
 # Place the code opposite the addressee, never in the signature/footer.
 address=boxes(lambda t:re.sub(r"\s+","",t)=="КОМУ")
 if len(address)!=1:raise ValueError("CP_MASTER_BARCODE_ADDRESS_ANCHOR")
 a=address[0];y=a.y0+3
 if not page.rect.height*.20<y<page.rect.height*.40:raise ValueError("CP_MASTER_BARCODE_UPPER_ZONE")
 x=max(a.x0+198, max((s["bbox"][2]+7 for s in ss if y-5<s["bbox"][3] and s["bbox"][1]<y+8.5*mm+5 and s["bbox"][0]<a.x0+198),default=0))
 bar=fitz.Rect(x,y,x+65*mm,y+8.5*mm)
 quiet=fitz.Rect(bar.x0-5,bar.y0-5,bar.x1+5,bar.y1+5)
 if quiet.x1>page.rect.width*.75 or any(quiet.intersects(fitz.Rect(s["bbox"])) for s in ss):raise ValueError("CP_MASTER_BARCODE_SPACE")
 return bar,sig,seal
def require_blank_barcode_zone(page,box):
 # Embedded full-width artwork requires pixel verification as well as text.
 quiet=fitz.Rect(box.x0-5,box.y0-5,box.x1+5,box.y1+5)
 pix=page.get_pixmap(matrix=fitz.Matrix(3,3),clip=quiet,colorspace=fitz.csGRAY,alpha=False)
 if min(pix.samples)<250:raise ValueError("CP_MASTER_BARCODE_ARTWORK_COLLISION")
 return True
def image_of(p):
 pix=p.get_pixmap(matrix=fitz.Matrix(2,2),alpha=False)
 return Image.frombytes("RGB",(pix.width,pix.height),pix.samples)
def compare(a,b,allowed):
 if len(a)!=len(b):raise ValueError("CP_PAGES_CHANGED")
 for pa,pb in zip(a,b):
  if pa.rect!=pb.rect or pa.get_text()!=pb.get_text():raise ValueError("CP_TEXT_REFLOW")
  for x,y in zip(spans(pa),spans(pb)):
   if x["text"]!=y["text"] or x["bbox"]!=y["bbox"]:raise ValueError("CP_POSITION_REFLOW")
  # Preserve original page content byte-for-byte; only q/Q wrapper and
  # appended overlay drawing streams may be added by PyMuPDF.
  original=pa.read_contents();updated=pb.read_contents()
  if not (updated.startswith(original) or updated.startswith(b"q\n "+original) or updated.startswith(b"q\n"+original)):raise ValueError("CP_ORIGINAL_PAGE_CONTENT_CHANGED")
  delta=ImageChops.difference(image_of(pa),image_of(pb))
  allowed_rect=fitz.Rect(allowed[0])
  for r in allowed[1:]:allowed_rect|=r
  box=(int(allowed_rect.x0*2)-2,int(allowed_rect.y0*2)-2,int(allowed_rect.x1*2)+3,int(allowed_rect.y1*2)+3)
  if not delta.crop(box).getbbox():raise ValueError("CP_OVERLAY_EMPTY")
  # Adding a transparent image can change MuPDF's RGB rounding by one
  # 8-bit channel value on pre-existing antialiased edges. Exact source
  # operators and text boxes above are mandatory; any larger outside pixel
  # difference is rejected, and the original source content is not changed.
  from PIL import ImageDraw
  ImageDraw.Draw(delta).rectangle(box,fill=(0,0,0))
  if any(hi>1 for _,hi in delta.getextrema()):raise ValueError("CP_OUTSIDE_OVERLAY_CHANGED")

def code_pattern(number):
 b=code128.Code128(number,quiet=False);b.validate();b.encode();return b.encoded, ''.join(code128._patterns[x] for x in b.encoded)
def place_code(page,box,number):
 _,pat=code_pattern(number);total=sum(ord(x.lower())-96 for x in pat);unit=box.width/total;pos=box.x0
 for x in pat:
  w=(ord(x.lower())-96)*unit
  if x.isupper():page.draw_rect(fitz.Rect(pos,box.y0,pos+w,box.y1),color=None,fill=(0,0,0),width=0,overlay=True)
  pos+=w
def scan_code(page,box,number):
 crop=fitz.Rect(box.x0,box.y0+box.height/2-.05,box.x1,box.y0+box.height/2+.05)
 pix=page.get_pixmap(matrix=fitz.Matrix(12,12),clip=crop,colorspace=fitz.csGRAY)
 pixels=list(pix.samples[:pix.width]);bits=[v<100 for v in pixels]
 start=bits.index(True);end=len(bits)-list(reversed(bits)).index(True)
 seq=[];cur=True;n=0
 for bit in bits[start:end]:
  if bit!=cur:seq.append(n);n=0;cur=bit
  n+=1
 seq.append(n)
 if (len(seq)-7)%6:raise ValueError("CP_BARCODE_RENDER")
 segments=[seq[i:i+6] for i in range(0,len(seq)-7,6)]+[seq[-7:]]
 inv={v:k for k,v in code128._patterns.items()};values=[]
 for seg in segments:
  unit=sum(seg)/(13 if len(seg)==7 else 11)
  pat=''.join(chr((65 if i%2==0 else 97)+round(v/unit)-1) for i,v in enumerate(seg))
  if pat not in inv:raise ValueError("CP_BARCODE_PATTERN")
  values.append(inv[pat])
 if values!=code_pattern(number)[0] or (values[0]+sum(i*v for i,v in enumerate(values[1:-2],1)))%103!=values[-2]:raise ValueError("CP_BARCODE_NUMBER")
 return True
def prepare(source,number,out,review,synthetic=False):
 raw=Path(source).read_bytes()
 if Path(out).exists():raise ValueError("CP_OUTPUT_EXISTS")
 if synthetic:
  if not number.startswith("QA-"):raise ValueError("CP_TEST_NUMBER")
 else:
  if not REG.fullmatch(number) or review.get("sourcePdfSha256")!=sha(raw) or review.get("masterLayoutVerified") is not True or review.get("fontLayoutVerified") is not True or review.get("allPagesReviewed") is not True:raise ValueError("CP_RENDER_REVIEW_REQUIRED")
 d=fitz.open(stream=raw,filetype="pdf")
 if len(d)!=1 or (synthetic and "НЕ ДЛЯ ВЫДАЧИ" not in d[0].get_text()) or number not in d[0].get_text():raise ValueError("CP_SINGLE_PAGE_REGISTRY")
 bar,sig,seal=locate(d[0]);require_blank_barcode_zone(d[0],bar);place_code(d[0],bar,number);d.save(out,garbage=4,deflate=True)
 before=fitz.open(stream=raw,filetype="pdf");after=fitz.open(out);compare(before,after,[bar]);scan_code(after[0],bar,number)
 return {"unsignedSha256":sha(Path(out).read_bytes()),"synthetic":synthetic,"barcodeVerified":True,"barcodeRect":list(bar),"signatureRect":list(sig),"sealRect":list(seal),"registryNumber":number}
def overlay(unsigned,signature,seal_png,profile,approval,out,synthetic=False):
 raw=Path(unsigned).read_bytes();digest=sha(raw)
 if Path(out).exists():raise ValueError("CP_OUTPUT_EXISTS")
 if approval.get("unsignedSha256")!=digest or approval.get("approved") is not True or approval.get("synthetic") is not synthetic:raise ValueError("CP_SIGN_AUTHORITY")
 if synthetic and not approval.get("registryNumber","").startswith("QA-"):raise ValueError("CP_SYNTHETIC_NUMBER")
 if not synthetic and (profile.get("approved") is not True or not REG.fullmatch(approval.get("registryNumber",""))):raise ValueError("CP_PROFILE_REQUIRED")
 sig=as_png(file_bytes(signature,profile["signatureSha256"]))
 if synthetic:seal=as_png(file_bytes(seal_png,profile["sealDerivedSha256"]))
 else:
  # For real work the argument is the approved original JPEG master. The
  # PNG soft mask is derived in memory and its active canonical hash verified.
  seal=derive_seal(seal_png,profile["sealMasterSha256"],profile["sealDerivedSha256"])
  as_png(seal) # validates exact alpha and square size without changing bytes

 d=fitz.open(stream=raw,filetype="pdf")
 if len(d)!=1 or (synthetic and "НЕ ДЛЯ ВЫДАЧИ" not in d[0].get_text()) or approval["registryNumber"] not in d[0].get_text():raise ValueError("CP_SINGLE_PAGE_REGISTRY")
 bar,sr,er=locate(d[0]);scan_code(d[0],bar,approval["registryNumber"])
 d[0].insert_image(sr,stream=sig,overlay=True);d[0].insert_image(er,stream=seal,overlay=True)
 d.save(out,garbage=4,deflate=True)
 before=fitz.open(stream=raw,filetype="pdf");after=fitz.open(out);compare(before,after,[sr,er])
 scan_code(after[0],bar,approval["registryNumber"])
 return {"unsignedSha256":digest,"signedSha256":sha(Path(out).read_bytes()),"synthetic":synthetic,"textIdentity":True,"pageBoxesIdentity":True,"outsideOverlayIdentity":True,"alphaVerified":True,"positionsVerified":True,"signatureSizeMm":35,"sealSizeMm":35,"overlayNoReflow":True,"barcodeVerified":True,"registryNumber":approval["registryNumber"]}
if __name__=="__main__":
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("stage",choices=["prepare","overlay"]);p.add_argument("--source",required=True);p.add_argument("--number");p.add_argument("--review");p.add_argument("--profile");p.add_argument("--approval");p.add_argument("--signature");p.add_argument("--seal-overlay");p.add_argument("--output",required=True);p.add_argument("--synthetic",action="store_true");a=p.parse_args()
 if a.stage=="prepare":r=prepare(a.source,a.number,a.output,json.loads(Path(a.review).read_text()) if a.review else {},a.synthetic)
 else:r=overlay(a.source,a.signature,a.seal_overlay,json.loads(Path(a.profile).read_text()),json.loads(Path(a.approval).read_text()),a.output,a.synthetic)
 print(json.dumps(r,sort_keys=True))
