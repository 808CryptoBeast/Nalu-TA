/* Evidence synthesis; returns null rather than inventing unavailable values. */
const MarketIntelligence=(()=>{
 const finite=Number.isFinite,mean=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null;
 const slope=(a,n=5)=>{if(!Array.isArray(a))return null;let v=a.slice(-n).filter(finite);if(v.length<3)return null;let m=mean(v);return (v.at(-1)-v[0])/Math.max(1,v.length-1)/(Math.abs(m)||1)*100};
 const percentile=(a,v)=>{let x=a.filter(finite).sort((a,b)=>a-b);if(!x.length||!finite(v))return null;let below=x.filter(n=>n<v).length;return 100*below/x.length};
 const distance=(price,ref)=>finite(price)&&finite(ref)&&ref!==0?100*(price/ref-1):null;
 const trendState=score=>score>0.5?'Upward':score<-.5?'Downward':'Neutral';
 function swings(rows,window=3){
  let highs=[],lows=[];
  for(let i=window;i<rows.length-window;i++){
   let before=rows.slice(i-window,i),after=rows.slice(i+1,i+window+1),b=rows[i];
   if(before.every(x=>b.h>x.h)&&after.every(x=>b.h>x.h))highs.push({i,t:b.t,p:b.h});
   if(before.every(x=>b.l<x.l)&&after.every(x=>b.l<x.l))lows.push({i,t:b.t,p:b.l});
  }
  let hp=highs.at(-2),hl=highs.at(-1),lp=lows.at(-2),ll=lows.at(-1);
  const state=hl&&hp&&ll&&lp?(hl.p>hp.p&&ll.p>lp.p?'Higher highs and lows':hl.p<hp.p&&ll.p<lp.p?'Lower highs and lows':'Sequence unsettled'):'Insufficient confirmed pivots';
  return {state,lastHigh:hl?.p??null,lastLow:ll?.p??null};
 }
 function analyze(rows,values,periods={},meta={}){
  if(!Array.isArray(rows)||rows.length<1)return {available:false,regime:{name:'Insufficient evidence',tone:'muted',detail:'No closed candles are available.'},dimensions:[],levels:[],scenarios:[],evidence:[],meta};
  const i=rows.length-1,b=rows[i],price=b.c,previous=rows[i-1]?.c;
  const emaSlope=slope(values.ema),mediumSlope=slope(values.ema3),rsiSlope=slope(calcSafe(values.rsi),5),macdSlope=slope(values.macd),atrSlope=slope(values.atr),volumeWindow=rows.slice(-21,-1).map(x=>x.v).filter(finite),volumeMean=mean(volumeWindow),rvol=volumeWindow.length&&finite(volumeMean)&&volumeMean>0?b.v/volumeMean:null;
  const ema=values.ema[i],ema2=values.ema2?.[i],ema3=values.ema3?.[i],tenkan=values.tenkan[i],kijun=values.kijun[i],cloudA=values.spanA[i],cloudB=values.spanB[i],futureA=values.spanAraw?.[i],futureB=values.spanBraw?.[i],adx=values.adx[i],plusDI=values.plusDI?.[i],minusDI=values.minusDI?.[i],rsi=values.rsi?.[i],mfi=values.mfi?.[i],atr=values.atr?.[i];
  const cloudTop=[cloudA,cloudB].every(finite)?Math.max(cloudA,cloudB):null,cloudBottom=[cloudA,cloudB].every(finite)?Math.min(cloudA,cloudB):null,cloudPosition=finite(price)&&finite(cloudTop)&&finite(cloudBottom)?price>cloudTop?'above':price<cloudBottom?'below':'inside':null;
  const futurePolarity=[futureA,futureB].every(finite)?futureA>futureB?'bullish':futureA<futureB?'bearish':'flat':null,chikou=rows[i-26]?.c,derivedChikou=finite(chikou)?price>chikou?'above':price<chikou?'below':'at':null;
  const roc=values.roc?.[i],macd=values.macd?.[i],hist=values.hist?.[i],priorHist=values.hist?.[i-1],acceleration=[hist,priorHist].every(finite)?hist-priorHist:null,comparison=rows[i-8],priorMomentum=values.rsi?.[i-8],divergence=comparison&&finite(priorMomentum)&&finite(rsi)?price>comparison.c&&rsi<priorMomentum?'Bearish divergence':price<comparison.c&&rsi>priorMomentum?'Bullish divergence':'None detected':null;
  const atrSamples=values.atr?.slice(-100).filter(finite)||[],atrPercentile=percentile(atrSamples,atr),rangePct=finite(atr)&&price?100*atr/price:null,obvSlope=slope(values.obv,8),adxSlope=slope(values.adx,5),swing=swings(rows);
  const short=finite(ema)&&finite(tenkan)&&finite(kijun)?((Math.sign(price-ema)+Math.sign(price-tenkan)+Math.sign(price-kijun)+Math.sign(tenkan-kijun))/4):null;
  const medium=finite(ema3)&&finite(kijun)?((Math.sign(price-ema3)+Math.sign(price-kijun)+Math.sign(ema3-kijun))/3):null;
  const long=cloudPosition?(cloudPosition==='above'?1:cloudPosition==='below'?-1:0):null;
  const direction=finite(plusDI)&&finite(minusDI)?plusDI-minusDI:null;
  const aligned=[short,medium,long].filter(finite),alignment=aligned.length?mean(aligned):null;
  let regime={name:'Consolidation / transition',tone:'muted',detail:'Evidence does not establish a persistent directional regime.'};
  if(rows.length<55||![ema,kijun,cloudA,cloudB,adx,rsi].every(finite))regime={name:'Developing structure',tone:'muted',detail:'At least 55 closed candles are needed for complete trend, cloud, momentum and strength inputs.'};
  else if(finite(atrPercentile)&&atrPercentile<15)regime={name:'Volatility compression',tone:'muted',detail:'ATR is below its 15th historical percentile; expansion pressure may be building, but direction is unresolved.'};
  else if(finite(atrPercentile)&&atrPercentile>90)regime={name:'Volatility expansion',tone:'neutral',detail:'ATR is above its 90th historical percentile; larger ranges increase false-break and timing risk.'};
  else if(finite(rsi)&&(rsi>=78&&divergence==='Bearish divergence'||rsi<=22&&divergence==='Bullish divergence'))regime={name:'Potential momentum exhaustion',tone:'neutral',detail:'Momentum is at an extreme while its direction diverges from the eight-bar price move. Confirmation still requires structure and participation.'};
  else if(cloudPosition==='below'&&price>ema&&price>tenkan&&price>kijun&&medium>0&&rsi>=50)regime={name:'Developing recovery',tone:'positive',detail:'Local trend and momentum have improved, but price remains below the broader bearish equilibrium cloud. This is a possible recovery, not an established uptrend.'};
  else if(cloudPosition==='above'&&short>0&&medium>0&&adx>=25&&direction>0)regime={name:'Confirmed uptrend',tone:'positive',detail:'Price, short/medium trend references, bullish equilibrium and directional strength align above the cloud.'};
  else if(cloudPosition==='below'&&short<0&&medium<0&&adx>=25&&direction<0)regime={name:'Confirmed downtrend',tone:'negative',detail:'Price, short/medium trend references, bearish equilibrium and directional strength align below the cloud.'};
  else if(cloudPosition==='above'&&!(price>ema&&rsi>=50))regime={name:'Corrective movement',tone:'neutral',detail:'Price remains above equilibrium, but short-term momentum or trend acceptance has weakened.'};
  else if(cloudPosition==='below'&&!(price<ema&&rsi<=50))regime={name:'Developing recovery',tone:'positive',detail:'Evidence is improving beneath the cloud, but the wider equilibrium remains bearish.'};
  else if(finite(slope(values.ema,8))&&Math.abs(slope(values.ema,8))<.04&&finite(adx)&&adx<20)regime={name:'Consolidation',tone:'muted',detail:'Short-trend slope and directional strength are weak; range behavior is dominant.'};
  else if(finite(adx)&&adx>=25&&finite(adxSlope)&&adxSlope<-.8)regime={name:'Potential trend transition',tone:'neutral',detail:'Trend strength is established but fading; the next structural change requires confirmation.'};
  const labels=[
   ['Short trend',trendState(short),short,finite(emaSlope)?'EMA 19 slope '+emaSlope.toFixed(2)+'%/bar':'Waiting for EMA slope'],
   ['Medium trend',trendState(medium),medium,finite(ema3)&&finite(price)?'Price '+distance(price,ema3).toFixed(2)+'% from EMA '+(periods.EMA3||11):'Insufficient medium history'],
   ['Long equilibrium',cloudPosition==='above'?'Above cloud':cloudPosition==='below'?'Below cloud':cloudPosition==='inside'?'Inside cloud':'Unavailable',long,cloudPosition?futurePolarity?'Future cloud '+futurePolarity:'Future cloud warming':'Cloud warming up'],
   ['Momentum',finite(rsi)?rsi>=55?'Positive':rsi<=45?'Negative':'Balanced':'Unavailable',finite(rsi)?(rsi-50)/50:null,finite(rsiSlope)?'RSI slope '+rsiSlope.toFixed(2)+'%/bar':'Momentum slope unavailable'],
   ['Momentum acceleration',finite(acceleration)?acceleration>0?'Increasing':acceleration<0?'Decreasing':'Stable':'Unavailable',finite(acceleration)?Math.sign(acceleration):null,finite(hist)?'MACD histogram '+hist.toFixed(4)+(divergence&&divergence!=='None detected'?' · '+divergence:''):'MACD warming'],
   ['Trend strength',finite(adx)?adx>=25?'Established':'Weak':'Unavailable',finite(adx)?Math.min(1,adx/40):null,finite(direction)?(direction>0?'+DI leads':'-DI leads')+' · ADX '+adx.toFixed(1):'Directional components warming'],
   ['Participation',finite(rvol)?rvol>=1.2?'Expanding':rvol<=.8?'Contracting':'Normal':'Unavailable',finite(rvol)?rvol-1:null,finite(rvol)?'Relative volume '+rvol.toFixed(2)+'×':'Prior volume unavailable'],
   ['Volatility',finite(atrPercentile)?atrPercentile<15?'Compressed':atrPercentile>85?'Elevated':'Normal':'Unavailable',finite(atrPercentile)?(atrPercentile-50)/50:null,finite(rangePct)?'ATR '+rangePct.toFixed(2)+'% of price':'ATR warming'],
   ['Structure',swing.state,swing.state.includes('Higher')?1:swing.state.includes('Lower')?-1:0,swing.lastHigh?'Last high '+swing.lastHigh.toFixed(6)+' · low '+swing.lastLow.toFixed(6):'Needs confirmed swing pairs']
  ];
  const dimensions=labels.map(([name,state,value,detail])=>({name,state,value:finite(value)?Math.max(-1,Math.min(1,value)):null,detail}));
  const levelItems=[['EMA '+(periods.EMA||19),ema,'trend'],['Tenkan 9',tenkan,'equilibrium'],['Kijun 26',kijun,'equilibrium'],['Cloud ceiling',cloudTop,'equilibrium'],['Cloud floor',cloudBottom,'equilibrium'],['Future cloud A',futureA,'future'],['Future cloud B',futureB,'future'],['Last swing high',swing.lastHigh,'structure'],['Last swing low',swing.lastLow,'structure']].filter(([,v])=>finite(v)).map(([name,value,type])=>({name,value,type,distance:distance(price,value),referenceDeviation:price?100*(value-price)/price:null}));
  const scenarios=[];
  if(finite(cloudBottom)&&finite(cloudTop)){
   scenarios.push({name:'Strengthen',text:cloudPosition==='below'?'Closed candles above '+cloudBottom.toFixed(6)+', with improving slope and expanding participation, would strengthen the recovery thesis.':'Sustained closes beyond '+cloudTop.toFixed(6)+' with ADX rising would strengthen directional acceptance.',invalidates:'A return below '+cloudBottom.toFixed(6)+' weakens this path.'});
   scenarios.push({name:'Weaken',text:cloudPosition==='below'?'Failure to hold '+ema.toFixed(6)+' alongside a falling RSI or -DI expansion would keep the broader bearish equilibrium dominant.':'A move inside the cloud with momentum deceleration would reduce trend confirmation.',invalidates:regime.name.includes('uptrend')?'A close below the cloud floor invalidates the confirmed-uptrend interpretation.':'A new lower close with adverse directional strength changes the evidence.'});
  }
  scenarios.push({name:'Volatility path',text:finite(atrPercentile)&&atrPercentile<15?'Compression can resolve either direction; require a close beyond structure with range expansion before assigning direction.':'Rising ATR without structural acceptance can signal churn. Compare expansion with price location and participation.',invalidates:'Do not treat volatility expansion alone as directional evidence.'});
  const evidence=[
   ['Trend','EMA 19 '+(finite(distance(price,ema))?distance(price,ema).toFixed(2)+'% from reference':'unavailable')+'; slope '+(finite(emaSlope)?emaSlope.toFixed(2)+'%/bar':'unavailable')],
   ['Equilibrium','Price '+(cloudPosition||'unavailable')+' the displaced cloud; Tenkan is '+(finite(tenkan)&&finite(kijun)?tenkan>kijun?'above':'below':'unavailable')+' Kijun'],
   ['Momentum','RSI '+(finite(rsi)?rsi.toFixed(1):'unavailable')+'; ROC '+(finite(roc)?roc.toFixed(2)+'%':'unavailable')+'; MACD acceleration '+(finite(acceleration)?acceleration.toFixed(4):'unavailable')],
   ['Direction','ADX '+(finite(adx)?adx.toFixed(1):'unavailable')+'; +DI '+(finite(plusDI)?plusDI.toFixed(1):'unavailable')+'; -DI '+(finite(minusDI)?minusDI.toFixed(1):'unavailable')],
   ['Participation','Relative volume '+(finite(rvol)?rvol.toFixed(2)+'×':'unavailable')+'; OBV slope '+(finite(obvSlope)?obvSlope.toFixed(3)+'%':'unavailable')],
   ['Ichimoku','Chikou is '+(derivedChikou||'unavailable')+' price from 26 bars ago; future cloud is '+(futurePolarity||'unavailable')],
   ['Structure',swing.state+'; historical ATR percentile '+(finite(atrPercentile)?atrPercentile.toFixed(0)+'th':'unavailable')]
  ].map(([name,text])=>({name,text}));
  return {available:true,regime,dimensions,levels:levelItems.sort((a,b)=>b.value-a.value),scenarios,  evidence,metrics:{price,emaSlope,rsiSlope,macdSlope,atrPercentile,rvol,alignment,chikou,futureA,futureB,divergence},meta:{...meta,closedAt:b.t,closedCandles:rows.length}};
 }
 function closedRows(rows,tf,intervals,now=Date.now()){
  if(!rows?.length)return [];
  const ms=intervals?.[tf]*60000;
  return rows.filter(b=>finite(b.t)&&finite(b.c)&&(!ms?b.t<now:b.t+ms<=now));
 }
 function definitions(){
  return [
   {name:'Normalized trend distance',text:'100 × (price − reference) ÷ reference. This is percentage deviation from the selected reference.'},
   {name:'Relative volume',text:'Latest closed candle volume ÷ mean volume of the prior 20 closed candles.'},
   {name:'ADX and DMI',text:'Wilder smoothing of directional movement and true range. ADX measures strength; +DI and -DI indicate direction.'},
   {name:'Ichimoku displacement',text:'Current cloud uses 26-period displaced source values. Future spans use the latest raw Tenkan/Kijun and 52-period midpoint without claiming look-ahead.'},
   {name:'Historical percentile',text:'Percent rank against the available loaded closed-candle sample, not a complete-market distribution.'}
  ];
 }
 const calcSafe=v=>Array.isArray(v)?v:[];
 return {analyze,closedRows,definitions,slope,percentile,distance,swings};
})();
