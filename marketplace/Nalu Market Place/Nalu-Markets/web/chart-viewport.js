'use strict';
const ChartViewport=(()=>{
 const MIN_BARS=12;
 function normalizedCount(count,length){return Math.max(Math.min(MIN_BARS,Math.max(1,length)),Math.min(Math.max(1,length),Math.round(Number(count)||MIN_BARS)))}
 function maxLeft(count,length){return Math.max(0,Math.max(1,length)-normalizedCount(count,length))}
 function clampLeft(left,count,length){let c=normalizedCount(count,length);return Math.max(0,Math.min(maxLeft(c,length),Number.isFinite(left)?left:Math.max(0,length-c)))}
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
 return {MIN_BARS,normalizedCount,maxLeft,clampLeft,zoom,scale,unscale};
})();
