/* Provider-independent candle/quote adapter. No fabricated data on the live path. */
const Market = (() => {
 const intervals={'1m':1,'5m':5,'15m':15,'30m':30,'1h':60,'4h':240,'1d':1440,'1w':10080,'15d':21600,'1M':43200,'3M':129600,'1Y':525600};
 const coreSymbols=['XRP','BTC','ETH','SOL','FLR','ADA','AVAX','LINK','DOGE','XLM','LTC','BCH','DOT','ATOM','UNI','AAVE','ALGO','HBAR','NEAR','SUI','APT','ARB','OP','FIL','ETC','TRX','XTZ','INJ','RENDER','PEPE','SHIB','USDC'],symbols=[...coreSymbols];
 const errors=new Map(),cache=new Map(),inflight=new Map(),quotes={},listeners=new Set();let socket=null,watched=null,generation=0,reconnect=null,lastSocketMessage=0,lastCandleUpdate=0,retries=0,active=false,streamState='connecting',pending=false;
 const valid=b=>[b.t,b.o,b.h,b.l,b.c,b.v].every(Number.isFinite)&&b.t>0&&b.l>0&&b.h>=Math.max(b.o,b.c)&&b.l<=Math.min(b.o,b.c)&&b.v>=0;
 const key=(s,tf)=>s+':'+tf;
 const notify=(type)=>listeners.forEach(f=>f(type));
 function normalize(rows){return [...new Map(rows.filter(valid).map(x=>[x.t,x])).values()].sort((a,b)=>a.t-b.t)}
 function merge(a,b){return normalize([...a,...b]).slice(-40000)}
 const archiveDB=(()=>{if(typeof indexedDB==='undefined')return Promise.resolve(null);try{return new Promise(resolve=>{const req=indexedDB.open('nalu-candle-archive',1);req.onupgradeneeded=()=>req.result.createObjectStore('candles');req.onsuccess=()=>resolve(req.result);req.onerror=()=>resolve(null)})}catch{return Promise.resolve(null)}})();
 async function archived(k){try{const db=await archiveDB;if(!db)return [];return await new Promise(resolve=>{const req=db.transaction('candles','readonly').objectStore('candles').get(k);req.onsuccess=()=>resolve(req.result||[]);req.onerror=()=>resolve([])})}catch{return []}}
 async function archive(k,rows,tf){try{const db=await archiveDB;if(!db)return;const closed=rows.filter(b=>b.t+intervals[tf]*60000<=Date.now());db.transaction('candles','readwrite').objectStore('candles').put(closed.slice(-12000),k)}catch{}}
 async function request(path){if(path.startsWith('/api/')&&typeof document!=='undefined'&&document.documentElement.dataset.naluApi==='static')throw Error('Market API unavailable on this static host');const r=await fetch(path,{cache:'no-store',signal:AbortSignal.timeout(12000)});let j;try{j=await r.json()}catch{throw Error('Market API unavailable on this host')}if(!r.ok||(Array.isArray(j.error)?j.error.length:!!j.error))throw Error(j.error||'HTTP '+r.status);return j}
 async function history(s,tf,{fresh=false}={}){
  const k=key(s,tf),old=cache.get(k);if(typeof Calendar!=='undefined'&&Calendar.isCalendar(tf)){let d=await history(s,'1d',{fresh});let out={...d,rows:Calendar.aggregate(d.rows,tf)};cache.set(k,out);return out;}if(!fresh&&old?.rows?.length&&Date.now()-old.at<60000)return old;
  if(inflight.has(k))return inflight.get(k);
  const task=(async()=>{
   let j;try{j=await request('/api/ohlc?symbol='+encodeURIComponent(s)+'&interval='+intervals[tf])}catch(gatewayError){
   // Same verified exchange, direct public REST fallback (only where its CORS policy permits).
   try{const pair=({BTC:'XBT',DOGE:'XDG'}[s]||s)+'USD';const raw=await request('https://api.kraken.com/0/public/OHLC?pair='+pair+'&interval='+intervals[tf]);if(raw.error?.length||!raw.result)throw Error('Exchange response unavailable');const values=Object.entries(raw.result).find(([k,v])=>k!=='last'&&Array.isArray(v))?.[1];if(!values?.length)throw Error('No candles');j={source:'Kraken spot',symbol:s,interval:intervals[tf],receivedAt:Date.now(),candles:values.map(r=>({t:+r[0]*1000,o:+r[1],h:+r[2],l:+r[3],c:+r[4],w:+r[5],v:+r[6],trades:+r[7]}))};}catch{errors.set(k,Date.now());throw gatewayError}
   }
   if(j.symbol!==s||j.interval!==intervals[tf]||j.source!=='Kraken spot')throw Error('Source mismatch');
   const rows=normalize(j.candles);if(!rows.length)throw Error('No valid candles');
   // REST is authoritative history; preserve newer websocket samples received during request.
   const saved=await archived(k),latest=cache.get(k);let combined=merge(merge(merge(saved,latest?.rows||[]),rows),latest?.at>j.receivedAt?(latest.rows.filter(x=>x.t>=rows.at(-1).t)):[]);
   const out={rows:combined,archiveError:j.archiveError,at:Math.max(j.receivedAt,latest?.at||0),restAt:j.receivedAt};cache.set(k,out);archive(k,combined,tf);errors.delete(k);return out;
  })();
  inflight.set(k,task);try{return await task}finally{inflight.delete(k)}
 }
 const tickerSymbols=()=>[...new Set([...coreSymbols,...(watched?.s&&symbols.includes(watched.s)?[watched.s]:[])])];
 async function refreshQuotes(){if(pending||!active)return;pending=true;try{let j=await request('/api/tickers?symbols='+encodeURIComponent(tickerSymbols().join(',')));if(j.source!=='Kraken spot')throw Error('Source mismatch');for(const [s,q] of Object.entries(j.quotes)){if(!(q.last>0))continue; if(!quotes[s]||(!quotes[s].exchangeTime||Date.now()-quotes[s].receivedAt>25000)&&quotes[s].receivedAt<=q.receivedAt)quotes[s]={...q,change:q.change??null};}notify('quotes')}catch(e){notify('quotes')}finally{pending=false}}
 function stop(){active=false;generation++;clearTimeout(reconnect);if(socket){socket.onclose=null;socket.close();socket=null}watched=null;streamState='offline';}
 function connect(){if(!active||!watched)return;let g=++generation;clearTimeout(reconnect);if(socket){socket.onclose=null;socket.close()}streamState='connecting';notify('status');
  try{socket=new WebSocket('wss://ws.kraken.com/v2')}catch{retry(g);return}
  let ws=socket;
  ws.onopen=()=>{if(g!==generation)return;lastSocketMessage=Date.now();ws.send(JSON.stringify({method:'subscribe',params:{channel:'ticker',symbol:tickerSymbols().map(s=>s+'/USD'),snapshot:true}}));if(!['1M','3M','1Y'].includes(watched.tf))ws.send(JSON.stringify({method:'subscribe',params:{channel:'ohlc',symbol:[watched.s+'/USD'],interval:intervals[watched.tf],snapshot:true}}));};
  ws.onmessage=e=>{if(g!==generation||!active)return;lastSocketMessage=Date.now();let m;try{m=JSON.parse(e.data)}catch{return}if(m.channel==='ticker'&&Array.isArray(m.data)){for(const r of m.data){let s=r.symbol?.split('/')[0];if(!symbols.includes(s)||!(r.last>0))continue;quotes[s]={last:+r.last,bid:+r.bid,ask:+r.ask,change:Number.isFinite(r.change_pct)?r.change_pct:null,volume24:+r.volume,high24:+r.high,low24:+r.low,exchangeTime:Date.parse(r.timestamp),receivedAt:Date.now()}}notify('quotes')}
   if(m.channel==='ohlc'&&Array.isArray(m.data)){const rows=m.data.filter(r=>r.symbol===watched.s+'/USD'&&r.interval===intervals[watched.tf]).map(r=>({t:Date.parse(r.interval_begin),o:+r.open,h:+r.high,l:+r.low,c:+r.close,w:+r.vwap,v:+r.volume,trades:+r.trades})).filter(valid);if(rows.length){const k=key(watched.s,watched.tf),old=cache.get(k),keep=old?.rows||[]; // reject stale historical changes except same active bar
      const usable=rows.filter(b=>!keep.length||b.t>=keep.at(-1).t||m.type==='snapshot');if(usable.length){cache.set(k,{rows:merge(keep,usable),at:Date.now(),restAt:old?.restAt||0});lastCandleUpdate=Date.now();streamState='streaming';retries=0;notify('candles')}}
   }
   if(m.method==='subscribe'&&m.success===false&&m.result?.channel==='ohlc'){streamState='polling';notify('status')}
  };
  ws.onerror=()=>{if(g===generation){streamState='polling';notify('status');ws.close()}};
  ws.onclose=()=>retry(g);
 }
 function retry(g){if(g!==generation||!active)return;streamState='polling';notify('status');clearTimeout(reconnect);reconnect=setTimeout(connect,Math.min(60000,2000*2**Math.min(retries++,5)))}
 function watch(s,tf){active=true;watched={s,tf};lastCandleUpdate=0;connect();refreshQuotes()}
 function addSymbol(s){if(typeof s==='string'&&!symbols.includes(s))symbols.push(s)}
 setInterval(()=>{if(!active||typeof document!=='undefined'&&document.hidden)return;if(socket?.readyState===1&&Date.now()-lastSocketMessage>25000){socket.close()}refreshQuotes();notify('status')},20000);
 async function clearArchive(){try{const db=await archiveDB;if(db)await new Promise(resolve=>{const tx=db.transaction('candles','readwrite');tx.objectStore('candles').clear();tx.oncomplete=tx.onerror=tx.onabort=()=>resolve()})}catch{}}
 function prepend(s,tf,rows){let k=key(s,tf),old=cache.get(k);let out={...old,rows:normalize([...rows,...(old?.rows||[])])};cache.set(k,out);return out}
 return {prepend,clearArchive,intervals,symbols,addSymbol,cache,quotes,error:(s,tf)=>errors.get(key(s,tf)),history,watch,stop,refreshQuotes,subscribe:f=>listeners.add(f),get:(s,tf)=>cache.get(key(s,tf)),streaming:()=>streamState==='streaming'&&Date.now()-lastCandleUpdate<45000,status:()=>streamState,valid,normalize,merge};
})();
