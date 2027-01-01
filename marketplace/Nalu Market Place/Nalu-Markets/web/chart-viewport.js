'use strict';
const ChartViewport=(()=>{
 const MIN_BARS=2,MAX_BARS=200000,VIRTUAL_OVERSCROLL=.85;
 function normalizedCount(count,length){return Math.max(MIN_BARS,Math.min(Math.max(MAX_BARS,Math.max(length,MIN_BARS)),Number(count)||MIN_BARS))}
 function minLeft(count,length){void length;return -normalizedCount(count,length)*VIRTUAL_OVERSCROLL}
 function maxLeft(count,length){let c=normalizedCount(count,length);return Math.max(0,Math.max(length,1)-c)+c*VIRTUAL_OVERSCROLL}
 function clampLeft(left,count,length){let c=normalizedCount(count,length);return Math.max(minLeft(c,length),Math.min(maxLeft(c,length),Number.isFinite(left)?left:Math.max(0,length-c)))}
 function zoom(left,count,length,factor,anchor=0.5){
  count=normalizedCount(count,length);
  let next=normalizedCount(count*factor,length),position=Math.max(0,Math.min(1,anchor)),pinned=left+count*position;
  left=pinned-next*position;
  return {count:next,left:clampLeft(left,next,length)};
 }
 function scale(value,mode,base){
  if(!Number.isFinite(value))return null;
  if(mode==='log')return Math.log(value);
  if(mode==='percent'||mode==='indexed'){if(!(base>0))return null;return mode==='percent'?100*(value/base-1):100*value/base}
  return value;
 }
 function unscale(value,mode,base){
  if(!Number.isFinite(value))return null;
  if(mode==='log')return Math.exp(value);
  if(mode==='percent'||mode==='indexed'){if(!(base>0))return null;return base*(mode==='percent'?1+value/100:value/100)}
  return value;
 }
 function niceStep(range,target=6){
  if(!(range>0))return 1;
  let rough=range/Math.max(2,target),power=10**Math.floor(Math.log10(rough)),fraction=rough/power;
  return (fraction<=1?1:fraction<=2?2:fraction<=2.5?2.5:fraction<=5?5:10)*power;
 }
 function niceTicks(low,high,target=6){
  let step=niceStep(high-low,target),start=Math.floor(low/step)*step,end=Math.ceil(high/step)*step,out=[];
  for(let value=start;value<=end+step*.5&&out.length<20;value+=step)if(value>=low-step*.01&&value<=high+step*.01)out.push(value);
  return {step,values:out};
 }
 function candleWidth(step){let raw=Math.max(.7,step*.68);return Math.min(raw,Math.max(1,step-1))}
 function density(rows,size){
  if(size>=1)return rows.map((row,offset)=>({row,offset,end:offset}));
  let group=Math.max(1,Math.ceil(1/size)),out=[];
  for(let offset=0;offset<rows.length;offset+=group){
   let batch=rows.slice(offset,offset+group),first=batch[0],last=batch.at(-1);
   out.push({row:{...last,o:first.o,h:Math.max(...batch.map(x=>x.h)),l:Math.min(...batch.map(x=>x.l)),c:last.c,v:batch.reduce((sum,x)=>sum+x.v,0)},offset,end:offset+batch.length-1});
  }
  return out;
 }
 function timeLabel(timestamp,timeframe,visibleSpanMs=0){
  let d=new Date(timestamp);
  if(visibleSpanMs>2*365*86400000||timeframe==='1Y')return String(d.getUTCFullYear());
  if(visibleSpanMs>120*86400000||timeframe==='1M'||timeframe==='3M')return d.toLocaleDateString('en-US',{timeZone:'UTC',month:'short',year:'2-digit'});
  if(tfMsFor(timeframe)<=3600000)return d.toISOString().slice(11,16);
  return d.toISOString().slice(5,10);
 }
 function tfMsFor(timeframe){return ({'1m':60000,'5m':300000,'15m':900000,'30m':1800000,'1h':3600000,'4h':14400000,'1d':86400000,'1w':604800000,'15d':1296000000,'1M':2592000000,'3M':7776000000,'1Y':31536000000})[timeframe]||14400000}
 function timestampAt(index,rows,timeframe){
  if(!rows?.length)return Date.now();
  let last=rows.length-1;
  if(index>=0&&index<=last){let lower=Math.floor(index),upper=Math.ceil(index),a=rows[Math.max(0,lower)],b=rows[Math.min(last,upper)],mix=index-lower;return a.t+(b.t-a.t)*mix}
  let anchor=index<0?rows[0]:rows[last],base=index<0?0:last,delta=index-base,calendar=({'1M':1,'3M':3,'1Y':12})[timeframe],interval=rows.length>1?Math.max(1,(rows[last].t-rows[0].t)/last):tfMsFor(timeframe);
  if(calendar){let d=new Date(anchor.t),whole=Math.trunc(delta),fraction=delta-whole,shift=months=>{let result=new Date(d);result.setUTCMonth(result.getUTCMonth()+months);return result.getTime()},a=shift(whole*calendar),b=shift((whole+(delta>=0?1:-1))*calendar);return a+(b-a)*Math.abs(fraction)}
  return anchor.t+delta*interval;
 }
 return {MIN_BARS,MAX_BARS,VIRTUAL_OVERSCROLL,normalizedCount,minLeft,maxLeft,clampLeft,zoom,scale,unscale,niceStep,niceTicks,candleWidth,density,timeLabel,timestampAt};
})();
