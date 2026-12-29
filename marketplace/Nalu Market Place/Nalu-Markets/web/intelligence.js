/* Closed-candle evidence synthesis. Missing values remain null throughout. */
const MarketIntelligence=(()=>{
 const finite=Number.isFinite,mean=a=>{a=a.filter(finite);return a.length?a.reduce((s,v)=>s+v,0)/a.length:null};
 const fmt=(v,d=2,suffix='')=>finite(v)?v.toFixed(d)+suffix:'unavailable';
 const safeAt=(a,i)=>Array.isArray(a)&&finite(a[i])?a[i]:null;
 const distance=(price,ref)=>finite(price)&&finite(ref)&&ref!==0?100*(price/ref-1):null;
 const slope=(a,n=5)=>{if(!Array.isArray(a))return null;let v=a.slice(-n).filter(finite);if(v.length<3)return null;let m=mean(v);return (v.at(-1)-v[0])/Math.max(1,v.length-1)/(Math.abs(m)||1)*100};
 const percentile=(a,v)=>{let x=Array.isArray(a)?a.filter(finite).sort((a,b)=>a-b):[];if(!x.length||!finite(v))return null;return 100*x.filter(n=>n<v).length/x.length};
 const quantile=(a,q)=>{let x=a.filter(finite).sort((a,b)=>a-b);if(!x.length)return null;return x[Math.min(x.length-1,Math.floor((x.length-1)*q))]};
 function swings(rows,window=3){
  let highs=[],lows=[];for(let i=window;i<rows.length-window;i++){let before=rows.slice(i-window,i),after=rows.slice(i+1,i+window+1),b=rows[i];if(before.every(x=>b.h>x.h)&&after.every(x=>b.h>x.h))highs.push({i,t:b.t,p:b.h});if(before.every(x=>b.l<x.l)&&after.every(x=>b.l<x.l))lows.push({i,t:b.t,p:b.l})}
  let hp=highs.at(-2),hl=highs.at(-1),lp=lows.at(-2),ll=lows.at(-1),state=hl&&hp&&ll&&lp?(hl.p>hp.p&&ll.p>lp.p?'Higher highs and lows':hl.p<hp.p&&ll.p<lp.p?'Lower highs and lows':'Sequence unsettled'):'Insufficient confirmed pivots';
  return {state,lastHigh:hl?.p??null,lastLow:ll?.p??null,highs,lows};
 }
 function realizedVol(rows,n=20,periods=365){
  let closes=rows.slice(-n-1).map(x=>x.c).filter(finite),returns=[];for(let i=1;i<closes.length;i++){if(closes[i]>0&&closes[i-1]>0)returns.push(Math.log(closes[i]/closes[i-1]))}
  if(returns.length<5)return null;let avg=mean(returns),variance=returns.reduce((s,v)=>s+(v-avg)**2,0)/(returns.length-1);return Math.sqrt(variance)*Math.sqrt(periods)*100;
 }
 const stateScore=(value,low=.5)=>!finite(value)||Math.abs(value)<low?0:Math.sign(value);
 function sampleState(rows,values,i,periods={}){
  const b=rows[i];if(!b||!finite(b.c))return null;
  const price=b.c,ema=safeAt(values.ema,i),ema3=safeAt(values.ema3,i),tenkan=safeAt(values.tenkan,i),kijun=safeAt(values.kijun,i),cloudA=safeAt(values.spanA,i),cloudB=safeAt(values.spanB,i),rsi=safeAt(values.rsi,i),hist=safeAt(values.hist,i),priorHist=safeAt(values.hist,i-1),adx=safeAt(values.adx,i),plusDI=safeAt(values.plusDI,i),minusDI=safeAt(values.minusDI,i),atr=safeAt(values.atr,i);
  const cloudTop=[cloudA,cloudB].every(finite)?Math.max(cloudA,cloudB):null,cloudBottom=[cloudA,cloudB].every(finite)?Math.min(cloudA,cloudB):null,cloud=finite(cloudTop)&&finite(cloudBottom)?price>cloudTop?'above':price<cloudBottom?'below':'inside':null;
  const atrNorm=finite(atr)&&price>0?100*atr/price:null,rv=realizedVol(rows.slice(0,i+1),20,periods.volPeriods||365);
  const emaSlope=slope(values.ema?.slice(0,i+1),5),ema3Slope=slope(values.ema3?.slice(0,i+1),5),rsiSlope=slope(values.rsi?.slice(0,i+1),5),macdAcceleration=[hist,priorHist].every(finite)?hist-priorHist:null,adxSlope=slope(values.adx?.slice(0,i+1),5);
  const direction=[plusDI,minusDI].every(finite)?plusDI-minusDI:null;
  const short=finite(ema)&&finite(tenkan)&&finite(kijun)?mean([Math.sign(price-ema),Math.sign(price-tenkan),Math.sign(price-kijun),Math.sign(tenkan-kijun)]):null;
  const medium=finite(ema3)&&finite(kijun)?mean([Math.sign(price-ema3),Math.sign(price-kijun),stateScore(ema3Slope,.01)]):null;
  const equilibrium=cloud==='above'?1:cloud==='below'?-1:cloud==='inside'?0:null;
  const momentum=finite(rsi)?(rsi-50)/50:null,momentumAcceleration=finite(macdAcceleration)?Math.sign(macdAcceleration):null;
  const trendStrength=finite(adx)?Math.min(1,Math.max(0,(adx-15)/25)):null;
  return {i,t:b.t,price,ema,ema3,tenkan,kijun,cloudTop,cloudBottom,cloud,atr,atrNorm,rv,emaSlope,ema3Slope,rsi,rsiSlope,hist,macdAcceleration,adx,adxSlope,plusDI,minusDI,direction,short,medium,equilibrium,momentum,momentumAcceleration,trendStrength};
 }
 function classify(s,volPercentile,volDuration,rvol,volSpread=1){
  if(!s)return {name:'Insufficient evidence',tone:'muted',detail:'Required inputs are unavailable.'};
  let bearishStructure=s.equilibrium<0||s.medium<0,bullishStructure=s.equilibrium>0&&s.medium>0;
  if(![s.short,s.medium,s.equilibrium,s.momentum,s.adx].every(finite))return {name:'Developing structure',tone:'muted',detail:'One or more trend, cloud, momentum or strength inputs are still warming up.'};
  if(finite(volPercentile)&&volSpread>1e-9&&volPercentile<=15&&volDuration>=5)return {name:'Volatility compression',tone:'muted',detail:'Normalized ATR is in the lowest 15% of the loaded history for '+volDuration+' closed candles; direction remains unresolved.'};
  if(finite(volPercentile)&&volSpread>1e-9&&volPercentile>=90)return {name:'Volatility expansion',tone:'muted',detail:'Normalized ATR is in the highest 10% of the loaded history; range expansion may be directional or disorderly.'};
  if(bearishStructure&&s.price>s.ema&&s.price>s.tenkan&&s.price>s.kijun&&s.momentum>0)return {name:'Early recovery',tone:'positive',detail:'Local price and momentum have improved beneath a still-bearish medium/long equilibrium structure.'};
  if(bearishStructure&&s.price>s.kijun&&s.momentum>=0&&s.medium>-.5)return {name:'Equilibrium recovery',tone:'positive',detail:'Price is rebuilding acceptance around Kijun, but broader cloud/medium evidence remains adverse.'};
  if(bullishStructure&&s.short>.25&&s.direction>0&&s.trendStrength>.25&&rvol>=.8)return {name:'Confirmed uptrend',tone:'positive',detail:'Short/medium structure, cloud, direction and trend strength align with adequate participation.'};
  if(s.equilibrium<0&&s.short<-.25&&s.direction<0&&s.trendStrength>.25&&rvol>=.8)return {name:'Confirmed downtrend',tone:'negative',detail:'Short/medium structure, cloud, direction and trend strength align with adequate participation.'};
  if(s.equilibrium>0&&s.momentum<0&&s.short<=0)return {name:'Bullish correction',tone:'muted',detail:'Long equilibrium remains constructive while short-term momentum and trend references have weakened.'};
  if(s.equilibrium<0&&s.momentum>0&&s.short>0)return {name:'Bearish correction',tone:'muted',detail:'Long equilibrium remains adverse while a short-term corrective advance is underway.'};
  if(finite(s.adxSlope)&&s.adxSlope<-.8&&s.trendStrength>.1)return {name:'Trend transition',tone:'muted',detail:'Directional strength is fading; existing trend evidence is losing persistence.'};
  if(finite(s.short)&&Math.abs(s.short)<.2&&finite(s.adx)&&s.adx<20)return {name:'Consolidation',tone:'muted',detail:'Trend references are mixed and directional strength is weak.'};
  return {name:'Conflicting evidence',tone:'muted',detail:'The dimensions do not support a single directional conclusion; scenarios below describe the competing evidence.'};
 }
 function volatilityState(at,history){
  let normalized=history.map(x=>x.atrNorm).filter(finite),current=at.atrNorm,pct=percentile(normalized,current),duration=0;
  for(let i=history.length-1;i>=0&&finite(history[i].atrNorm)&&pct!==null&&percentile(normalized,history[i].atrNorm)<=15;i--)duration++;
  let p20=quantile(normalized,.2),p80=quantile(normalized,.8);return {pct,duration,median:quantile(normalized,.5),p20,p80,spread:finite(p20)&&finite(p80)?p80-p20:null};
 }
 function fingerprint(rows,history,current){
  if(!current||history.length<80)return {available:false,count:0,reason:'At least 80 closed historical observations are needed.'};
  let candidates=[];
  for(let i=55;i<history.length-20;i++){
   let h=history[i];if(!h||h.cloud!==current.cloud||Math.sign(h.short||0)!==Math.sign(current.short||0))continue;
   let dist=0,n=0;for(const [a,b,scale] of [[h.atrNorm,current.atrNorm,10],[h.momentum,current.momentum,1],[h.direction,current.direction,40],[h.rsiSlope,current.rsiSlope,2]])if(finite(a)&&finite(b)){dist+=Math.abs(a-b)/scale;n++}
   if(n<3||dist/n>0.6)continue;
   const entry=rows[h.i].c,out5=rows[h.i+5]?.c,out20=rows[h.i+20]?.c,window=rows.slice(h.i+1,h.i+21);if(!finite(entry)||!finite(out20)||!window.length)continue;
    let low=Math.min(...window.map(x=>x.l)),peak=Math.max(...window.map(x=>x.h)),outcome=100*(out20/entry-1),outcome5=100*(out5/entry-1),drawdown=100*(low/entry-1),favorable=100*(peak/entry-1),similarity=Math.max(0,1-dist/n);
    candidates.push({i:h.i,t:rows[h.i].t,price:entry,similarity,horizon5:outcome5,horizon20:outcome,positive:outcome>0,drawdown,favorable,recovery:window.findIndex(x=>x.c>=entry)+1,evidence:{cloud:h.cloud,trend:h.short,momentum:h.momentum,atrNorm:h.atrNorm,direction:h.direction,rsi:h.rsi,adx:h.adx,rvol:null}});
  }
   candidates.sort((a,b)=>b.similarity-a.similarity);let nonOverlapping=[];for(const candidate of candidates){if(nonOverlapping.every(x=>Math.abs(x.i-candidate.i)>=20))nonOverlapping.push(candidate);if(nonOverlapping.length===30)break}candidates=nonOverlapping;let returns=candidates.map(x=>x.horizon20),drawdowns=candidates.map(x=>x.drawdown),recoveries=candidates.filter(x=>x.recovery>0).map(x=>x.recovery);
   return candidates.length?{available:true,count:candidates.length,positive:100*candidates.filter(x=>x.positive).length/candidates.length,median:quantile(returns,.5),low:quantile(returns,.25),high:quantile(returns,.75),drawdown:quantile(drawdowns,.5),favorableMedian:quantile(candidates.map(x=>x.favorable),.5),recoveryMedian:quantile(recoveries,.5),sampleDates:candidates.slice(0,8).map(x=>x.t),matches:candidates.slice(0,8)}:{available:false,count:0,reason:'No sufficiently similar verified conditions were found.'};
 }
 function timeline(rows,values,history){
   let transitions=[],last=null;for(let i=Math.max(55,history.length-180);i<history.length;i++){let h=history[i];if(!h)continue;let normalized=history.slice(Math.max(0,i-100),i+1).map(x=>x.atrNorm).filter(finite),pct=percentile(normalized,h.atrNorm),duration=0,volumeWindow=rows.slice(Math.max(0,i-20),i).map(x=>x.v).filter(finite),volumeMean=mean(volumeWindow),rvol=volumeWindow.length>=5&&finite(volumeMean)&&volumeMean>0?rows[i].v/volumeMean:null,pct20=quantile(normalized,.2),pct80=quantile(normalized,.8),spread=finite(pct20)&&finite(pct80)?pct80-pct20:null;for(let j=i;j>=0&&finite(history[j]?.atrNorm)&&pct!==null&&percentile(normalized,history[j].atrNorm)<=15;j--)duration++;let regime=classify(h,pct,duration,rvol,spread);if(regime.name!==last){if(transitions.length)transitions.at(-1).duration=i-transitions.at(-1).i;transitions.push({i:h.i,t:rows[h.i].t,name:regime.name,tone:regime.tone,previous:transitions.at(-1)?.name||'Not observed',detail:regime.detail,evidence:finite(h.adx)?'ADX '+fmt(h.adx,1)+' · RSI '+fmt(h.rsi,1)+' · RVOL '+fmt(rvol,2,'×')+' · '+(h.cloud||'cloud unavailable')+' cloud':'Evidence warming',contributors:{direction:h.short,equilibrium:h.equilibrium,momentum:h.momentum,trendStrength:h.trendStrength,volatilityPct:pct,participation:rvol}});last=regime.name}}
   if(transitions.length)transitions.at(-1).duration=history.length-1-transitions.at(-1).i;return transitions.slice(-20);
 }
 function momentumDescription(s){
  if(!finite(s.rsi)||!finite(s.rsiSlope))return 'Unavailable';
  let side=s.rsi>=55?'Bullish':s.rsi<=45?'Bearish':'Balanced',change=Math.abs(s.rsiSlope)<.05?'stable':s.rsiSlope>0?'accelerating':'decelerating';
  return side+' '+change;
 }
 function analyze(rows,values,periods={},meta={}){
  if(!Array.isArray(rows)||!rows.length)return {available:false,regime:{name:'Insufficient evidence',tone:'muted',detail:'No closed candles are available.'},dimensions:[],levels:[],scenarios:[],evidence:[],fingerprint:{available:false,count:0},timeline:[],meta};
  const annual=({'1h':365*24,'4h':365*6,'1d':365,'1w':52,'1M':12,'1Y':1}[meta.timeframe]||365),history=[];
  for(let i=0;i<rows.length;i++)history.push(sampleState(rows,{...values,rsi:values.rsi||[]},i,{...periods,volPeriods:annual}));
  const i=rows.length-1,current=history[i],volSamples=history.slice(-252).filter(Boolean),vol=volatilityState(current,volSamples),volumeWindow=rows.slice(-21,-1).map(x=>x.v).filter(finite),volumeMean=mean(volumeWindow),rvol=volumeWindow.length>=5&&finite(volumeMean)&&volumeMean>0?rows[i].v/volumeMean:null,swing=swings(rows),regime=rows.length<55?{name:'Developing structure',tone:'muted',detail:'At least 55 closed candles are required for cloud, trend, momentum and strength synthesis.'}:classify(current,vol.pct,vol.duration,rvol,vol.spread),fp=fingerprint(rows,history,current);
  const cloudPolarity=finite(current.ema3)&&finite(current.kijun)?current.ema3>current.kijun?'constructive':'adverse':'unavailable';
  const directionReady=[current.plusDI,current.minusDI].every(finite);
  const dims=[
   ['Direction',current.short>.2?'Upward':current.short<-.2?'Downward':'Unresolved',finite(current.short)&&finite(current.medium)?current.short*.5+current.medium*.5:null,'Price versus EMA19, Tenkan and Kijun; medium term includes EMA50 slope.'],
   ['Structure',swing.state,swing.state.includes('Higher')?1:swing.state.includes('Lower')?-1:0,'Confirmed pivot sequence; unconfirmed market extremes are excluded.'],
   ['Equilibrium',current.cloud,current.equilibrium,'Cloud is '+(current.cloud||'unavailable')+'; EMA50 is '+cloudPolarity+' relative to Kijun'],
   ['Momentum',momentumDescription(current),current.momentum,momentumDescription(current)+' · RSI '+fmt(current.rsi,1)],
   ['Acceleration',finite(current.macdAcceleration)?current.macdAcceleration>0?'Improving':current.macdAcceleration<0?'Weakening':'Stable':'Unavailable',current.macdAcceleration?Math.sign(current.macdAcceleration):null,finite(current.macdAcceleration)?'MACD histogram change '+fmt(current.macdAcceleration,4):'MACD histogram warming'],
   ['Trend strength',finite(current.adx)?current.adx>=30?'Strong':current.adx>=20?'Moderate':'Weak':'Unavailable',current.trendStrength,finite(current.adx)&&directionReady?'ADX '+fmt(current.adx,1)+'; '+(current.direction>0?'+DI':'-DI')+' leads by '+fmt(Math.abs(current.direction),1):'Directional components unavailable'],
   ['Participation',finite(rvol)?rvol>=1.2?'Expanding':rvol<=.8?'Contracting':'Normal':'Unavailable',finite(rvol)?Math.max(-1,Math.min(1,rvol-1)):null,finite(rvol)?'Relative volume '+fmt(rvol,2,'×'):'Fewer than five prior closed-volume samples'],
   ['Volatility',finite(vol.pct)?vol.pct<=15?'Compressed':vol.pct>=85?'Elevated':'Normal':'Unavailable',(finite(vol.pct)?(vol.pct-50)/50:null),'ATR '+fmt(current.atrNorm,2,'%')+' of price · percentile '+fmt(vol.pct,0)+' · compression '+vol.duration+' bars'],
   ['Realized volatility',finite(current.rv)?'Measured':'Unavailable',finite(current.rv)?(current.rv/(vol.median||current.atrNorm||1)-1):null,'20-bar annualized log-return volatility '+fmt(current.rv,1,'%')]
  ].map(([name,state,value,detail])=>({name,state,value:finite(value)?Math.max(-1,Math.min(1,value)):null,detail}));
  const futureA=safeAt(values.spanAraw,i),futureB=safeAt(values.spanBraw,i),chikou=rows[i-26]?.c;
  const levels=[['EMA 19',current.ema,'trend'],['Tenkan 9',current.tenkan,'equilibrium'],['Kijun 26',current.kijun,'equilibrium'],['Cloud ceiling',current.cloudTop,'equilibrium'],['Cloud floor',current.cloudBottom,'equilibrium'],['Last swing high',swing.lastHigh,'structure'],['Last swing low',swing.lastLow,'structure']].filter(([,v])=>finite(v)).map(([name,value,type])=>({name,value,type,atrDistance:finite(current.atr)&&current.atr>0?(current.price-value)/current.atr:null,priceChange:distance(current.price,value),referenceDeviation:finite(current.price)&&current.price?100*(value-current.price)/current.price:null,projected:false})).sort((a,b)=>Math.abs(a.atrDistance)-Math.abs(b.atrDistance));
  const projected=[['Future cloud A',futureA,'future'],['Future cloud B',futureB,'future']].filter(([,v])=>finite(v)).map(([name,value,type])=>({name,value,type,atrDistance:finite(current.atr)&&current.atr>0?(value-current.price)/current.atr:null,projected:true}));
  const scenarios=[];
  if(finite(current.price)&&finite(current.cloudBottom)&&current.price>current.cloudBottom){scenarios.push({name:'Continuation test',tone:current.cloud==='above'?'positive':'muted',text:'Continuation strengthens only if closed candles remain above '+fmt(current.cloudBottom,6)+' with ADX and participation not deteriorating.',invalidates:'A closed acceptance below '+fmt(current.cloudBottom,6)+' contradicts this continuation path.'})}
  else if(finite(current.cloudBottom)){scenarios.push({name:'Equilibrium recovery',tone:'muted',text:'Current price is below the cloud floor '+fmt(current.cloudBottom,6)+'. Recovery begins only if a closed candle reclaims it and momentum/participation improve.',invalidates:'A rejection below '+fmt(current.cloudBottom,6)+' keeps the current recovery path unconfirmed.'})}
  if(current.cloud==='below'&&current.short>0)scenarios.push({name:'Early recovery',tone:'positive',text:'Local trend references improved while the broader cloud remains bearish. Follow-through requires cloud-floored acceptance, stronger ADX and source-confirmed participation.',invalidates:'A close back below '+fmt(current.ema,6)+' with falling momentum invalidates the local recovery.'});
  if(finite(current.rsi)&&current.rsiSlope!==null&&Math.sign(current.rsiSlope)!==Math.sign(current.momentum))scenarios.push({name:'Momentum deceleration',tone:'muted',text:(current.momentum<0?'Bearish momentum is becoming less adverse.':'Bullish momentum is losing momentum.')+' This is a rate-of-change observation, not a reversal signal.',invalidates:'Fresh momentum acceleration or structural acceptance is required before calling a reversal.'});
  if(finite(current.atr)&&finite(vol.p80))scenarios.push({name:'Volatility transition',tone:'muted',text:'Normalized ATR '+fmt(vol.pct,0)+'th percentile. Expansion beyond '+fmt(vol.p80,2,'%')+' requires price-level and participation confirmation to classify direction.',invalidates:'Range expansion without structural acceptance remains volatility, not direction.'});
  const fpText=fp.available?'Median 20-bar outcome '+fmt(fp.median,2,'%')+'; middle 50% '+fmt(fp.low,2,'%')+' to '+fmt(fp.high,2,'%')+'; '+fmt(fp.positive,0,'%')+' positive; median drawdown '+fmt(fp.drawdown,2,'%')+'. Sample '+fp.count:fp.reason;
  const regimeTimeline=timeline(rows,values,history),currentEvolution=regimeTimeline.at(-1),regimeFrequency=regimeTimeline.filter(x=>x.name===regime.name).length;
  const evidence=[
   ['Facts','Price '+fmt(current.price,6)+' · '+fmt(current.atrNorm,2,'%')+' ATR · RSI '+fmt(current.rsi,1)+' · ADX '+fmt(current.adx,1)+'.'],
   ['Direction','+DI '+fmt(current.plusDI,1)+'; -DI '+fmt(current.minusDI,1)+'; EMA19 slope '+fmt(current.emaSlope,3,'%/bar')+'.'],
   ['Equilibrium','Price is '+(current.cloud||'unavailable')+' the displaced cloud; Tenkan is '+(finite(current.tenkan)&&finite(current.kijun)?current.tenkan>current.kijun?'above':'below':'unavailable')+' Kijun.'],
   ['Chikou & future cloud','Chikou compares current price with '+fmt(chikou,6)+' from 26 bars ago; future spans A/B are '+fmt(futureA,6)+' / '+fmt(futureB,6)+'.'],
   ['Historical fingerprint',fpText+' Historical similarity is descriptive, not predictive certainty.'],
   ['Data','Closed candles '+rows.length+' · coverage '+new Date(rows[0].t).toISOString().slice(0,10)+' to '+new Date(rows.at(-1).t).toISOString().slice(0,10)+'.']
  ].map(([name,text])=>({name,text}));
  return {available:true,regime,dimensions:dims,levels,projectedLevels:projected,scenarios,evidence,fingerprint:fp,timeline:regimeTimeline,evolution:{currentDuration:currentEvolution?.duration||0,previousRegime:currentEvolution?.previous||'Not observed',frequency:regimeFrequency,sampleTransitions:regimeTimeline.length,currentContributors:currentEvolution?.contributors||null},volatility:vol,metrics:{current,rvol},meta:{...meta,closedAt:rows[i].t,closedCandles:rows.length}};
 }
 function closedRows(rows,tf,intervals,now=Date.now()){if(!Array.isArray(rows))return [];let ms=intervals?.[tf]*60000;return rows.filter(b=>finite(b?.t)&&finite(b?.c)&&(!ms?b.t<now:b.t+ms<=now))}
 function definitions(){
  return [
   {name:'Normalized ATR','text':'ATR(14) ÷ closing price × 100. Percentiles compare normalized ATR, avoiding direct comparisons across different price regimes.'},
   {name:'Realized volatility','text':'Population-style sample standard deviation of the last 20 log returns, annualized using the selected timeframe frequency.'},
   {name:'Trend and momentum','text':'Trend uses only sign/alignment of price references; momentum uses RSI distance from 50. Acceleration is the current minus previous MACD histogram.'},
   {name:'ADX / DMI','text':'Wilder-smoothed +DI, -DI and ADX. Strength is normalized continuously as max(0, min(1, (ADX − 15) / 25)); labels at 20 and 30 are descriptive bands, not trade thresholds.'},
   {name:'Equilibrium distances','text':'Price change from reference = (price/reference − 1) × 100. ATR distance = (reference/price difference) ÷ ATR. Future cloud values are projected and not current support.'},
   {name:'Historical fingerprint','text':'Matches require the same cloud state and comparable momentum, normalized volatility and directional pressure. Outcomes describe only the verified loaded history.'}
  ];
 }
 function activeEvidence(rows,values,periods={},enabled={},meta={}){
  if(!rows.length)return [];
  const i=rows.length-1,price=rows[i].c,last=(key)=>safeAt(values[key],i),priceText=v=>finite(v)&&price?distance(price,v):null;
  const reference=(id,key,name,period)=>{let value=last(key);return finite(value)?{id,name,state:price>value?'Above':price<value?'Below':'At reference',value:priceText(value),detail:name+(period?' '+period:'')+' '+fmt(value,6)+'; price distance '+fmt(priceText(value),2,'%')}:null};
  const items=[];
  if(enabled.EMA)items.push(reference('EMA','ema','EMA',periods.EMA));
  if(enabled.EMA2)items.push(reference('EMA2','ema2','Secondary EMA',periods.EMA2));
  if(enabled.EMA3)items.push(reference('EMA3','ema3','Third EMA',periods.EMA3));
  if(enabled.SMA)items.push(reference('SMA','sma','SMA',periods.SMA));
  if(enabled.WMA)items.push(reference('WMA','wma','Weighted MA',periods.WMA));
  if(enabled.VWAP){let v=last('vwap'),intraday=['1m','5m','15m','30m','1h','4h'].includes(meta.timeframe);items.push(intraday&&finite(v)?{name:'UTC session VWAP',state:price>v?'Above VWAP':price<v?'Below VWAP':'At VWAP',value:Math.max(-1,Math.min(1,priceText(v)/5)),detail:'Session VWAP '+fmt(v,6)+'; price distance '+fmt(priceText(v),2,'%')}:intraday?null:{name:'UTC session VWAP',state:'Timeframe mismatch',value:null,detail:'Weekly/monthly/yearly bars are not suitable for an intraday UTC-session VWAP. Use 1m–4h for this reference.'})}
  if(enabled.BOLL){let upper=last('upper'),mid=last('mid'),lower=last('lower'),width=finite(upper)&&finite(lower)&&finite(mid)&&mid?100*(upper-lower)/mid:null,position=finite(upper)&&finite(lower)&&upper!==lower?100*(price-lower)/(upper-lower):null,bandState=price>upper?'Above upper band':price<lower?'Below lower band':position<20?'Lower band area':position>80?'Upper band area':'Within bands';items.push(finite(position)?{name:'Bollinger Bands',state:bandState,value:(position-50)/50,detail:'Band position '+fmt(position,1,'%')+' · width '+fmt(width,2,'%')+' · basis '+fmt(mid,6)+' · period '+periods.BOLL+' / 2σ'}:null)}
  if(enabled.ICHIMOKU){let a=last('spanA'),b=last('spanB'),tenkan=last('tenkan'),kijun=last('kijun'),top=Math.max(a,b),bottom=Math.min(a,b);items.push([a,b,tenkan,kijun].every(finite)?{name:'Ichimoku',state:price>top?'Above cloud':price<bottom?'Below cloud':'Inside cloud',value:price>top?1:price<bottom?-1:0,detail:(a>=b?'Bullish':'Bearish')+' cloud · Tenkan '+(tenkan>kijun?'above':'below')+' Kijun; cloud '+fmt(bottom,6)+' to '+fmt(top,6)}:null)}
  if(enabled.DONCHIAN){let hi=last('donHigh'),lo=last('donLow');items.push([hi,lo].every(finite)?{name:'Donchian Channel',state:price>=hi?'At upper extreme':price<=lo?'At lower extreme':'Within range',value:hi!==lo?(2*(price-lo)/(hi-lo)-1):0,detail:'Range '+fmt(lo,6)+' to '+fmt(hi,6)+' over '+periods.DONCHIAN+' closed candles'}:null)}
  if(enabled.KELTNER){let hi=last('kcUpper'),lo=last('kcLower');items.push([hi,lo].every(finite)?{name:'Keltner Channel',state:price>hi?'Above channel':price<lo?'Below channel':'Inside channel',value:hi!==lo?(2*(price-lo)/(hi-lo)-1):0,detail:'Channel '+fmt(lo,6)+' to '+fmt(hi,6)+'; trend/volatility envelope'}:null)}
  const oscillator=(flag,key,name,low,high)=>{let v=last(key),warm=values[key]?.slice(-20).filter(finite).length,center=(high+low)/2;items.push(finite(v)?{name,state:v<=low?'Oversold / depressed':v<low+10?'Bearish, near extreme':v>=high?'Overbought / elevated':v>high-10?'Bullish, near extreme':'Middle range',value:Math.max(-1,Math.min(1,(v-center)/((high-low)/2))),detail:name+' '+fmt(v,2)+' · descriptive bands '+low+' / '+high+(warm<20?' · '+warm+' recent valid samples':'')}:null)};
  if(enabled.RSI)oscillator('RSI','rsi','RSI('+(periods.RSI||14)+')',30,70);
  if(enabled.MFI)oscillator('MFI','mfi','MFI('+(periods.MFI||14)+')',20,80);
  if(enabled.STOCH)oscillator('STOCH','stoch','Stochastic',20,80);
  if(enabled.WILLR)oscillator('WILLR','willr','Williams %R',-80,-20);
  if(enabled.ADX){let adx=last('adx'),plus=last('plusDI'),minus=last('minusDI'),direction=[plus,minus].every(finite)?plus-minus:null;items.push(finite(adx)?{name:'ADX / DMI',state:adx>=30?'Strong '+(direction>=0?'bullish':'bearish')+' trend':adx>=20?'Moderate '+(direction>=0?'bullish':'bearish')+' trend':'Weak directional trend',value:[adx,direction].every(finite)?Math.sign(direction)*Math.min(1,Math.max(0,(adx-15)/25)):null,detail:'ADX '+fmt(adx,1)+' · '+([plus,minus].every(finite)?(plus>minus?'+DI':'-DI')+' leads by '+fmt(Math.abs(plus-minus),1):'DMI warming')}:null)}
  if(enabled.MACD){let macd=last('macd'),signal=last('signal'),hist=last('hist');items.push(finite(hist)?{name:'MACD',state:hist>0?'Histogram positive':hist<0?'Histogram negative':'Histogram flat',value:Math.sign(hist),detail:'MACD '+fmt(macd,6)+' · signal '+fmt(signal,6)+' · histogram '+fmt(hist,6)}:null)}
  if(enabled.CCI){let cci=last('cci');items.push(finite(cci)?{name:'CCI',state:cci>=100?'Above +100':cci<=-100?'Below -100':'Within normal bands',value:cci/200,detail:'CCI '+fmt(cci,1)+' · period '+periods.CCI}:null)}
  if(enabled.ROC){let roc=last('roc');items.push(finite(roc)?{name:'Rate of Change',state:roc>0?'Positive rate':roc<0?'Negative rate':'Flat',value:Math.sign(roc),detail:'ROC '+fmt(roc,2,'%')+' over '+periods.ROC+' bars'}:null)}
  if(enabled.ATR){let atr=last('atr');items.push(finite(atr)?{name:'ATR',state:'Range measured',value:atr/price,detail:'ATR '+fmt(atr,6)+' · '+fmt(100*atr/price,2,'%')+' of closing price'}:null)}
  if(enabled.OBV){let obv=last('obv'),prior=safeAt(values.obv,i-1);items.push(finite(obv)?{name:'On-Balance Volume',state:[obv,prior].every(finite)?obv>prior?'Accumulating':obv<prior?'Distributing':'Flat':'Warming',value:[obv,prior].every(finite)?Math.sign(obv-prior):null,detail:'OBV '+fmt(obv,0)+' · '+(finite(prior)?fmt(obv-prior,0)+' versus prior close':'baseline unavailable')}:null)}
  if(enabled.VOL){let v=rows[i].v,history=rows.slice(Math.max(0,i-20),i).map(x=>x.v).filter(finite),avg=mean(history),ratio=finite(avg)&&avg>0?v/avg:null;items.push(finite(ratio)?{name:'Volume',state:ratio>=1.2?'Above 20-bar average':ratio<=.8?'Below 20-bar average':'Near 20-bar average',value:Math.max(-1,Math.min(1,ratio-1)),detail:'Current '+fmt(v,0)+' · 20-bar average '+fmt(avg,0)+' · '+fmt(ratio,2,'×')}:null)}
  const idByName={'UTC session VWAP':'VWAP','Bollinger Bands':'BOLL','Ichimoku':'ICHIMOKU','Donchian Channel':'DONCHIAN','Keltner Channel':'KELTNER','ADX / DMI':'ADX','MACD':'MACD','CCI':'CCI','Rate of Change':'ROC','Williams %R':'WILLR','ATR':'ATR','On-Balance Volume':'OBV','Volume':'VOL','Stochastic':'STOCH'};
  return items.filter(Boolean).map(item=>({...item,id:item.id||idByName[item.name]||({RSI:'RSI',MFI:'MFI',STOCH:'STOCH'}[item.name.split('(')[0]]),value:finite(item.value)?Math.max(-1,Math.min(1,item.value)):null}));
 }
 function consensus(evidence,registry){
  const eligible=(Array.isArray(evidence)?evidence:[]).filter(item=>{let definition=registry?.get?.(item.id);return definition?.consensus?.eligible&&Number.isFinite(item.value)}),excluded=(Array.isArray(evidence)?evidence:[]).filter(item=>!eligible.includes(item)).map(item=>({id:item.id,name:item.name,reason:registry?.get?.(item.id)?.consensus?.reason||(!Number.isFinite(item.value)?'Unavailable or not initialized':'Not registered for consensus')}));
  const grouped={};for(const item of eligible){let dimension=registry.get(item.id).consensus.dimension;(grouped[dimension]??=[]).push(item)}
  const dimensions=Object.entries(grouped).map(([name,items])=>{let value=items.reduce((sum,item)=>sum+item.value,0)/items.length,positive=items.filter(x=>x.value>.2).length,negative=items.filter(x=>x.value<-.2).length;return {name,value,positive,negative,neutral:items.length-positive-negative,count:items.length,items}});
  const directional=dimensions.filter(x=>['trend','momentum','equilibrium','structure','acceleration','participation','trend-strength'].includes(x.name)),positive=directional.filter(x=>x.value>.15).length,negative=directional.filter(x=>x.value<-.15).length,neutral=directional.length-positive-negative,coverage=dimensions.length,agreement=directional.length?(Math.max(positive,negative)/directional.length):null,score=directional.length?mean(directional.map(x=>x.value)):null;
  const contradictions=[];for(let a=0;a<directional.length;a++)for(let b=a+1;b<directional.length;b++)if(Math.sign(directional[a].value)!==Math.sign(directional[b].value)&&Math.abs(directional[a].value)>.2&&Math.abs(directional[b].value)>.2)contradictions.push(directional[a].name+' contradicts '+directional[b].name);
  return {score,agreement,coverage,directionalDimensions:directional.length,positive,negative,neutral,contradictions:contradictions.slice(0,4),dimensions,excluded};
 }
 return {analyze,activeEvidence,consensus,closedRows,definitions,slope,percentile,distance,swings,realizedVol};
})();
