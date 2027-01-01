/* Shared, owner-private archive and alerts. Site dispatch enforces owner access. */
const DAY=86400000, archiveIntervals=new Set([1,5,15,30,60,240,1440,10080,21600]);
let exchangeQueue=Promise.resolve(),exchangeNextAt=0;
const exchangeDelay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function exchangeSlot(){
 const previous=exchangeQueue;let release;exchangeQueue=new Promise(resolve=>release=resolve);await previous;
 const remaining=exchangeNextAt-Date.now();if(remaining>0)await exchangeDelay(remaining);exchangeNextAt=Date.now()+110;release();
}
async function exchangeFetch(url,options={},timeout=10000){
 for(let attempt=0;;attempt++){
  await exchangeSlot();
  let response;
  try{response=await fetch(url,{...options,signal:AbortSignal.timeout(timeout)})}
  catch(error){if(attempt>=3)throw error;await exchangeDelay(250*2**attempt);continue}
  if(response.ok)return response;
  if(attempt<3&&[408,429,500,502,503,504].includes(response.status)){
   const retryAfter=Number(response.headers.get('Retry-After'));
   await exchangeDelay(Number.isFinite(retryAfter)&&retryAfter>=0?Math.min(30000,retryAfter*1000):Math.min(8000,500*2**attempt));
   continue;
  }
  let kind=[408,429,500,502,503,504].includes(response.status)?'temporary':response.status===404?'unavailable':'rejected',error=new Error('Exchange HTTP '+response.status+' ('+kind+')');error.status=response.status;error.kind=kind;throw error;
 }
}
const validBar=b=>[b.t,b.o,b.h,b.l,b.c,b.v].every(Number.isFinite)&&Number.isSafeInteger(b.t)&&b.t>0&&b.t<=Date.now()+DAY&&b.l>0&&b.h>=Math.max(b.o,b.c)&&b.l<=Math.min(b.o,b.c)&&b.v>=0;
const normalized=rows=>[...new Map(rows.filter(validBar).map(b=>[b.t,b])).values()].sort((a,b)=>a.t-b.t);
async function storeBars(db,venue,symbol,i,rows){if(!db)return;let valid=normalized(rows);for(let at=0;at<valid.length;at+=500){let chunk=valid.slice(at,at+500).map(b=>[b.t,b.o,b.h,b.l,b.c,b.v,Number.isFinite(b.w)?b.w:null,Number.isFinite(b.trades)?b.trades:null]);await db.prepare("INSERT INTO market_candles(venue,symbol,interval,t,o,h,l,c,v,w,trades) SELECT ?,?,?,json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),json_extract(value,'$[3]'),json_extract(value,'$[4]'),json_extract(value,'$[5]'),json_extract(value,'$[6]'),json_extract(value,'$[7]') FROM json_each(?) WHERE true ON CONFLICT(venue,symbol,interval,t) DO UPDATE SET o=excluded.o,h=excluded.h,l=excluded.l,c=excluded.c,v=excluded.v,w=excluded.w,trades=excluded.trades").bind(venue,symbol,i,JSON.stringify(chunk)).run()}}
function barHash(b){return [b.t,b.o,b.h,b.l,b.c,b.v,b.w??'',b.trades??''].join('|')}
async function storeBarsIdempotent(db,venue,symbol,i,rows,{revisions=false}={}){
 if(!db)return {received:0,changed:0,unchanged:0,revised:0};
 let valid=normalized(rows),changed=0,unchanged=0,revised=0,now=Date.now();
 for(const batch of Array.from({length:Math.ceil(valid.length/200)},(_,n)=>valid.slice(n*200,n*200+200))){
  if(!batch.length)continue;
  let times=batch.map(b=>b.t),placeholders=times.map(()=>'?').join(','),existing=(await db.prepare(`SELECT t,o,h,l,c,v,w,trades FROM market_candles WHERE venue=? AND symbol=? AND interval=? AND t IN (${placeholders})`).bind(venue,symbol,i,...times).all()).results||[],byTime=new Map(existing.map(r=>[r.t,r])),writes=[];
  for(let b of batch){let old=byTime.get(b.t);if(old&&barHash(old)===barHash(b)){unchanged++;continue}writes.push(b);changed++;if(old){revised++;if(revisions)await db.prepare("INSERT INTO archive_revisions(provider,symbol,interval,t,previous_hash,current_hash,revised_at,reason) VALUES(?,?,?,?,?,?,?,?)").bind(venue,symbol,i,b.t,barHash(old),barHash(b),now,'provider-correction').run()}}
  if(writes.length)await storeBars(db,venue,symbol,i,writes)
 }
 return {received:valid.length,changed,unchanged,revised};
}
async function syncCheckpoint(db,provider,symbol,interval,{cursor,lastReceived,lastStored,status='ok',error=null,contiguousFrom=null,now=Date.now()}){
 if(!db)return;
 await db.prepare("INSERT INTO archive_sync(provider,symbol,interval,cursor,last_attempt,last_success,last_received,last_validated,last_stored,contiguous_from,retry_count,status,error,lease_until) VALUES(?,?,?,?,?,?,?,?,?,?,0,?,?,0) ON CONFLICT(provider,symbol,interval) DO UPDATE SET cursor=COALESCE(excluded.cursor,archive_sync.cursor),last_attempt=excluded.last_attempt,last_success=CASE WHEN excluded.status='ok' THEN excluded.last_attempt ELSE archive_sync.last_success END,last_received=COALESCE(excluded.last_received,archive_sync.last_received),last_validated=COALESCE(excluded.last_validated,archive_sync.last_validated),last_stored=COALESCE(excluded.last_stored,archive_sync.last_stored),contiguous_from=COALESCE(excluded.contiguous_from,archive_sync.contiguous_from),retry_count=CASE WHEN excluded.status='ok' THEN 0 ELSE archive_sync.retry_count+1 END,status=excluded.status,error=excluded.error,lease_until=0").bind(provider,symbol,interval,cursor??null,now,status==='ok'?now:null,lastReceived??null,lastReceived??null,lastStored??null,contiguousFrom,status,error).run()
}
async function claimSync(db,provider,symbol,interval,leaseMs=90000){
 if(!db)return false;let now=Date.now();
 await db.prepare("INSERT INTO archive_sync(provider,symbol,interval,last_attempt,status,lease_until) VALUES(?,?,?,?,?) ON CONFLICT(provider,symbol,interval) DO NOTHING").bind(provider,symbol,interval,0,'queued',0).run();
 let result=await db.prepare("UPDATE archive_sync SET last_attempt=?,status='syncing',lease_until=? WHERE provider=? AND symbol=? AND interval=? AND (status!='syncing' OR lease_until<?)").bind(now,now+leaseMs,provider,symbol,interval,now).run();
 return !!result.meta?.changes;
}
const historyInflight=new Map();
function coordinated(key,operation){
 if(historyInflight.has(key))return historyInflight.get(key);
 let task=Promise.resolve().then(operation).finally(()=>historyInflight.delete(key));historyInflight.set(key,task);return task;
}
async function stored(db,venue,symbol,i,before=Date.now()+DAY,limit=3000){if(!db)return [];let sql=venue==='kraken'?"SELECT t,o,h,l,c,v,w,trades,venue FROM market_candles WHERE symbol=? AND interval=? AND t<? AND venue IN ('kraken','kraken-import') ORDER BY t DESC, venue ASC LIMIT ?":"SELECT t,o,h,l,c,v,w,trades,venue FROM market_candles WHERE symbol=? AND interval=? AND t<? AND venue=? ORDER BY t DESC LIMIT ?";let query=db.prepare(sql),bound=venue==='kraken'?query.bind(symbol,i,before,limit):query.bind(symbol,i,before,venue,limit);let rows=(await bound.all()).results||[];return normalized(rows.reverse())}
async function coverage(db,symbol,i){if(!db)return [];return (await db.prepare("SELECT venue,COUNT(*) AS bars,MIN(t) AS first,MAX(t) AS last FROM market_candles WHERE symbol=? AND interval=? GROUP BY venue").bind(symbol,i).all()).results||[]}
function candleGaps(rows,expectedMs){let gaps=[];for(let i=1;i<rows.length;i++){let delta=rows[i].t-rows[i-1].t;if(delta>expectedMs)gaps.push({after:rows[i-1].t,before:rows[i].t,missing:Math.round(delta/expectedMs)-1})}return gaps}
function integrityCoverage(rows){
 const grouped=new Map();for(const r of rows){let key=r.venue+'|'+r.symbol+'|'+r.interval;if(!grouped.has(key))grouped.set(key,[]);grouped.get(key).push(r)}
 return [...grouped].map(([key,items])=>{let [venue,symbol,interval]=key.split('|');interval=Number(interval);items.sort((a,b)=>a.t-b.t);let gaps=candleGaps(items,interval*60000),staleAfter=Date.now()-interval*60000;return {venue,symbol,interval,bars:items.length,first:items[0].t,last:items.at(-1).t,missing:gaps.reduce((s,g)=>s+g.missing,0),gaps:gaps.slice(0,25),stale:items.at(-1).t<staleAfter,lastSync:items.at(-1).t}}).sort((a,b)=>(b.missing-a.missing)||b.last-a.last)
}
async function krakenBars(symbol,i){const p=await marketPair(symbol,'kraken');if(!p)throw Error('Unsupported Kraken USD pair');const {result,receivedAt}=await upstream('OHLC?pair='+encodeURIComponent(p)+'&interval='+i);const k=Object.keys(result).find(k=>k!=='last'&&Array.isArray(result[k]));if(!k)throw Error('No candles returned');return {receivedAt,rows:normalized(result[k].map(r=>({t:+r[0]*1000,o:+r[1],h:+r[2],l:+r[3],c:+r[4],w:+r[5],v:+r[6],trades:+r[7],venue:'kraken'})))}}
async function coinbaseWindow(symbol,before){let end=Math.min(Math.floor(Date.now()/DAY)*DAY+DAY,Math.floor(before/DAY)*DAY),start=end-290*DAY;let url='https://api.exchange.coinbase.com/products/'+symbol+'-USD/candles?granularity=86400&start='+encodeURIComponent(new Date(start).toISOString())+'&end='+encodeURIComponent(new Date(end).toISOString());let resp;try{resp=await exchangeFetch(url,{headers:{Accept:'application/json','User-Agent':'NaluMarkets/1.0'}},10000)}catch(e){if(e.status===404)throw Error('Coinbase window unavailable: verified product exists, but this historical interval was not returned');if(e.status===429)throw Error('Coinbase rate limit persisted after bounded retries');throw e}let j=await resp.json();if(!Array.isArray(j))throw Error('Invalid Coinbase response');return {cursor:start,rows:normalized(j.map(r=>({t:+r[0]*1000,l:+r[1],h:+r[2],o:+r[3],c:+r[4],v:+r[5],venue:'coinbase'})).filter(b=>b.t>=start&&b.t<end&&b.t+DAY<=Date.now()))}}
async function bitstampWindow(symbol,before){
 const p=(await marketAsset(symbol,'bitstamp'))?.pairs.bitstamp.pair;if(!p)throw Error('Unsupported Bitstamp USD pair');
 let end=Math.min(Math.floor(Date.now()/DAY)*DAY,Math.floor(before/DAY)*DAY),start=end-1000*DAY;
 let url='https://www.bitstamp.net/api/v2/ohlc/'+p+'/?step=86400&limit=1000&start='+Math.floor(start/1000)+'&end='+Math.floor(end/1000)+'&exclude_current_candle=true';
 let resp=await exchangeFetch(url,{headers:{Accept:'application/json','User-Agent':'NaluMarkets/1.0'}},10000),j=await resp.json(),rows=j?.data?.ohlc;
 if(!Array.isArray(rows))throw Error('Invalid Bitstamp response');
 return {cursor:start,rows:normalized(rows.map(r=>({t:+r.timestamp*1000,o:+r.open,h:+r.high,l:+r.low,c:+r.close,v:+r.volume,venue:'bitstamp'})).filter(b=>b.t>=start&&b.t<end&&b.t+DAY<=Date.now()))};
}
const alertConditions=new Set(['above','below','rsiAbove','rsiBelow']);
function rsi14(rows){let closes=rows.map(b=>b.c);if(closes.length<15)return null;let up=0,down=0;for(let i=1;i<closes.length;i++){let d=closes[i]-closes[i-1],u=Math.max(0,d),l=Math.max(0,-d);if(i<=14){up+=u;down+=l;if(i===14){up/=14;down/=14}}else{up=(up*13+u)/14;down=(down*13+l)/14}}return down===0?up===0?50:100:100-100/(1+up/down)}
const crossed=(p,v,t,cond)=>Number.isFinite(p)&&Number.isFinite(v)&&(cond.toLowerCase().endsWith('above')?p<t&&v>=t:p>t&&v<=t);
async function metric(a){if(a.condition.startsWith('rsi')){const r=await krakenBars(a.asset,240),rows=r.rows.filter(b=>b.t+14400000<=Date.now()),samples=rows.map((b,i)=>({t:b.t,value:rsi14(rows.slice(0,i+1))})).filter(x=>Number.isFinite(x.value));return {value:samples.at(-1)?.value,receivedAt:r.receivedAt,source:'Kraken spot · closed 4H candles',candleAt:samples.at(-1)?.t||null,interval:240,samples}}const r=await krakenBars(a.asset,1),rows=r.rows.filter(b=>b.t+60000<=Date.now()),samples=rows.map(b=>({t:b.t,value:b.c}));return {value:samples.at(-1)?.value,receivedAt:r.receivedAt,source:'Kraken spot · completed 1m candles',candleAt:samples.at(-1)?.t||null,interval:1,samples}}
function crossingSample(previous,samples,threshold,condition,since,interval){let prior=previous,latest=prior,hit=null;for(let sample of samples.filter(x=>x.t+interval*60000>since)){if(Number.isFinite(sample.value)){if(crossed(prior,sample.value,threshold,condition)){hit=sample;break}prior=sample.value;latest=sample.value}}return {hit,latest:hit?.value??latest}}
async function recordAlertEvent(db,{alertId,eventType,at,previous,observed,threshold,source,candleAt,interval,detail}){let id=alertId+':'+eventType+':'+(candleAt||at);await db.prepare("INSERT INTO market_alert_events(id,alert_id,event_type,at,previous,observed,threshold,source,candle_at,interval,detail) VALUES(?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING").bind(id,alertId,eventType,at,previous,observed,threshold,source,candleAt,interval,detail||null).run()}
async function monitor(db,collect=true){const now=Date.now(),alerts=(await db.prepare("SELECT * FROM market_alerts WHERE fired IS NULL ORDER BY COALESCE(checked,0),created LIMIT 20").all()).results||[],fired=[],errors=[],metrics=new Map();for(let a of alerts){try{let k=a.asset+':'+(a.condition.startsWith('rsi')?'rsi':'price');if(!metrics.has(k))metrics.set(k,metric(a));let result=await metrics.get(k),finding=crossingSample(a.previous,result.samples,a.threshold,a.condition,a.checked||a.created,result.interval),v=finding.latest;if(!Number.isFinite(v)||v<0)throw Error('No verified closed-candle value');let hit=!!finding.hit,observed=hit?finding.hit.value:v,barTime=hit?finding.hit.t:result.candleAt;let r=await db.prepare("UPDATE market_alerts SET previous=?,checked=?,fired=?,fired_value=? WHERE id=? AND fired IS NULL AND (checked IS NULL OR checked<=?)").bind(v,now,hit?now:null,hit?observed:null,a.id,now).run();if(hit&&r.meta?.changes){await recordAlertEvent(db,{alertId:a.id,eventType:'triggered',at:now,previous:a.previous,observed,threshold:a.threshold,source:result.source,candleAt:barTime,interval:result.interval});fired.push({id:a.id,asset:a.asset,condition:a.condition,threshold:a.threshold,value:observed,barTime,source:result.source,at:now})}}catch(e){errors.push(a.asset+': '+e.message);await recordAlertEvent(db,{alertId:a.id,eventType:'check-error',at:now,previous:a.previous,observed:null,threshold:a.threshold,source:'Kraken spot · alert sample',candleAt:null,interval:null,detail:String(e.message).slice(0,180)})}}
 // Rotate one market each run; collect three native granularities and weekly.
 let collected=[];if(collect){let st=await db.prepare("SELECT value FROM monitor_state WHERE key='cursor'").first(),list=[...allowed],idx=Number(st?.value||0)%list.length,sym=list[idx];let fast=await db.prepare("SELECT value FROM monitor_state WHERE key='minute_cursor'").first(),fidx=Number(fast?.value||0)%list.length;let jobs=[[sym,5],[sym,15],[sym,30],[sym,60],[sym,240],[sym,1440],[sym,10080],...Array.from({length:3},(_,n)=>[list[(fidx+n)%list.length],1])];for(let [asset,i] of jobs){try{let r=await krakenBars(asset,i);await storeBars(db,'kraken',asset,i,r.rows.filter(b=>b.t+i*60000<=now));collected.push({symbol:asset,interval:i,bars:r.rows.length})}catch(e){errors.push(asset+'/'+i+': '+e.message)}}await db.prepare("INSERT INTO monitor_state(key,value) VALUES('minute_cursor',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(String(fidx+3)).run();await db.prepare("INSERT INTO monitor_state(key,value) VALUES('cursor',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(String(idx+1)).run()}
 let historical=[];if(collect){try{historical=[...await collectHistorical(db,2),...await syncDueDatasets(db,8)]}catch(e){errors.push('archive/backfill: '+e.message)}}
 let status={at:now,historical,checked:alerts.length-errors.filter(x=>!x.includes('/')).length,triggered:fired.length,collected,errors};if(collect)await db.prepare("INSERT INTO monitor_state(key,value) VALUES('last_run',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(JSON.stringify(status)).run();return {...status,fired}}
function mutationAllowed(request){let origin=request.headers.get('Origin');return !origin||origin===new URL(request.url).origin}
async function archiveRoute(request,env,u){let path=u.pathname,db=env?.DB;
 if(!['/api/archive','/api/archive/import','/api/archive/coinbase','/api/archive/bitstamp','/api/archive/overview','/api/archive/backfill','/api/archive/integrity','/api/command/overview','/api/alerts','/api/monitor','/api/monitor/status'].includes(path))return null;
 if(!db)return json({error:'Cloud archive database unavailable'},503);
 if(request.method!=='GET'&&!mutationAllowed(request))return json({error:'Cross-origin write rejected'},403);
 try{
 if(path==='/api/archive/overview'&&request.method==='GET')return json(await archiveOverview(db));
 if(path==='/api/archive/integrity'&&request.method==='GET')return json(await integrityOverview(db));
 if(path==='/api/command/overview'&&request.method==='GET')return json(await commandOverview(db));
 if(path==='/api/archive/backfill'&&request.method==='POST')return json({jobs:await collectHistorical(db,2),...await archiveOverview(db)});
 if(path==='/api/archive'&&request.method==='GET'){let symbol=String(u.searchParams.get('symbol')||'').toUpperCase(),i=Number(u.searchParams.get('interval')),b=Number(u.searchParams.get('before')||Date.now()+DAY),requested=u.searchParams.get('venue'),venue=requested==='coinbase'||requested==='bitstamp'?requested:'kraken',limit=Math.min(20000,Math.max(1,Number(u.searchParams.get('limit'))||3000));if(!symbolPattern.test(symbol)||!archiveIntervals.has(i)||!Number.isFinite(b))return json({error:'Invalid archive query'},400);let rows=await stored(db,venue,symbol,i,b,limit);return json({venue,symbol,interval:i,candles:rows,coverage:await coverage(db,symbol,i)})}
 if(path==='/api/archive/import'&&request.method==='POST'){let {symbol,interval,rows}=await request.json();symbol=String(symbol||'').toUpperCase();if(!symbolPattern.test(symbol)||!archiveIntervals.has(interval)||!Array.isArray(rows)||rows.length<1||rows.length>2000||rows.some(b=>!validBar(b)||b.t%(interval*60000)!==0||b.t+interval*60000>Date.now()))return json({error:'Invalid or unclosed archive rows'},400);await storeBars(db,'kraken-import',symbol,interval,rows);return json({accepted:rows.length,coverage:await coverage(db,symbol,interval)})}
 if(path==='/api/archive/coinbase'&&request.method==='POST'){let {symbol,before}=await request.json();symbol=String(symbol||'').toUpperCase();if(!symbolPattern.test(symbol)||!Number.isFinite(before)||before<Date.UTC(2012,0,1))return json({error:'Invalid historical window'},400);if(!await marketAsset(symbol,'coinbase'))return json({error:'Unsupported Coinbase USD pair'},400);let r=await coinbaseWindow(symbol,before);await storeBars(db,'coinbase',symbol,1440,r.rows.filter(b=>b.t+DAY<=Date.now()));return json({source:'Coinbase spot',symbol,cursor:r.cursor,receivedAt:Date.now(),candles:r.rows,coverage:await coverage(db,symbol,1440)})}
 if(path==='/api/archive/bitstamp'&&request.method==='POST'){let {symbol,before}=await request.json();symbol=String(symbol||'').toUpperCase();if(!symbolPattern.test(symbol)||!Number.isFinite(before)||before<Date.UTC(2011,0,1))return json({error:'Invalid historical window'},400);if(!await marketAsset(symbol,'bitstamp'))return json({error:'Unsupported Bitstamp USD pair'},400);let r=await bitstampWindow(symbol,before);await storeBars(db,'bitstamp',symbol,1440,r.rows);return json({source:'Bitstamp spot',symbol,cursor:r.cursor,receivedAt:Date.now(),candles:r.rows,coverage:await coverage(db,symbol,1440)})}
 if(path==='/api/alerts'){if(request.method==='GET'){let alerts=(await db.prepare("SELECT * FROM market_alerts ORDER BY created DESC LIMIT 100").all()).results,events=(await db.prepare("SELECT * FROM market_alert_events ORDER BY at DESC LIMIT 200").all()).results||[];return json({alerts,events})}if(request.method==='POST'){let a=await request.json();if(!await marketAsset(String(a.asset||'').toUpperCase(),'kraken')||!alertConditions.has(a.condition)||!Number.isFinite(a.threshold)||a.threshold<=0||a.condition.startsWith('rsi')&&a.threshold>=100)return json({error:'Invalid alert'},400);a.asset=a.asset.toUpperCase();let n=await db.prepare("SELECT COUNT(*) AS n FROM market_alerts WHERE fired IS NULL").first();if(n.n>=20)return json({error:'Maximum 20 armed alerts'},400);let id=typeof a.id==='string'&&/^[a-zA-Z0-9-]{1,80}$/.test(a.id)?a.id:crypto.randomUUID(),created=Date.now(),previous=null,initialWarning=null,initialSource=null;try{let m=await metric(a);if(Number.isFinite(m.value)){previous=m.value;initialSource=m.source}}catch(e){initialWarning=String(e.message)}await db.prepare("INSERT INTO market_alerts(id,asset,condition,threshold,created,previous,checked) VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING").bind(id,a.asset,a.condition,a.threshold,created,previous,previous===null?null:created).run();if(initialWarning)await recordAlertEvent(db,{alertId:id,eventType:'initialization-error',at:created,previous:null,observed:null,threshold:a.threshold,source:'Kraken spot · alert setup',candleAt:null,interval:null,detail:initialWarning});return json({id,created,previous,source:initialSource,warning:initialWarning})}if(request.method==='DELETE'){let id=u.searchParams.get('id');await db.prepare("DELETE FROM market_alerts WHERE id=?").bind(id).run();return json({deleted:true})}}
 if(path==='/api/monitor'&&request.method==='POST')return json(await monitor(db,u.searchParams.get('collect')!=='0'));
 if(path==='/api/monitor/status'&&request.method==='GET'){let r=await db.prepare("SELECT value FROM monitor_state WHERE key='last_run'").first();return json({lastRun:r?JSON.parse(r.value):null})}
 return json({error:'Method not allowed'},405);
 }catch(e){return json({error:String(e.message||e)},502)}
}

const archiveFloor=Date.UTC(2011,0,1);
async function initBackfill(db){
 await db.prepare("INSERT INTO history_backfill(symbol,cursor) SELECT value,? FROM json_each(?) WHERE true ON CONFLICT(symbol) DO NOTHING").bind(Math.floor(Date.now()/DAY)*DAY,JSON.stringify([...allowed])).run();
}
async function collectHistorical(db,limit=2){
 await initBackfill(db);
 const now=Date.now(),jobs=(await db.prepare("SELECT * FROM history_backfill WHERE status!='scanned' AND retry_at<=? ORDER BY checked ASC,symbol ASC LIMIT ?").bind(now,limit).all()).results||[],out=[];
 for(const j of jobs){
  // Lease prevents concurrent monitor/manual batches from claiming the same cursor.
  const claim=await db.prepare("UPDATE history_backfill SET checked=?,retry_at=?,status='running',error=NULL WHERE symbol=? AND cursor=? AND retry_at<=?").bind(now,now+120000,j.symbol,j.cursor,now).run();
  if(!claim.meta?.changes)continue;
  try{
   const r=await coinbaseWindow(j.symbol,j.cursor);
   await storeBars(db,'coinbase',j.symbol,1440,r.rows);
   const status=r.cursor<=archiveFloor?'scanned':'queued';
   await db.prepare("UPDATE history_backfill SET cursor=?,retry_at=0,attempts=0,windows=windows+1,empty_windows=empty_windows+?,status=?,error=NULL WHERE symbol=? AND cursor=?").bind(r.cursor,r.rows.length?0:1,status,j.symbol,j.cursor).run();
   out.push({symbol:j.symbol,bars:r.rows.length,status,recovered:j.status==='running'});
  }catch(e){
   const delay=Math.min(86400000,3600000*2**Math.min(j.attempts,5));
   await db.prepare("UPDATE history_backfill SET attempts=attempts+1,retry_at=?,status='retry',error=? WHERE symbol=? AND cursor=?").bind(now+delay,String(e.message).slice(0,180),j.symbol,j.cursor).run();
   out.push({symbol:j.symbol,status:'retry',error:e.message});
  }
  async function syncDueDatasets(db,limit=8){
   if(!db)return [];
   const intervals=[5,15,30,60,240,1440,10080];
   for(const interval of intervals)await db.prepare("INSERT INTO archive_sync(provider,symbol,interval,status,last_attempt,lease_until) SELECT 'kraken',value,?,'queued',0,0 FROM json_each(?) WHERE true ON CONFLICT(provider,symbol,interval) DO NOTHING").bind(interval,JSON.stringify([...allowed])).run();
   const now=Date.now(),due=(await db.prepare("SELECT * FROM archive_sync WHERE (status!='syncing' OR lease_until<?) AND (status='queued' OR status='error' OR last_success IS NULL OR last_success < ? - CASE WHEN interval<=30 THEN 300000 WHEN interval<=240 THEN 1800000 WHEN interval<=1440 THEN 7200000 ELSE 86400000 END) ORDER BY retry_count ASC,last_success ASC LIMIT ?").bind(now,now,limit).all()).results||[],out=[];
   for(let row of due){if(!await claimSync(db,row.provider,row.symbol,row.interval))continue;try{let result;if(row.provider==='kraken'){result=await coordinated('kraken:'+row.symbol+':'+row.interval,()=>krakenBars(row.symbol,row.interval));let sync=await storeBarsIdempotent(db,'kraken',row.symbol,row.interval,result.rows.filter(b=>b.t+row.interval*60000<=now),{revisions:true});await syncCheckpoint(db,'kraken',row.symbol,row.interval,{lastReceived:result.rows.at(-1)?.t,lastStored:result.rows.filter(b=>b.t+row.interval*60000<=now).at(-1)?.t,status:'ok'});out.push({provider:row.provider,symbol:row.symbol,interval:row.interval,...sync})}else out.push({provider:row.provider,symbol:row.symbol,interval:row.interval,skipped:true})}catch(e){await syncCheckpoint(db,row.provider,row.symbol,row.interval,{status:'error',error:String(e.message).slice(0,180)});out.push({provider:row.provider,symbol:row.symbol,interval:row.interval,error:e.message})}}
   return out;
  }
 }
 return out;
}
async function archiveOverview(db){
 const queue=(await db.prepare("SELECT * FROM history_backfill ORDER BY symbol").all()).results||[];
 const rows=(await db.prepare("SELECT symbol,venue,interval,COUNT(*) bars,MIN(t) first,MAX(t) last FROM market_candles GROUP BY symbol,venue,interval").all()).results||[];
 const checkpoints=(await db.prepare("SELECT * FROM archive_sync ORDER BY provider,symbol,interval").all()).results||[];
 return {assets:[...allowed].map(symbol=>({symbol,queue:queue.find(q=>q.symbol===symbol)||null,coverage:rows.filter(r=>r.symbol===symbol),sync:checkpoints.filter(r=>r.symbol===symbol)})),staleLeases:queue.filter(q=>q.status==='running'&&q.retry_at>Date.now()).length,staleSyncLeases:checkpoints.filter(q=>q.status==='syncing'&&q.lease_until>Date.now()).length,floor:archiveFloor,at:Date.now()};
}
async function integrityOverview(db){
 const candles=(await db.prepare("SELECT venue,symbol,interval,t FROM market_candles WHERE interval IN (1,5,15,30,60,240,1440,10080) ORDER BY venue,symbol,interval,t").all()).results||[],coverage=integrityCoverage(candles),directory=await discoverMarkets(),last=await db.prepare("SELECT value FROM monitor_state WHERE key='last_run'").first(),sync=(await db.prepare("SELECT provider,status,COUNT(*) datasets,MAX(last_success) lastSuccess,SUM(retry_count) retries FROM archive_sync GROUP BY provider,status").all()).results||[],providerRows=['kraken','coinbase','bitstamp'].map(provider=>({provider,pairs:directory.assets.filter(a=>a.pairs[provider]).length,healthy:!directory.errors.some(e=>e.toLowerCase().startsWith(provider+':')),error:directory.errors.find(e=>e.toLowerCase().startsWith(provider+':'))||null,lastDiscovery:directory.at,sync:sync.filter(x=>x.provider===provider)}));
 return {at:Date.now(),providers:providerRows,series:coverage.length,missing:coverage.reduce((s,x)=>s+x.missing,0),stale:coverage.filter(x=>x.stale).length,gaps:coverage.flatMap(x=>x.gaps.map(g=>({...g,venue:x.venue,symbol:x.symbol,interval:x.interval}))).sort((a,b)=>b.missing-a.missing).slice(0,200),coverage,monitor:last?JSON.parse(last.value):null};
}
async function commandOverview(db){
 const day=Date.now()-DAY,[totals,added,checkpoints,revisions,overview,integrity]=await Promise.all([
  db.prepare("SELECT COUNT(*) AS candles,COUNT(DISTINCT symbol) AS markets,MIN(t) AS first,MAX(t) AS last FROM market_candles").first(),
  db.prepare("SELECT COUNT(*) AS candles,COUNT(DISTINCT symbol) AS markets FROM market_candles WHERE t>=?").bind(day).first(),
  db.prepare("SELECT provider,status,COUNT(*) AS datasets,MAX(last_success) AS lastSuccess,SUM(retry_count) AS retries FROM archive_sync GROUP BY provider,status").all(),
  db.prepare("SELECT COUNT(*) AS corrections FROM archive_revisions WHERE revised_at>=?").bind(day).first(),
  archiveOverview(db),
  integrityOverview(db)
 ]);
 const jobs=checkpoints.results||[],active=overview.assets.reduce((n,a)=>n+(a.queue?.status==='running'?1:0),0)+jobs.filter(j=>j.status==='syncing').reduce((n,j)=>n+j.datasets,0),failed=jobs.filter(j=>j.status==='error').reduce((n,j)=>n+j.datasets,0),pending=jobs.filter(j=>j.status==='queued').reduce((n,j)=>n+j.datasets,0);
 return {environment:'cloud-worker',observedAt:Date.now(),freshness:'observed',archive:{candles:Number(totals?.candles||0),markets:Number(totals?.markets||0),first:totals?.first||null,last:totals?.last||null,addedToday:Number(added?.candles||0),marketsUpdatedToday:Number(added?.markets||0),correctionsToday:Number(revisions?.corrections||0)},synchronization:{active,pending,failed,staleLeases:overview.staleLeases+overview.staleSyncLeases,jobs},integrity:{series:integrity.series,missingIntervals:integrity.missing,staleSeries:integrity.stale,gaps:integrity.gaps},providers:integrity.providers,monitor:integrity.monitor,coverage:overview.assets,limitations:{r2:'not-configured: no R2 analytics binding',workers:'not-configured: no Cloudflare analytics API token',d1:'partial: D1 archive rows are measured; platform read/write quotas are unavailable',cost:'unavailable: Cloudflare billing and usage analytics are not configured'}};
}
