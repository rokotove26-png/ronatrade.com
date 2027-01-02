/* Parser factory. Edge uses pinned pure-JS pdf-lib; no script execution or rendering. */
export function createMonitoringPdfValidator({PDFDocument,PDFDict,PDFArray,PDFName}){return async bytes=>{
 const deny=()=>{throw Object.assign(Error('MONITOR_DS_PDF_REJECTED'),{status:400});};
 if(!(bytes instanceof Uint8Array)||bytes.length<12||bytes.length>20*1024*1024||new TextDecoder().decode(bytes.slice(0,5))!=='%PDF-'||! /%%EOF\s*$/.test(new TextDecoder().decode(bytes.slice(-1024))))deny();
 let doc;try{doc=await PDFDocument.load(bytes,{ignoreEncryption:false,throwOnInvalidObject:true,updateMetadata:false,capNumbers:true});}catch{deny();}
 if(doc.isEncrypted||!Number.isInteger(doc.getPageCount())||doc.getPageCount()<1||doc.getPageCount()>500)deny();
 const badKey=new Set(['JS','JavaScript','EmbeddedFiles','RichMedia','XFA','AA','OpenAction']),badAction=new Set(['JavaScript','Launch','SubmitForm','ImportData','GoToR','GoToE','Rendition','Movie','Sound','SetOCGState','Hide','URI']);
 const seen=new Set(),walk=(o,depth=0)=>{if(!o||seen.has(o))return;if(depth>100||seen.size>200000)deny();seen.add(o);if(o instanceof PDFDict){for(const [k,v] of o.entries()){const key=k.decodeText();if(badKey.has(key)||key==='S'&&v instanceof PDFName&&badAction.has(v.decodeText()))deny();walk(v,depth+1);}}else if(o instanceof PDFArray){for(let i=0;i<o.size();i++)walk(o.get(i),depth+1);}else if(o.dict instanceof PDFDict)walk(o.dict,depth+1);};
 try{for(const [,object] of doc.context.enumerateIndirectObjects())walk(object);}catch{deny();}return true;
};}
