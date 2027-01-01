"""Combine independently verified native-render, barcode and overlay proofs
into exact DB contracts. Refuse QA/synthetic output on the production route."""
import argparse, hashlib, json, re
from pathlib import Path
REG=re.compile(r"^RONA-DOC-[0-9]{4}-[0-9]{6}$")
UNSIGNED="masterId sourceMasterSha256 unsignedSha256 saleSha256 recipientSha256 registryNumber pageCount renderer allPagesReviewed saleFieldsVerified recipientVerified noPrivateFields barcodeVerified fontLayoutVerified masterLayoutVerified noSignatureOrSeal result".split()
SIGNED="unsignedSha256 signedSha256 textIdentity pageBoxesIdentity outsideOverlayIdentity alphaVerified positionsVerified signatureSizeMm sealSizeMm overlayNoReflow allPagesReviewed saleFieldsVerified recipientVerified noPrivateFields barcodeVerified fontLayoutVerified masterLayoutVerified registryNumber result".split()
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def verified(r,allow_test):
 if r.get("result","PASS")!="PASS" or r.get("synthetic") is not allow_test:raise ValueError("CP_REAL_PROOF_REQUIRED")
def proof(review,barcode,source,unsigned,synthetic=False):
 verified(review,synthetic);verified(barcode,synthetic)
 if review["sourcePdfSha256"]!=sha(source) or barcode["unsignedSha256"]!=sha(unsigned) or review["registryNumber"]!=barcode["registryNumber"] or (not synthetic and not REG.fullmatch(review["registryNumber"])):raise ValueError("CP_PROOF_BYTES_SCOPE")
 if not barcode["barcodeVerified"]:raise ValueError("CP_BARCODE_REQUIRED")
 p={**review,**barcode,"result":"PASS"}
 result={k:p[k] for k in UNSIGNED}
 for k in ("allPagesReviewed","saleFieldsVerified","recipientVerified","noPrivateFields","barcodeVerified","fontLayoutVerified","masterLayoutVerified","noSignatureOrSeal"):
  if result[k] is not True:raise ValueError("CP_PROOF_INCOMPLETE")
 return result
def signed_proof(unsigned_proof,overlay,unsigned,signed,synthetic=False):
 verified(overlay,synthetic)
 if unsigned_proof["unsignedSha256"]!=sha(unsigned) or overlay["unsignedSha256"]!=sha(unsigned) or overlay["signedSha256"]!=sha(signed) or overlay["registryNumber"]!=unsigned_proof["registryNumber"]:raise ValueError("CP_SIGNED_PROOF_BYTES_SCOPE")
 p={**unsigned_proof,**overlay,"result":"PASS"};result={k:p[k] for k in SIGNED}
 for k in ("textIdentity","pageBoxesIdentity","outsideOverlayIdentity","alphaVerified","positionsVerified","overlayNoReflow","allPagesReviewed","saleFieldsVerified","recipientVerified","noPrivateFields","barcodeVerified","fontLayoutVerified","masterLayoutVerified"):
  if result[k] is not True:raise ValueError("CP_SIGNED_PROOF_INCOMPLETE")
 if result["signatureSizeMm"]!=35 or result["sealSizeMm"]!=35:raise ValueError("CP_SIGNED_SIZES")
 return result
# Separate versioned evidence, retaining the exact legacy 17/19-key DB
# contracts for historical documents and correction migration. A future
# new-issue gateway must independently require this envelope and source join.
def terms_source_proof(review,barcode,overlay,source,unsigned,signed,synthetic=False):
 u=proof(review,barcode,source,unsigned,synthetic)
 s=signed_proof(u,overlay,unsigned,signed,synthetic)
 if review.get("mandatoryTermsVerified") is not True or review.get("barcodeUpperSpaceVerified") is not True or review.get("optionalContactSuppressed") is not True:raise ValueError("CP_SOURCE_TERMS_REVIEW_REQUIRED")
 if not isinstance(review.get("mandatoryTerms"),dict) or set(review["mandatoryTerms"])!={"quality","documents","shipment","priceIncludes"} or hashlib.sha256(json.dumps(review["mandatoryTerms"],ensure_ascii=False,sort_keys=True,separators=(",",":")).encode()).hexdigest()!=review.get("mandatoryTermsSha256"):raise ValueError("CP_SOURCE_TERMS_VALUES_REQUIRED")
 for k in ("mandatoryTermsSha256","qualityPassportSha256"):
  if not re.fullmatch(r"[a-f0-9]{64}",review.get(k,"")):raise ValueError("CP_SOURCE_TERMS_DIGEST")
 from uuid import UUID
 try:
  if str(UUID(review["qualityPassportRegistryVersionId"]))!=review["qualityPassportRegistryVersionId"] or UUID(review["qualityPassportRegistryVersionId"]).int==0:raise ValueError("UUID")
 except (ValueError,TypeError,KeyError):raise ValueError("CP_QUALITY_SOURCE_VERSION")
 # Recompute actual upper registration geometry and raster decode instead
 # of accepting a boolean or trusting positions from a generic API caller.
 import fitz,importlib.util
 path=Path(__file__).with_name("finish-agent-cp-master-pdf-v1.py")
 spec=importlib.util.spec_from_file_location("finish",path);m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)
 with fitz.open(source) as a,fitz.open(unsigned) as b,fitz.open(signed) as c:
  if len(a)!=1 or len(b)!=1 or len(c)!=1:raise ValueError("CP_SOURCE_TERMS_PAGE_SCOPE")
  bar,sig,seal=m.locate(a[0]);m.require_blank_barcode_zone(a[0],bar)
  if list(bar)!=barcode.get("barcodeRect") or list(sig)!=barcode.get("signatureRect") or list(seal)!=barcode.get("sealRect"):raise ValueError("CP_SOURCE_TERMS_GEOMETRY")
  m.compare(a,b,[bar]);m.compare(b,c,[sig,seal]);m.scan_code(b[0],bar,u["registryNumber"]);m.scan_code(c[0],bar,u["registryNumber"])
 return {"contract":"AGENT_CP_SOURCE_TERMS_V1","saleSha256":u["saleSha256"],"recipientSha256":u["recipientSha256"],"registryNumber":u["registryNumber"],"sourcePdfSha256":review["sourcePdfSha256"],"unsignedSha256":u["unsignedSha256"],"signedSha256":s["signedSha256"],"mandatoryTermsVerified":True,"mandatoryTermsSha256":review["mandatoryTermsSha256"],"qualityPassportSha256":review["qualityPassportSha256"],"qualityPassportRegistryVersionId":review["qualityPassportRegistryVersionId"],"barcodeUpperSpaceVerified":True,"optionalContactSuppressed":True,"result":"PASS"}
if __name__=="__main__":
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("stage",choices=["unsigned","signed","terms"]);p.add_argument("--review",required=True);p.add_argument("--attestation",required=True);p.add_argument("--source");p.add_argument("--unsigned",required=True);p.add_argument("--signed");p.add_argument("--barcode-proof");p.add_argument("--synthetic",action="store_true");a=p.parse_args()
 r=json.loads(Path(a.review).read_text());v=json.loads(Path(a.attestation).read_text());out=proof(r,v,a.source,a.unsigned,a.synthetic) if a.stage=="unsigned" else terms_source_proof(r,json.loads(Path(a.barcode_proof).read_text()),v,a.source,a.unsigned,a.signed,a.synthetic) if a.stage=="terms" else signed_proof(r,v,a.unsigned,a.signed,a.synthetic);print(json.dumps(out,ensure_ascii=False,sort_keys=True))
