// Server-side only. Never fetch the URL or trust provenance supplied by a form.
export function validatedWebsite(value){
 if(value==null||value==="")return null;
 const fail=()=>{throw Object.assign(new Error("INVALID_WEBSITE"),{status:400});};
 if(typeof value!=="string"||value.length>500||/[\u0000-\u0020\u007f\\]/.test(value.trim()))return fail();
 const raw=value.trim();
 if(!raw)return null;
 // Accept a bare domain entered by the operator; never accept relative links.
 const explicit=/^https?:\/\//i.test(raw);
 if(!explicit&&!/^[a-z0-9][a-z0-9.-]*\.[a-z]{2,}(?::[0-9]{1,5})?(?:[/?#].*)?$/i.test(raw))return fail();
 let url;try{url=new URL(explicit?raw:"https://"+raw);}catch{return fail();}
 if(!["https:","http:"].includes(url.protocol)||url.username||url.password||!url.hostname||url.hostname==="localhost"||url.hostname.endsWith(".localhost")||!url.hostname.includes(".")||url.href.length>500)return fail();
 return url.href;
}
export function contactProvenanceAfterManualEdit(old,next){
 const result={};
 for(const k of ["phone","email","website"]){
   if(old&&next[k]!=null&&String(old[k]??"").trim()===String(next[k]).trim()&&old.provenance?.[k]&&typeof old.provenance[k]==="object")result[k]=old.provenance[k];
 }
 return result;
}
