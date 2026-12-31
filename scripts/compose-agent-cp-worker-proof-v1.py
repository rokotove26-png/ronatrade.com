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
if __name__=="__main__":
 p=argparse.ArgumentParser(description=__doc__);p.add_argument("stage",choices=["unsigned","signed"]);p.add_argument("--review",required=True);p.add_argument("--attestation",required=True);p.add_argument("--source");p.add_argument("--unsigned",required=True);p.add_argument("--signed");p.add_argument("--synthetic",action="store_true");a=p.parse_args()
 r=json.loads(Path(a.review).read_text());v=json.loads(Path(a.attestation).read_text());out=proof(r,v,a.source,a.unsigned,a.synthetic) if a.stage=="unsigned" else signed_proof(r,v,a.unsigned,a.signed,a.synthetic);print(json.dumps(out,ensure_ascii=False,sort_keys=True))
