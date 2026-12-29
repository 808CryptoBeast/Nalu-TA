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
 const registry=(()=>{
  const definitions={};
  const add=(id,definition)=>{
   const required=['name','group','method','warmup','requirements','outputs','visual','consensus','version'];
   if(required.some(key=>definition[key]==null))throw Error('Invalid indicator registration: '+id);
   if(definitions[id])throw Error('Duplicate indicator registration: '+id);
   definitions[id]=Object.freeze({id,...definition});
   return definitions[id];
  };
  add('EMA',{name:'Exponential moving average',group:'Trend',method:'EMA smooth',warmup:19,requirements:['close'],outputs:['ema'],visual:'overlay',consensus:{eligible:true,dimension:'trend'},version:1});
  add('EMA2',{name:'EMA · second',group:'Trend',method:'EMA smooth',warmup:3,requirements:['close'],outputs:['ema2'],visual:'overlay',consensus:{eligible:true,dimension:'trend'},version:1});
  add('EMA3',{name:'EMA · third',group:'Trend',method:'EMA smooth',warmup:11,requirements:['close'],outputs:['ema3'],visual:'overlay',consensus:{eligible:true,dimension:'trend'},version:1});
  add('SMA',{name:'Simple moving average',group:'Trend',method:'Arithmetic rolling mean',warmup:50,requirements:['close'],outputs:['sma'],visual:'overlay',consensus:{eligible:true,dimension:'trend'},version:1});
  add('WMA',{name:'Weighted moving average',group:'Trend',method:'Linear-weight rolling mean',warmup:20,requirements:['close'],outputs:['wma'],visual:'overlay',consensus:{eligible:true,dimension:'trend'},version:1});
  add('ICHIMOKU',{name:'Ichimoku Cloud (9/26/52/26)',group:'Trend',method:'Midpoint ranges with 26-bar displacement',warmup:78,requirements:['ohlc'],outputs:['tenkan','kijun','spanA','spanB'],visual:'overlay-cloud',consensus:{eligible:true,dimension:'equilibrium'},version:1});
  add('DONCHIAN',{name:'Donchian channel',group:'Trend',method:'Rolling highest high / lowest low',warmup:20,requirements:['high','low','close'],outputs:['donHigh','donLow'],visual:'channel',consensus:{eligible:true,dimension:'structure'},version:1});
  add('BOLL',{name:'Bollinger Bands',group:'Volatility',method:'SMA plus/minus two population standard deviations',warmup:20,requirements:['close'],outputs:['upper','mid','lower'],visual:'channel',consensus:{eligible:true,dimension:'volatility'},version:1});
  add('KELTNER',{name:'Keltner channel',group:'Volatility',method:'EMA plus/minus two ATR',warmup:20,requirements:['ohlc'],outputs:['kcUpper','kcLower'],visual:'channel',consensus:{eligible:true,dimension:'volatility'},version:1});
  add('ATR',{name:'Average true range',group:'Volatility',method:'Wilder true range average',warmup:14,requirements:['ohlc'],outputs:['atr'],visual:'pane',consensus:{eligible:false,dimension:'volatility',reason:'Magnitude, not direction'},version:1});
  add('RSI',{name:'Relative strength index',group:'Momentum',method:'Wilder smoothed gains and losses',warmup:14,requirements:['close'],outputs:['rsi'],visual:'pane',consensus:{eligible:true,dimension:'momentum'},version:1});
  add('MFI',{name:'Money flow index',group:'Momentum',method:'Positive/negative typical-price money flow',warmup:14,requirements:['ohlcv'],outputs:['mfi'],visual:'pane',consensus:{eligible:true,dimension:'momentum'},version:1});
  add('MACD',{name:'MACD (12/26/9)',group:'Momentum',method:'EMA12 minus EMA26 with EMA9 signal',warmup:35,requirements:['close'],outputs:['macd','signal','hist'],visual:'pane',consensus:{eligible:true,dimension:'acceleration'},version:1});
  add('STOCH',{name:'Stochastic oscillator',group:'Momentum',method:'Close location in rolling high-low range',warmup:14,requirements:['ohlc'],outputs:['stoch','stochD'],visual:'pane',consensus:{eligible:true,dimension:'momentum'},version:1});
  add('CCI',{name:'Commodity channel index',group:'Momentum',method:'Typical-price deviation from rolling mean',warmup:20,requirements:['ohlc'],outputs:['cci'],visual:'pane',consensus:{eligible:true,dimension:'momentum'},version:1});
  add('ROC',{name:'Rate of change',group:'Momentum',method:'N-bar close percentage change',warmup:12,requirements:['close'],outputs:['roc'],visual:'pane',consensus:{eligible:true,dimension:'momentum'},version:1});
  add('WILLR',{name:'Williams %R',group:'Momentum',method:'Close location in rolling high-low range',warmup:14,requirements:['ohlc'],outputs:['willr'],visual:'pane',consensus:{eligible:true,dimension:'momentum'},version:1});
  add('ADX',{name:'Average directional index',group:'Momentum',method:'Wilder DMI/ADX smoothing',warmup:28,requirements:['ohlc'],outputs:['adx','plusDI','minusDI'],visual:'pane',consensus:{eligible:true,dimension:'trend-strength'},version:1});
  add('VOL',{name:'Volume',group:'Volume',method:'Direct reported candle volume',warmup:20,requirements:['volume'],outputs:['volume'],visual:'overlay-volume',consensus:{eligible:false,dimension:'participation',reason:'Magnitude requires direction from price'},version:1});
  add('VWAP',{name:'UTC session VWAP',group:'Volume',method:'Daily UTC volume-weighted typical price',warmup:1,requirements:['ohlcv'],outputs:['vwap'],visual:'overlay',consensus:{eligible:true,dimension:'equilibrium'},version:1});
  add('OBV',{name:'On-balance volume',group:'Volume',method:'Cumulative signed close-change volume',warmup:2,requirements:['close','volume'],outputs:['obv'],visual:'pane',consensus:{eligible:true,dimension:'participation'},version:1});
  return Object.freeze({all:()=>Object.values(definitions),get:id=>definitions[id]||null,ids:()=>Object.keys(definitions),groups:()=>[...new Set(Object.values(definitions).map(x=>x.group))]});
 })();
 return {sma,ema,rma,wma,trueRange,ichimokuReading,calculate,heikin,registry};
})();
