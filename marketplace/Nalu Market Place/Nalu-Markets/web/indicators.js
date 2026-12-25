/* Deterministic OHLCV indicator routines; null denotes unavailable warm-up. */
const TA=(()=>{
 const mean=(a)=>a.reduce((s,x)=>s+x,0)/a.length;
 const sma=(a,n)=>a.map((_,i)=>i<n-1||a.slice(i-n+1,i+1).some(v=>v==null)?null:mean(a.slice(i-n+1,i+1)));
 const smooth=(a,n,alpha=2/(n+1))=>{let seed=[],v=null;return a.map(x=>{if(x==null||!Number.isFinite(x)){seed=[];v=null;return null}if(v===null){seed.push(x);if(seed.length<n)return null;v=mean(seed);return v}return v+=(x-v)*alpha})};
 const ema=(a,n)=>smooth(a,n),rma=(a,n)=>smooth(a,n,1/n);
 const wma=(a,n)=>a.map((_,i)=>i<n-1?null:a.slice(i-n+1,i+1).reduce((s,x,j)=>s+x*(j+1),0)/(n*(n+1)/2));
 const trueRange=d=>d.map((b,i)=>i?Math.max(b.h-b.l,Math.abs(b.h-d[i-1].c),Math.abs(b.l-d[i-1].c)):b.h-b.l);
 const range=(d,n,hi)=>d.map((_,i)=>i<n-1?null:(hi?Math.max:Math.min)(...d.slice(i-n+1,i+1).map(b=>hi?b.h:b.l)));
 const midpoint=(d,n)=>{const h=range(d,n,true),l=range(d,n,false);return h.map((v,i)=>v==null?null:(v+l[i])/2)};
 const shift=(a,n)=>a.map((_,i)=>a[i-n]??null);
 function ichimokuReading(price,tenkan,kijun,spanA,spanB){
  if(![price,tenkan,kijun,spanA,spanB].every(Number.isFinite))return null;
  const top=Math.max(spanA,spanB),bottom=Math.min(spanA,spanB);
  const position=price>top?'Above cloud':price<bottom?'Below cloud':'Inside cloud';
  return {position,positionClass:price>top?'positive':price<bottom?'negative':'muted',cloudBias:spanA>spanB?'Bullish cloud':spanA<spanB?'Bearish cloud':'Flat cloud',cloudClass:spanA>spanB?'positive':spanA<spanB?'negative':'muted',lineBias:tenkan>kijun?'Tenkan above Kijun':tenkan<kijun?'Tenkan below Kijun':'Tenkan at Kijun'};
 }
 function calculate(d,n){
  const c=d.map(b=>b.c),atr=rma(trueRange(d),n.ATR),e12=ema(c,12),e26=ema(c,26),macd=e12.map((v,i)=>v==null||e26[i]==null?null:v-e26[i]),signal=ema(macd,9),hist=macd.map((v,i)=>signal[i]==null?null:v-signal[i]);
  const high=range(d,n.STOCH,true),low=range(d,n.STOCH,false),stoch=c.map((v,i)=>high[i]==null?null:high[i]===low[i]?50:100*(v-low[i])/(high[i]-low[i]));
  let volume=0;const obv=d.map((b,i)=>{if(i)volume+=Math.sign(b.c-d[i-1].c)*b.v;return volume});
  let cum=0,weight=0,session=null;const vwap=d.map(b=>{const day=Math.floor(b.t/86400000);if(day!==session){cum=0;weight=0;session=day}cum+=(Number.isFinite(b.w)&&b.w>0?b.w:(b.h+b.l+b.c)/3)*b.v;weight+=b.v;return weight?cum/weight:null});
  const tenkan=midpoint(d,9),kijun=midpoint(d,26),spanA=shift(tenkan.map((v,i)=>v==null||kijun[i]==null?null:(v+kijun[i])/2),26),spanB=shift(midpoint(d,52),26);
  const mid=sma(c,n.BOLL),upper=mid.map((v,i)=>v==null?null:v+2*Math.sqrt(mean(c.slice(i-n.BOLL+1,i+1).map(x=>(x-v)**2)))),lower=mid.map((v,i)=>v==null?null:2*v-upper[i]);
  const kc=ema(c,n.KELTNER),ka=rma(trueRange(d),n.KELTNER);
  const cn=n.CCI||20,rn=n.ROC||12,wn=n.WILLR||14,an=n.ADX||14,tp=d.map(b=>(b.h+b.l+b.c)/3),tpMean=sma(tp,cn);
  const cci=tp.map((v,i)=>{if(tpMean[i]==null)return null;let md=mean(tp.slice(i-cn+1,i+1).map(x=>Math.abs(x-tpMean[i])));return md?(v-tpMean[i])/(.015*md):0});
  const roc=c.map((v,i)=>i<rn||!c[i-rn]?null:100*(v/c[i-rn]-1));
  const wh=range(d,wn,true),wl=range(d,wn,false),willr=c.map((v,i)=>wh[i]==null?null:wh[i]===wl[i]?-50:-100*(wh[i]-v)/(wh[i]-wl[i]));
  const plus=d.map((b,i)=>{if(!i)return null;let u=b.h-d[i-1].h,v=d[i-1].l-b.l;return u>v&&u>0?u:0}),minus=d.map((b,i)=>{if(!i)return null;let u=b.h-d[i-1].h,v=d[i-1].l-b.l;return v>u&&v>0?v:0}),tr=trueRange(d);tr[0]=null;const ap=rma(plus,an),am=rma(minus,an),ar=rma(tr,an),plusDI=ap.map((v,i)=>v==null||ar[i]==null||ar[i]===0?null:100*v/ar[i]),minusDI=am.map((v,i)=>v==null||ar[i]==null||ar[i]===0?null:100*v/ar[i]),dx=plusDI.map((v,i)=>v==null||minusDI[i]==null?null:v+minusDI[i]===0?0:100*Math.abs(v-minusDI[i])/(v+minusDI[i])),adx=rma(dx,an);
  const spanAraw=tenkan.map((v,i)=>v==null||kijun[i]==null?null:(v+kijun[i])/2),spanBraw=midpoint(d,52);
  return {cci,roc,willr,adx,plusDI,minusDI,ema:ema(c,n.EMA),ema2:ema(c,n.EMA2),ema3:ema(c,n.EMA3),sma:sma(c,n.SMA),wma:wma(c,n.WMA),upper,lower,mid,vwap,atr,macd,signal,hist,stoch,stochD:sma(stoch,3),obv,tenkan,kijun,spanA,spanB,spanAraw,spanBraw,donHigh:range(d,n.DONCHIAN,true),donLow:range(d,n.DONCHIAN,false),kcUpper:kc.map((v,i)=>v==null||ka[i]==null?null:v+2*ka[i]),kcLower:kc.map((v,i)=>v==null||ka[i]==null?null:v-2*ka[i])};
 }
 function heikin(d){let prev=null;return d.map(b=>{const c=(b.o+b.h+b.l+b.c)/4,o=prev?(prev.o+prev.c)/2:(b.o+b.c)/2;return prev={...b,o,c,h:Math.max(b.h,o,c),l:Math.min(b.l,o,c)}})}
 return {sma,ema,rma,wma,trueRange,ichimokuReading,calculate,heikin};
})();
