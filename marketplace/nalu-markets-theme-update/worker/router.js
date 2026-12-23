const allowed = new Set(['XRP','BTC','ETH','SOL','FLR','ADA','AVAX','LINK','DOGE','XLM','LTC','BCH','DOT','ATOM','UNI','AAVE','ALGO','HBAR','NEAR','SUI','APT','ARB','OP','FIL','ETC','TRX','XTZ','INJ','RENDER','PEPE','SHIB','USDC']);
const pair = s => ({BTC:'XBT',DOGE:'XDG'}[s]||s)+'USD';
const aliases = {LTC:['LTCUSD','XLTCZUSD'],BCH:['BCHUSD','XBCHZUSD'],DOT:['DOTUSD','XDOTZUSD'],ATOM:['ATOMUSD','XATOMZUSD'],UNI:['UNIUSD','XUNIZUSD'],AAVE:['AAVEUSD','XAAVEZUSD'],ALGO:['ALGOUSD','XALGOZUSD'],HBAR:['HBARUSD','XHBARZUSD'],NEAR:['NEARUSD','XNEARZUSD'],SUI:['SUIUSD','XSUIZUSD'],APT:['APTUSD','XAPTZUSD'],ARB:['ARBUSD','XARBZUSD'],OP:['OPUSD','XOPZUSD'],FIL:['FILUSD','XFILZUSD'],ETC:['ETCUSD','XETCZUSD'],TRX:['TRXUSD','XTRXZUSD'],XTZ:['XTZUSD','XXTZZUSD'],INJ:['INJUSD','XINJZUSD'],RENDER:['RENDERUSD','XRENDERZUSD'],PEPE:['PEPEUSD','XPEPEZUSD'],SHIB:['SHIBUSD','XSHIBZUSD'],USDC:['USDCUSD','XUSDCZUSD'],BTC:['XXBTZUSD','XBTUSD','BTCUSD'],ETH:['XETHZUSD','ETHUSD'],XRP:['XXRPZUSD','XRPUSD'],SOL:['SOLUSD'],FLR:['FLRUSD'],ADA:['ADAUSD'],AVAX:['AVAXUSD'],LINK:['LINKUSD'],DOGE:['XXDGZUSD','XDGUSD','DOGEUSD'],XLM:['XXLMZUSD','XLMUSD']};
const intervals = new Set([1,5,15,30,60,240,1440,10080,21600]);
const json = (obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
const memo = new Map();
async function upstream(path, ttl=4000) {
 const cached=memo.get(path);if(cached&&Date.now()-cached.at<ttl)return cached.data;
 const response=await fetch('https://api.kraken.com/0/public/'+path,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(9000)});
 if(!response.ok)throw Error('Exchange HTTP '+response.status);
 const body=await response.json();if(body.error?.length)throw Error(body.error.join('; '));if(!body.result)throw Error('Invalid exchange response');
 const data={result:body.result,receivedAt:Date.now()};if(memo.size>200)memo.clear();memo.set(path,{at:Date.now(),data});return data;
}
async function route(request,env){
 const u=new URL(request.url),path=u.pathname;
 const ar=await archiveRoute(request,env,u);if(ar)return ar;
 if(path==='/api/depth'){
 const symbol=u.searchParams.get('symbol');if(!allowed.has(symbol))return json({error:'Unsupported asset'},400);
 try{const {result,receivedAt}=await upstream('Depth?pair='+pair(symbol)+'&count=100',3000);const book=Object.values(result).find(v=>Array.isArray(v?.bids)&&Array.isArray(v?.asks));if(!book)throw Error('No order book');
 const parse=rows=>rows.map(r=>({price:+r[0],quantity:+r[1]})).filter(r=>Number.isFinite(r.price)&&Number.isFinite(r.quantity)&&r.price>0&&r.quantity>0);
 const bids=parse(book.bids).sort((a,b)=>b.price-a.price),asks=parse(book.asks).sort((a,b)=>a.price-b.price);if(!bids.length||!asks.length||bids[0].price>=asks[0].price)throw Error('Invalid or crossed book');return json({symbol,source:'Kraken spot · 100 levels per side',receivedAt,bids,asks});
 }catch(e){return json({error:'Order book unavailable: '+e.message},502)}
 }
 if(path==='/api/ohlc'){
  const symbol=u.searchParams.get('symbol'),interval=Number(u.searchParams.get('interval'));
  if(!allowed.has(symbol)||!intervals.has(interval))return json({error:'Unsupported symbol or interval'},400);
  try{let {receivedAt,rows}=await krakenBars(symbol,interval);let archiveError=null,archived=[];if(env?.DB){try{await storeBars(env.DB,'kraken',symbol,interval,rows.filter(b=>b.t+interval*60000<=Date.now()));archived=await stored(env.DB,'kraken',symbol,interval,Date.now()+DAY,interval===1440?20000:4000)}catch(e){archiveError=e.message}}return json({source:'Kraken spot',symbol,interval,receivedAt,candles:normalized([...archived,...rows]),archiveError});
  }catch(e){return json({error:'Kraken OHLC unavailable: '+e.message},502)}
 }
 if(path==='/api/tickers'){
  try{const result={},receivedAt=Date.now(),list=[...allowed];await Promise.all(Array.from({length:Math.ceil(list.length/5)},async(_,i)=>{const group=list.slice(i*5,i*5+5);try{Object.assign(result,(await upstream('Ticker?pair='+group.map(pair).join(','),7000)).result)}catch{await Promise.all(group.map(async s=>{try{Object.assign(result,(await upstream('Ticker?pair='+pair(s),7000)).result)}catch{}}))}}));if(!Object.keys(result).length)throw Error('No tickers returned');const quotes={};for(const s of allowed){const k=aliases[s].find(k=>Object.hasOwn(result,k));if(!k)continue;const r=result[k],last=+r.c[0];if(last>0)quotes[s]={last,bid:+r.b[0],ask:+r.a[0],change:null,volume24:+r.v[1],high24:+r.h[1],low24:+r.l[1],receivedAt};}return json({source:'Kraken spot',quotes,receivedAt});}catch(e){return json({error:'Kraken ticker unavailable: '+e.message},502)}
 }
 if(path==='/api/health')return json({service:'Nalu Markets',provider:'Kraken spot',status:'reachable'});
 const asset=ASSETS[path==='/'?'/index.html':path];if(asset)return new Response(asset.base64?Uint8Array.from(atob(asset.base64),c=>c.charCodeAt(0)):asset.body,{headers:{'Content-Type':asset.type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}});
 return new Response('Not found',{status:404});
}
export default {fetch:route};
