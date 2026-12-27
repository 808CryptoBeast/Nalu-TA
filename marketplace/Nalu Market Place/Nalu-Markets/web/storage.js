const StorageGuard=(()=>{
 const themes=new Set(['christmas','dark','light','midnight','amber','cobalt','graphite','rose','halloween','newyear','easter','valentine','merrie','polynesian']);
 const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const validText=v=>typeof v==='string'&&v.length<=20000;
 const validWallet=w=>plain(w)&&typeof w.label==='string'&&typeof w.address==='string'&&['xaman','bifrost'].includes(w.provider)&&['mainnet','testnet'].includes(w.network)&&w.address.length<=120;
 function normalized(raw){
  if(typeof raw==='string')raw=JSON.parse(raw);
  if(!plain(raw))throw Error('Backup must be a JSON object.');
  const state=raw.format==='Nalu Markets Backup'?raw.state:raw;
  if(!plain(state))throw Error('Backup state is missing.');
  const forbidden=/(seed|mnemonic|private.?key|secret.?key|credential|signature|signing.?payload|recovery.?phrase|xprv)/i;
  const rejectSecrets=(value)=>{if(Array.isArray(value)){if(value.length>10000)throw Error('Backup arrays exceed safety limits');value.forEach(rejectSecrets);return}if(!plain(value))return;for(const [key,item] of Object.entries(value)){if(forbidden.test(key))throw Error('Backup contains prohibited wallet or signing data');rejectSecrets(item)}};
  rejectSecrets(state);
  if(raw.format==='Nalu Markets Backup'&&raw.version!==1)throw Error('Unsupported backup version.');
  if(!Array.isArray(state.positions)||state.positions.length>10000||!Array.isArray(state.journal)||state.journal.length>10000||!plain(state.drawings)||!Array.isArray(state.fav||[])||!Array.isArray(state.alerts||[])||!Array.isArray(state.customAssets||[])||!Array.isArray(state.closedPositions||[])||!Array.isArray(state.watchlists||[])||!Array.isArray(state.wallets||[]))throw Error('Backup arrays or drawing storage are invalid.');
  const clean={};
  for(const key of ['name','style','asset','tf','compareAsset'])if(validText(state[key]??''))clean[key]=state[key]??'';
  clean.mode=['live','demo'].includes(state.mode)?state.mode:'live';
  clean.theme=themes.has(state.theme)?state.theme:'christmas';
  clean.positions=state.positions.filter(x=>plain(x)&&validText(x.asset)&&Number.isFinite(x.qty)&&x.qty>0&&Number.isFinite(x.entry)&&x.entry>0);
  clean.closedPositions=(state.closedPositions||[]).filter(x=>plain(x)&&validText(x.asset)&&Number.isFinite(x.qty)&&x.qty>0&&Number.isFinite(x.entry)&&Number.isFinite(x.exit));
  clean.journal=state.journal.filter(x=>plain(x)&&validText(x.title)&&validText(x.notes));
  clean.fav=(state.fav||[]).filter(validText).slice(0,10000);
  clean.watchlists=(state.watchlists||[]).filter(x=>plain(x)&&validText(x.name)&&Array.isArray(x.symbols)).map(x=>({id:String(x.id||'').slice(0,80),name:x.name.slice(0,40),symbols:x.symbols.filter(validText).slice(0,200)})).slice(0,100);
  clean.wallets=(state.wallets||[]).filter(validWallet).map(x=>({id:String(x.id||'').slice(0,80),provider:x.provider,network:x.network,label:x.label.slice(0,40),address:x.address})).slice(0,100);
  clean.alerts=(state.alerts||[]).filter(x=>plain(x)&&validText(x.id)&&validText(x.asset)).slice(0,1000);
  clean.customAssets=(state.customAssets||[]).filter(x=>plain(x)&&validText(x.symbol)).slice(0,10000);
  clean.drawings={};for(const [key,value] of Object.entries(state.drawings)){if(!validText(key)||!Array.isArray(value)||value.length>10000)continue;clean.drawings[key]=value.filter(x=>plain(x)&&plain(x.a)&&Number.isFinite(x.a.t)&&Number.isFinite(x.a.p)).slice(0,10000)}
  clean.ind=plain(state.ind)?Object.fromEntries(Object.entries(state.ind).filter(([k,v])=>validText(k)&&typeof v==='boolean')):{};
  clean.periods=plain(state.periods)?Object.fromEntries(Object.entries(state.periods).filter(([k,v])=>validText(k)&&Number.isFinite(v)&&v>=2&&v<=200)):{};
  clean.indColors=plain(state.indColors)?Object.fromEntries(Object.entries(state.indColors).filter(([k,v])=>validText(k)&&typeof v==='string')):{};
  clean.chartPrefs=plain(state.chartPrefs)?state.chartPrefs:{};
  clean.preferences=plain(state.preferences)?Object.fromEntries(Object.entries(state.preferences).filter(([k,v])=>['riskPct','feePct','currency','staleSeconds'].includes(k)&&(['currency'].includes(k)?['USD','EUR','GBP'].includes(v):Number.isFinite(v))||['reducedMotion','compact','hideBalances','confirmClose'].includes(k)&&typeof v==='boolean')):{};
  return clean;
 }
 function envelope(state){return {format:'Nalu Markets Backup',version:1,exportedAt:new Date().toISOString(),state}}
 return {normalized,envelope};
})();
