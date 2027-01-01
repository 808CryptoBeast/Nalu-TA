const allowed = new Set(['XRP','BTC','ETH','SOL','FLR','ADA','AVAX','LINK','DOGE','XLM','LTC','BCH','DOT','ATOM','UNI','AAVE','ALGO','HBAR','NEAR','SUI','APT','ARB','OP','FIL','ETC','TRX','XTZ','INJ','RENDER','PEPE','SHIB','USDC']);
const symbolPattern=/^[A-Z0-9][A-Z0-9._-]{0,19}$/;
const canonicalSymbol=s=>({'XBT':'BTC','XDG':'DOGE'}[String(s||'').toUpperCase()]||String(s||'').toUpperCase());
let marketDirectory=null,marketDirectoryAt=0,marketDirectoryPending=null,marketIcons=new Map(),marketNames=new Map(),marketRanks=new Map(),marketIconsAt=0,marketIconsPending=null;
const aliases = {LTC:['LTCUSD','XLTCZUSD'],BCH:['BCHUSD','XBCHZUSD'],DOT:['DOTUSD','XDOTZUSD'],ATOM:['ATOMUSD','XATOMZUSD'],UNI:['UNIUSD','XUNIZUSD'],AAVE:['AAVEUSD','XAAVEZUSD'],ALGO:['ALGOUSD','XALGOZUSD'],HBAR:['HBARUSD','XHBARZUSD'],NEAR:['NEARUSD','XNEARZUSD'],SUI:['SUIUSD','XSUIZUSD'],APT:['APTUSD','XAPTZUSD'],ARB:['ARBUSD','XARBZUSD'],OP:['OPUSD','XOPZUSD'],FIL:['FILUSD','XFILZUSD'],ETC:['ETCUSD','XETCZUSD'],TRX:['TRXUSD','XTRXZUSD'],XTZ:['XTZUSD','XXTZZUSD'],INJ:['INJUSD','XINJZUSD'],RENDER:['RENDERUSD','XRENDERZUSD'],PEPE:['PEPEUSD','XPEPEZUSD'],SHIB:['SHIBUSD','XSHIBZUSD'],USDC:['USDCUSD','XUSDCZUSD'],BTC:['XXBTZUSD','XBTUSD','BTCUSD'],ETH:['XETHZUSD','ETHUSD'],XRP:['XXRPZUSD','XRPUSD'],SOL:['SOLUSD'],FLR:['FLRUSD'],ADA:['ADAUSD'],AVAX:['AVAXUSD'],LINK:['LINKUSD'],DOGE:['XXDGZUSD','XDGUSD','DOGEUSD'],XLM:['XXLMZUSD','XLMUSD']};
const intervals = new Set([1,5,15,30,60,240,1440,10080,21600]);
const macroCatalog=[
 {id:'DGS10',name:'US 10-Year Treasury Yield',category:'rates',source:'FRED',series:'DGS10',unit:'percent',frequency:'business-day',configured:false},
 {id:'DFF',name:'Effective Federal Funds Rate',category:'rates',source:'FRED',series:'DFF',unit:'percent',frequency:'daily',configured:false},
 {id:'DTWEXBGS',name:'Trade-Weighted US Dollar Index',category:'currency',source:'FRED',series:'DTWEXBGS',unit:'index',frequency:'business-day',configured:false},
 {id:'GOLD',name:'Gold',category:'commodity',source:'FRED-compatible market adapter',series:'GOLDAMGBD228NLBM',unit:'USD per troy ounce',frequency:'business-day',configured:false},
 {id:'SP500',name:'S&P 500',category:'equity',source:'FRED',series:'SP500',unit:'index',frequency:'business-day',configured:false},
 {id:'NASDAQCOM',name:'NASDAQ Composite',category:'equity',source:'FRED',series:'NASDAQCOM',unit:'index',frequency:'business-day',configured:false}
];
const xrplCatalog=[
 {id:'dex',name:'XRPL DEX activity',contract:'ledger.activity',fields:['base_asset','quote_asset','executed_volume','trade_count','window_start','window_end'],privacy:'No account identities required'},
 {id:'amm',name:'AMM pool conditions',contract:'ledger.amm',fields:['asset_pair','liquidity','trading_fee','auction_slot','pool_share','timestamp'],privacy:'Public ledger data only'},
 {id:'flows',name:'Verified exchange flows',contract:'ledger.exchange_flows',fields:['exchange_id','asset','inflow','outflow','confidence','timestamp'],privacy:'Exchange classification must be verified'},
 {id:'large',name:'Large-account activity',contract:'ledger.large_accounts',fields:['threshold','asset','transaction_count','volume','timestamp'],privacy:'Pseudonymous ledger addresses; no wallet ownership inference'},
 {id:'issuer',name:'Issuer and supply context',contract:'ledger.issuer',fields:['issuer','currency','supply','holders_estimate','trustline_count','timestamp'],privacy:'Public issuance data only'},
 {id:'network',name:'Network transaction activity',contract:'ledger.network',fields:['transaction_count','active_accounts','amendment_state','ledger_index','timestamp'],privacy:'Aggregated network data only'}
];
const json = (obj,status=200)=>new Response(JSON.stringify(obj),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'}});
const memo = new Map();
async function upstream(path, ttl=4000, force=false) {
 const cached=memo.get(path);if(!force&&cached&&Date.now()-cached.at<ttl)return cached.data;
 const response=await exchangeFetch('https://api.kraken.com/0/public/'+path,{headers:{Accept:'application/json'}},9000);
 const body=await response.json();if(body.error?.length)throw Error(body.error.join('; '));if(!body.result)throw Error('Invalid exchange response');
 const data={result:body.result,receivedAt:Date.now()};if(memo.size>200)memo.clear();memo.set(path,{at:Date.now(),data});return data;
}
async function discoverMarkets(){
 if(marketDirectory&&(!marketDirectory.errors.length?Date.now()-marketDirectoryAt<30*60000:marketDirectory.assets.length>0&&Date.now()-marketDirectoryAt<60000))return marketDirectory;
 if(marketDirectory&&!marketDirectoryPending){discoverMarketIcons().catch(()=>{});marketDirectoryPending=loadMarketDirectory();marketDirectoryPending.catch(()=>{}).finally(()=>{marketDirectoryPending=null});return marketDirectory}
 if(marketDirectoryPending)return marketDirectoryPending;
 marketDirectoryPending=loadMarketDirectory();
 try{return await marketDirectoryPending}finally{marketDirectoryPending=null}
}
async function loadMarketDirectory(){
 let assets=new Map(),errors=[],add=(symbol,name,venue,pair,value={})=>{symbol=canonicalSymbol(symbol);if(!symbolPattern.test(symbol)||symbol==='USD')return;let a=assets.get(symbol)||{symbol,name:canonicalSymbol(name||symbol),venues:[],pairs:{}};if(name)a.name=name;a.venues=[...new Set([...a.venues,venue])];a.pairs[venue]={pair,...value};assets.set(symbol,a)};
  let results=await Promise.allSettled([
   upstream('AssetPairs',1800000,true),
   exchangeFetch('https://api.exchange.coinbase.com/products',{headers:{Accept:'application/json','User-Agent':'NaluMarkets/1.0'}},6000).then(r=>r.json()),
   exchangeFetch('https://www.bitstamp.net/api/v2/markets/',{headers:{Accept:'application/json','User-Agent':'NaluMarkets/1.0'}},6000).then(r=>r.json())
  ]);
  if(results[0].status==='fulfilled'&&results[0].value?.result){for(const [key,v] of Object.entries(results[0].value.result)){if(v?.wsname?.endsWith('/USD')&&['online','post_only'].includes(v.status))add(v.wsname.slice(0,-4),v.wsname.slice(0,-4),'kraken',key,{wsname:v.wsname,altname:v.altname})}}
  else errors.push('Kraken: '+(results[0].reason?.message||'invalid asset-pair list'));
  if(results[1].status==='fulfilled'&&Array.isArray(results[1].value)){for(const p of results[1].value)if(p.quote_currency==='USD'&&!p.trading_disabled&&p.status==='online')add(p.base_currency,p.base_currency,'coinbase',p.id)}
  else errors.push('Coinbase: '+(results[1].reason?.message||'invalid product list'));
  if(results[2].status==='fulfilled'&&Array.isArray(results[2].value)){for(const p of results[2].value)if(p.name?.endsWith('/USD')&&p.trading==='Enabled')add(p.name.slice(0,-4),p.name.slice(0,-4),'bitstamp',p.name.replace('/','').toLowerCase())}
  else errors.push('Bitstamp: '+(results[2].reason?.message||'invalid market list'));
  marketDirectory={assets:[...assets.values()].sort((a,b)=>a.symbol.localeCompare(b.symbol)),errors,at:Date.now()};marketDirectoryAt=Date.now();return marketDirectory;
}
async function discoverMarketIcons(){
 if(marketIcons.size&&Date.now()-marketIconsAt<6*60*60000)return marketIcons;
 if(marketIconsPending)return marketIconsPending;
 marketIconsPending=(async()=>{let nextIcons=new Map(),nextNames=new Map(),nextRanks=new Map();try{for(let page=1;page<=4;page++){let response=await exchangeFetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=250&page='+page+'&sparkline=false',{headers:{Accept:'application/json','User-Agent':'NaluMarkets/1.0'}},10000),rows=await response.json();if(!Array.isArray(rows))break;for(let row of rows){let symbol=canonicalSymbol(row.symbol),image=String(row.image||''),name=String(row.name||'').trim(),rank=Number(row.market_cap_rank)||2500;if(!nextIcons.has(symbol)&&image.startsWith('https://'))nextIcons.set(symbol,image);if(name&&!nextNames.has(symbol))nextNames.set(symbol,name);if(!nextRanks.has(symbol)||rank<nextRanks.get(symbol))nextRanks.set(symbol,rank)}if(rows.length<250)break}if(nextIcons.size){marketIcons=nextIcons;marketNames=nextNames;marketRanks=nextRanks;marketIconsAt=Date.now()}}catch{}return marketIcons})();
 try{return await marketIconsPending}finally{marketIconsPending=null}
}
async function marketAsset(symbol,venue){
 symbol=canonicalSymbol(symbol);if(!symbolPattern.test(symbol))return null;
 const directory=await discoverMarkets(),asset=directory.assets.find(a=>a.symbol===symbol);
 if(asset&&(!venue||asset.pairs[venue]))return asset;
 if(allowed.has(symbol)){
  if(venue&&venue!=='kraken')return null;
  return {symbol,name:symbol,venues:['kraken'],pairs:{kraken:{pair:({BTC:'XBT',DOGE:'XDG'}[symbol]||symbol)+'USD'}}};
 }
 return null;
}
const marketPair=async(symbol,venue='kraken')=>(await marketAsset(symbol,venue))?.pairs[venue]?.pair;
async function route(request,env){
 const u=new URL(request.url),path=u.pathname;
 const ar=await archiveRoute(request,env,u);if(ar)return ar;
 if(path==='/api/macro/catalog'){
  const configured=Boolean(env?.MACRO_DATA_URL&&env?.MACRO_DATA_TOKEN),catalog=macroCatalog.map(x=>({...x,configured:configured&&Boolean(x.series),status:configured?'configured':'not-configured'}));
  return json({configured,provider:'adapter',catalog,limitations:'No macro observations are returned until a verified provider adapter and server-side credentials are configured. Trading-session calendars and source revisions remain provider-specific.'});
 }
 if(path==='/api/macro/series'){
  const id=String(u.searchParams.get('id')||'').toUpperCase(),item=macroCatalog.find(x=>x.id===id);
  if(!item)return json({error:'Unknown macro series'},400);
  if(!env?.MACRO_DATA_URL||!env?.MACRO_DATA_TOKEN)return json({error:'Macro series adapter is not configured. No observations were substituted.',series:item,candles:[],status:'not-configured'},503);
  return json({error:'Configured macro adapter transport is not implemented. Refusing to fabricate observations.',series:item,candles:[],status:'not-implemented'},503);
 }
 if(path==='/api/xrpl/contracts'){
  const configured=Boolean(env?.NALULF_BASE_URL&&env?.NALULF_TOKEN);
  return json({configured,contracts:xrplCatalog.map(x=>({...x,status:configured?'configured':'not-configured'})),principles:'Observed ledger activity and inferred relationships remain separate. No private wallet ownership, credentials, or holder identities are collected.',limitations:'NaluLF is not configured or available to this deployment. No on-chain observations are substituted.'});
 }
 if(path==='/api/xrpl/activity'){
  const id=String(u.searchParams.get('id')||''),contract=xrplCatalog.find(x=>x.id===id);
  if(!contract)return json({error:'Unknown XRPL contract'},400);
  if(!env?.NALULF_BASE_URL||!env?.NALULF_TOKEN)return json({error:'NaluLF adapter is not configured. No ledger activity was substituted.',contract,observations:[],status:'not-configured'},503);
  return json({error:'Configured NaluLF transport is not implemented. Refusing to fabricate ledger observations.',contract,observations:[],status:'not-implemented'},503);
 }
 if(path==='/api/markets'){
  const query=(u.searchParams.get('q')||'').trim().toUpperCase(),compactQuery=query.replace(/[^A-Z0-9]/g,''),limit=Math.min(500,Math.max(1,Number(u.searchParams.get('limit'))||50)),offset=Math.max(0,Number(u.searchParams.get('offset'))||0),venue=(u.searchParams.get('venue')||'').toLowerCase();
  try{const iconsPending=discoverMarketIcons(),directory=await discoverMarkets(),icons=await Promise.race([iconsPending,new Promise(resolve=>setTimeout(()=>resolve(marketIcons),1000))]),terms=a=>[a.symbol,a.name,...Object.values(a.pairs).flatMap(p=>[p.pair,p.altname,p.wsname]),marketNames.get(a.symbol)].filter(Boolean).map(x=>String(x).toUpperCase()),score=a=>!query?(marketRanks.get(a.symbol)||5000):a.symbol===query?-200:a.symbol.startsWith(query)?-150:a.symbol.includes(query)?-100:terms(a).some(x=>x.startsWith(query))?-75:terms(a).some(x=>x.includes(query))?-40:0,filtered=directory.assets.filter(a=>(!venue||a.venues.includes(venue))&&(!query||terms(a).some(x=>x.includes(query)||compactQuery&&x.replace(/[^A-Z0-9]/g,'').includes(compactQuery)))).sort((a,b)=>score(a)-score(b)||b.venues.length-a.venues.length||(marketRanks.get(a.symbol)||5000)-(marketRanks.get(b.symbol)||5000)||a.symbol.localeCompare(b.symbol));iconsPending.catch(()=>{});let assets=filtered.slice(offset,offset+limit).map(a=>({...a,name:marketNames.get(a.symbol)||a.name,icon:icons.get(a.symbol)||'',chartable:{kraken:a.venues.includes('kraken'),coinbase:a.venues.includes('coinbase'),bitstamp:a.venues.includes('bitstamp')}}));return json({assets,errors:directory.errors,total:filtered.length,returned:assets.length,offset,nextOffset:offset+assets.length<filtered.length?offset+assets.length:null,at:directory.at})}
  catch(e){return json({error:'Market discovery unavailable: '+e.message},502)}
 }
 if(path==='/api/depth'){
 const symbol=(u.searchParams.get('symbol')||'').toUpperCase();if(!symbolPattern.test(symbol))return json({error:'Invalid asset symbol'},400);
 try{const p=await marketPair(symbol);if(!p)return json({error:'Asset unavailable on Kraken'},400);const {result,receivedAt}=await upstream('Depth?pair='+encodeURIComponent(p)+'&count=100',3000);const book=Object.values(result).find(v=>Array.isArray(v?.bids)&&Array.isArray(v?.asks));if(!book)throw Error('No order book');
 const parse=rows=>rows.map(r=>({price:+r[0],quantity:+r[1]})).filter(r=>Number.isFinite(r.price)&&Number.isFinite(r.quantity)&&r.price>0&&r.quantity>0);
 const bids=parse(book.bids).sort((a,b)=>b.price-a.price),asks=parse(book.asks).sort((a,b)=>a.price-b.price);if(!bids.length||!asks.length||bids[0].price>=asks[0].price)throw Error('Invalid or crossed book');return json({symbol,source:'Kraken spot · 100 levels per side',receivedAt,bids,asks});
 }catch(e){return json({error:'Order book unavailable: '+e.message},502)}
 }
 if(path==='/api/ohlc'){
  const symbol=(u.searchParams.get('symbol')||'').toUpperCase(),interval=Number(u.searchParams.get('interval'));
  if(!symbolPattern.test(symbol)||!intervals.has(interval))return json({error:'Unsupported symbol or interval'},400);
  if(!await marketAsset(symbol,'kraken'))return json({error:'Asset unavailable on Kraken USD'},400);
  try{let {receivedAt,rows}=await coordinated('kraken:'+symbol+':'+interval,()=>krakenBars(symbol,interval));let archiveError=null,archived=[],sync=null;if(env?.DB){try{sync=await storeBarsIdempotent(env.DB,'kraken',symbol,interval,rows.filter(b=>b.t+interval*60000<=Date.now()),{revisions:true});archived=await stored(env.DB,'kraken',symbol,interval,Date.now()+DAY,interval===1440?20000:4000);await syncCheckpoint(env.DB,'kraken',symbol,interval,{lastReceived:rows.at(-1)?.t,lastStored:rows.filter(b=>b.t+interval*60000<=Date.now()).at(-1)?.t,status:'ok'})}catch(e){archiveError=e.message;await syncCheckpoint(env.DB,'kraken',symbol,interval,{status:'error',error:String(e.message).slice(0,180)}).catch(()=>{})}}return json({source:'Kraken spot',symbol,interval,receivedAt,candles:normalized([...archived,...rows]),archiveError,sync});
  }catch(e){return json({error:'Kraken OHLC unavailable: '+e.message},502)}
 }
 if(path==='/api/tickers'){
  try{const raw=(u.searchParams.get('symbols')||'').trim();if(raw.length>2000)return json({error:'Ticker request is too long'},400);const requested=raw.split(',').filter(Boolean);if(requested.length>64)return json({error:'Ticker request exceeds 64 symbols'},400);const normalized=requested.map(canonicalSymbol);if(normalized.some(symbol=>!symbolPattern.test(symbol)))return json({error:'Ticker request contains an invalid symbol'},400);const list=[...new Set([...allowed,...normalized])],resolved=(await Promise.all(list.map(async symbol=>({symbol,asset:await marketAsset(symbol,'kraken')})))).filter(x=>x.asset),result=new Map(),receivedAt=Date.now();await Promise.all(Array.from({length:Math.ceil(resolved.length/5)},async(_,i)=>{const group=resolved.slice(i*5,i*5+5),pairs=group.map(x=>x.asset.pairs.kraken.pair);try{let values=(await upstream('Ticker?pair='+pairs.map(encodeURIComponent).join(','),7000)).result;for(const [index,item] of group.entries()){let response=values[item.asset.pairs.kraken.pair]||Object.values(values)[index];if(response)result.set(item.symbol,response)}}catch{await Promise.all(group.map(async item=>{try{let values=(await upstream('Ticker?pair='+encodeURIComponent(item.asset.pairs.kraken.pair),7000)).result,response=Object.values(values)[0];if(response)result.set(item.symbol,response)}catch{}}))}}));if(!result.size)throw Error('No tickers returned');const quotes={};for(const [symbol,r] of result){const last=+r.c[0];if(last>0)quotes[symbol]={last,bid:+r.b[0],ask:+r.a[0],change:null,volume24:+r.v[1],high24:+r.h[1],low24:+r.l[1],receivedAt};}return json({source:'Kraken spot',quotes,receivedAt});}catch(e){return json({error:'Kraken ticker unavailable: '+e.message},502)}
 }
 if(path==='/api/health')return json({service:'Nalu Markets',provider:'Kraken spot',status:'reachable'});
 const asset=ASSETS[path==='/'?'/index.html':path];if(asset)return new Response(asset.base64?Uint8Array.from(atob(asset.base64),c=>c.charCodeAt(0)):asset.body,{headers:{'Content-Type':asset.type,'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}});
 return new Response('Not found',{status:404});
}
export default {fetch:route};