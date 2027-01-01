/* Native source candles/MA20 calculated only from dated, authorized selling-price observations. */
(function(root){'use strict';
const DAY=86400000,time=d=>Date.parse(d+'T00:00:00Z'),iso=t=>new Date(t).toISOString().slice(0,10);
function verified(points){if(!Array.isArray(points))return [];let prev='';const out=[];for(const p of points){if(!p||typeof p.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(p.date)||!Number.isFinite(time(p.date))||iso(time(p.date))!==p.date||p.date<=prev||typeof p.value!=='string'||!(/^-?(?:0|[1-9][0-9]{0,8})(?:\.[0-9]{1,6})?$/).test(p.value))return [];prev=p.date;out.push({date:p.date,value:Number(p.value)});}return out;}
function observationBars(points,{asOf,spanMonths}={}){if(![1,3,6].includes(spanMonths)||typeof asOf!=='string'||!Number.isFinite(time(asOf))||iso(time(asOf))!==asOf)return [];const g=spanMonths===6?3:spanMonths===3?2:1,step=g*DAY,end=time(asOf),list=verified(points).filter(p=>time(p.date)<=end),buckets=new Map();
/* Each bar is a source-size calendar interval (one, two or three days).
 * Boundary points from consecutive intervals may be used as known opens;
 * an empty interval is never filled, and a lone observed value is a doji. */
for(const p of list){const t=time(p.date),e=end-Math.floor((end-t)/step)*step;const b=buckets.get(e)||[];b.push(p);buckets.set(e,b);}const byDate=new Map(list.map(p=>[p.date,p]));return [...buckets.entries()].sort((a,b)=>a[0]-b[0]).map(([e,r])=>{const boundary=byDate.get(iso(e-step));const v=boundary?[boundary,...r]:r,prices=v.map(p=>p.value);return {start:iso(e-step),end:iso(e),first:v[0].date,last:v.at(-1).date,open:prices[0],high:Math.max(...prices),low:Math.min(...prices),close:prices.at(-1),count:v.length};});}
function movingAverage20(points){const list=verified(points),out=[];let first=0,sum=0;for(let i=0;i<list.length;i++){sum+=list[i].value;while(first<i&&time(list[i].date)-time(list[first].date)>19*DAY)sum-=list[first++].value;const count=i-first+1;if(count>=7)out.push({date:list[i].date,value:sum/count,count});}return out;}
root.RONA_PRICE_OBSERVATION_SERIES_V1=Object.freeze({observationBars,movingAverage20});
})(typeof window==='undefined'?globalThis:window);
