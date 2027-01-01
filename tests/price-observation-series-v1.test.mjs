import test from 'node:test';
import assert from 'node:assert/strict';
import '../portal-src/ecosystem-v2/assets/price-observation-series-v1.js';
const {observationBars,movingAverage20}=globalThis.RONA_PRICE_OBSERVATION_SERIES_V1;
const p=(day,value)=>({date:'2030-01-'+String(day).padStart(2,'0'),value:String(value)});
test('closed source intervals use only actual first/last and extrema, sparse single doji, no empty intervals',()=>{
 const points=[p(1,100),p(2,90),p(3,110),p(4,105),p(8,80),p(10,95)];
 const bars=observationBars(points,{asOf:'2030-01-10',spanMonths:6});
 assert.deepEqual(bars.map(x=>[x.start,x.end,x.open,x.high,x.low,x.close,x.count]),[['2029-12-29','2030-01-01',100,100,100,100,1],['2030-01-01','2030-01-04',100,110,90,105,4],['2030-01-07','2030-01-10',80,95,80,95,2]]);assert.equal(bars.at(-1).first,'2030-01-08');assert.equal(bars.at(-1).last,'2030-01-10');
 const daily=observationBars([p(1,10),p(2,12),p(5,15)],{asOf:'2030-01-05',spanMonths:1});assert.deepEqual(daily.map(x=>[x.end,x.open,x.high,x.low,x.close]),[['2030-01-01',10,10,10,10],['2030-01-02',10,12,10,12],['2030-01-05',15,15,15,15]]);
 assert.deepEqual(observationBars([p(2,12),p(1,10)],{asOf:'2030-01-05',spanMonths:1}),[]);
});
test('MA20 uses trailing calendar days, at least seven real observations, no synthetic gaps',()=>{
 const points=[p(1,100),...Array.from({length:6},(_,i)=>p(10+i,10+i)),p(21,20),p(30,30)];const avg=movingAverage20(points);assert.deepEqual(avg.map(x=>[x.date,x.count]),[['2030-01-15',7],['2030-01-21',7],['2030-01-30',7]]);assert.equal(avg[1].value,(10+11+12+13+14+15+20)/7);assert.equal(avg[2].value,(11+12+13+14+15+20+30)/7);assert.deepEqual(movingAverage20([p(1,1)]),[]);
});
