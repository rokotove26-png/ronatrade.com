// Canonical PNG only: no SVG, HTML, external fetch or client-controlled response MIME.
const MAX=256*1024;
const invalid=()=>Object.assign(new Error('INVALID_COMPANY_LOGO'),{status:400});
function crc(a){let n=0xffffffff;for(const b of a){n^=b;for(let i=0;i<8;i++)n=(n>>>1)^((n&1)?0xedb88320:0);}return (n^0xffffffff)>>>0}
export async function validateCompanyLogo(encoded){
 if(typeof encoded!=='string'||encoded.length>Math.ceil(MAX/3)*4||!/^([A-Za-z0-9+/]{4})*([A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded))throw invalid();
 let bytes;try{bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))}catch{throw invalid()}
 if(bytes.length>MAX||bytes.length<45||![137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v))throw invalid();
 const d=new DataView(bytes.buffer);let p=8,width=0,height=0,channels=0,ended=false,parts=[],dataSize=0;
 while(p+12<=bytes.length){const n=d.getUint32(p),end=p+12+n;if(end>bytes.length)throw invalid();const kind=String.fromCharCode(...bytes.slice(p+4,p+8)),payload=bytes.slice(p+8,p+8+n);if(crc(bytes.subarray(p+4,p+8+n))!==d.getUint32(p+8+n))throw invalid();
 if(kind==='IHDR'){if(p!==8||n!==13)throw invalid();width=d.getUint32(p+8);height=d.getUint32(p+12);channels=payload[9]===6?4:payload[9]===2?3:0;if(width<1||height<1||width>512||height>512||payload[8]!==8||!channels||payload[10]||payload[11]||payload[12])throw invalid()}
 else if(!width)throw invalid();else if(kind==='IDAT'){parts.push(payload);dataSize+=n;}else if(kind==='IEND'){if(n||end!==bytes.length||!dataSize)throw invalid();ended=true;break;}else if(!['sRGB','pHYs','gAMA','cHRM'].includes(kind))throw invalid();p=end}
 if(!ended)throw invalid();const data=new Uint8Array(dataSize);let i=0;for(const q of parts){data.set(q,i);i+=q.length}
 const stride=1+width*channels,expected=stride*height;let total=0;try{const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();while(true){const {done,value}=await stream.read();if(done)break;if(total+value.length>expected){await stream.cancel();throw invalid()}for(let j=0;j<value.length;j++)if((total+j)%stride===0&&value[j]>4){await stream.cancel();throw invalid()}total+=value.length}}catch{throw invalid()}if(total!==expected)throw invalid();
 return {bytes,width,height};
}
