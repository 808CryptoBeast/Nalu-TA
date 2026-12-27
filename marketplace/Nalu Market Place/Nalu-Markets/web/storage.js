const StorageGuard=(()=>{
 const themes=new Set(['christmas','dark','light','midnight','amber','cobalt','graphite','rose','halloween','newyear','easter','valentine','merrie','polynesian']);
 const plain=v=>v&&typeof v==='object'&&!Array.isArray(v);
 const validText=v=>typeof v==='string'&&v.length<=20000;
 const validWallet=w=>plain(w)&&typeof w.label==='string'&&typeof w.address==='string'&&['xaman','bifrost'].includes(w.provider)&&['mainnet','testnet'].includes(w.network)&&w.address.length<=120;
 const idText=v=>typeof v==='string'&&v.length<=80;
 const color=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:'';
 const num=(v,min,max,fallback)=>Number.isFinite(v)?Math.max(min,Math.min(max,v)):fallback;
 const fonts=new Set(['system-ui','Georgia,serif','Old English Text MT,UnifrakturCook,serif','Brush Script MT,Segoe Script,cursive','ui-monospace,monospace']);
 const profileStyle=x=>{x=plain(x)?x:{};return {fontFamily:fonts.has(x.fontFamily)?x.fontFamily:'system-ui',nameSize:num(x.nameSize,16,64,26),nameWeight:num(x.nameWeight,300,900,700),nameColor:color(x.nameColor)||'#ffffff',titleFont:fonts.has(x.titleFont)?x.titleFont:'system-ui',headingSize:num(x.headingSize,12,36,18),textSize:num(x.textSize,10,24,13),numberSize:num(x.numberSize,12,48,22),numberColor:color(x.numberColor)||'#ffffff',textColor:color(x.textColor)||'#d8e8ee',numberFont:fonts.has(x.numberFont)?x.numberFont:'system-ui',letterSpacing:num(x.letterSpacing,-2,10,0),textShadow:x.textShadow?1:0,accent:color(x.accent)||'#63c6cd',background:color(x.background)||'#071b25',cardOpacity:num(x.cardOpacity,.35,1,.82),borderColor:color(x.borderColor)||'#3a5c65',radius:num(x.radius,0,32,14),shadow:x.shadow?1:0,buttonStyle:['soft','solid','outline','glass'].includes(x.buttonStyle)?x.buttonStyle:'soft',density:['comfortable','compact','spacious'].includes(x.density)?x.density:'comfortable'}};
 const workspaceStyle=x=>{x=plain(x)?x:{};return {fontFamily:fonts.has(x.fontFamily)?x.fontFamily:'system-ui',accent:color(x.accent),radius:num(x.radius,6,24,10),density:['comfortable','compact','spacious'].includes(x.density)?x.density:'comfortable'}};
 function normalized(raw){
  if(typeof raw==='string')raw=JSON.parse(raw);
  if(!plain(raw))throw Error('Backup must be a JSON object.');
  const state=raw.format==='Nalu Markets Backup'?raw.state:raw;
  if(!plain(state))throw Error('Backup state is missing.');
  const forbidden=/(seed|mnemonic|private.?key|secret.?key|credential|signature|signing.?payload|recovery.?phrase|xprv)/i;
  const rejectSecrets=(value)=>{if(Array.isArray(value)){if(value.length>10000)throw Error('Backup arrays exceed safety limits');value.forEach(rejectSecrets);return}if(!plain(value))return;for(const [key,item] of Object.entries(value)){if(forbidden.test(key))throw Error('Backup contains prohibited wallet or signing data');rejectSecrets(item)}};
  rejectSecrets(state);
  if(raw.format==='Nalu Markets Backup'&&raw.version!==1)throw Error('Unsupported backup version.');
  if(!Array.isArray(state.positions)||state.positions.length>10000||!Array.isArray(state.journal)||state.journal.length>10000||!plain(state.drawings)||!Array.isArray(state.fav||[])||!Array.isArray(state.alerts||[])||!Array.isArray(state.customAssets||[])||!Array.isArray(state.closedPositions||[])||!Array.isArray(state.watchlists||[])||!Array.isArray(state.wallets||[])||!Array.isArray(state.workspaces||[])||!Array.isArray(state.customThemes||[]))throw Error('Backup arrays or drawing storage are invalid.');
  const clean={};
  for(const key of ['name','style','asset','tf','compareAsset'])if(validText(state[key]??''))clean[key]=state[key]??'';
  clean.mode=['live','demo'].includes(state.mode)?state.mode:'live';
  clean.theme=themes.has(state.theme)?state.theme:'christmas';
  clean.positions=state.positions.filter(x=>plain(x)&&validText(x.asset)&&Number.isFinite(x.qty)&&x.qty>0&&Number.isFinite(x.entry)&&x.entry>0);
  clean.closedPositions=(state.closedPositions||[]).filter(x=>plain(x)&&validText(x.asset)&&Number.isFinite(x.qty)&&x.qty>0&&Number.isFinite(x.entry)&&Number.isFinite(x.exit));
  clean.journal=state.journal.filter(x=>plain(x)&&validText(x.title)&&validText(x.notes)).map(x=>Object.fromEntries(Object.entries(x).filter(([k,v])=>['id','title','mood','notes','thesis','support','contrary','invalidation','riskPlan','execution','reflection','date'].includes(k)&&(['id'].includes(k)?Number.isFinite(v):validText(v)))));
  clean.fav=(state.fav||[]).filter(validText).slice(0,10000);
  clean.watchlists=(state.watchlists||[]).filter(x=>plain(x)&&validText(x.name)&&Array.isArray(x.symbols)).map(x=>({id:String(x.id||'').slice(0,80),name:x.name.slice(0,40),symbols:x.symbols.filter(validText).slice(0,200),tags:validText(x.tags)?x.tags.slice(0,160):'',notes:validText(x.notes)?x.notes.slice(0,1200):''})).slice(0,100);
  clean.wallets=(state.wallets||[]).filter(validWallet).map(x=>({id:String(x.id||'').slice(0,80),provider:x.provider,network:x.network,label:x.label.slice(0,40),address:x.address})).slice(0,100);
  clean.workspaces=(state.workspaces||[]).filter(x=>plain(x)&&idText(x.id)&&validText(x.name)&&plain(x.config)).map(x=>({id:x.id,name:x.name.slice(0,60),description:validText(x.description)?x.description.slice(0,160):'',config:x.config})).slice(0,50);
  clean.customThemes=(state.customThemes||[]).filter(x=>plain(x)&&idText(x.id)&&validText(x.name)&&plain(x.profile)&&plain(x.workspace)&&plain(x.chart)).map(x=>({id:x.id,name:x.name.slice(0,50),base:themes.has(x.base)?x.base:'dark',profile:profileStyle(x.profile),workspace:workspaceStyle(x.workspace),chart:x.chart})).slice(0,50);
  clean.alerts=(state.alerts||[]).filter(x=>plain(x)&&validText(x.id)&&validText(x.asset)).slice(0,1000);
  clean.customAssets=(state.customAssets||[]).filter(x=>plain(x)&&validText(x.symbol)).slice(0,10000);
  clean.drawings={};for(const [key,value] of Object.entries(state.drawings)){if(!validText(key)||!Array.isArray(value)||value.length>10000)continue;clean.drawings[key]=value.filter(x=>plain(x)&&plain(x.a)&&Number.isFinite(x.a.t)&&Number.isFinite(x.a.p)).slice(0,10000)}
  clean.ind=plain(state.ind)?Object.fromEntries(Object.entries(state.ind).filter(([k,v])=>validText(k)&&typeof v==='boolean')):{};
  clean.periods=plain(state.periods)?Object.fromEntries(Object.entries(state.periods).filter(([k,v])=>validText(k)&&Number.isFinite(v)&&v>=2&&v<=200)):{};
  clean.indColors=plain(state.indColors)?Object.fromEntries(Object.entries(state.indColors).filter(([k,v])=>validText(k)&&typeof v==='string')):{};
  clean.chartPrefs=plain(state.chartPrefs)?state.chartPrefs:{};
  clean.preferences=plain(state.preferences)?Object.fromEntries(Object.entries(state.preferences).filter(([k,v])=>['riskPct','feePct','slippagePct','staleSeconds','exposurePct','concentrationPct','drawdownPct','dailyLossPct','minRR'].includes(k)&&Number.isFinite(v)||k==='currency'&&['USD','EUR','GBP'].includes(v)||['reducedMotion','compact','hideBalances','confirmClose','localNotifications'].includes(k)&&typeof v==='boolean')):{};
  clean.profile=plain(state.profile)?{philosophy:validText(state.profile.philosophy)?state.profile.philosophy.slice(0,500):'',cover:['ocean','lunar','horizon','aurora'].includes(state.profile.cover)?state.profile.cover:'ocean',coverImage:typeof state.profile.coverImage==='string'&&state.profile.coverImage.length<=350000&&/^data:image\/(?:jpeg|png|webp);base64,/.test(state.profile.coverImage)?state.profile.coverImage:'',avatarImage:typeof state.profile.avatarImage==='string'&&state.profile.avatarImage.length<=180000&&/^data:image\/(?:jpeg|png|webp);base64,/.test(state.profile.avatarImage)?state.profile.avatarImage:'',coverZoom:num(state.profile.coverZoom,1,2.5,1),coverX:num(state.profile.coverX,0,100,50),coverY:num(state.profile.coverY,0,100,50),avatarZoom:num(state.profile.avatarZoom,1,2.5,1),avatarX:num(state.profile.avatarX,0,100,50),avatarY:num(state.profile.avatarY,0,100,50),bannerHeight:num(state.profile.bannerHeight,210,520,260),brightness:num(state.profile.brightness,20,150,100),opacity:num(state.profile.opacity,20,100,100),saturation:num(state.profile.saturation,0,180,100),blur:num(state.profile.blur,0,18,0),overlay:num(state.profile.overlay,0,.85,.48),overlayColor:color(state.profile.overlayColor)||'#03131c',overlayDirection:['horizontal','vertical','diagonal'].includes(state.profile.overlayDirection)?state.profile.overlayDirection:'horizontal',alignment:['left','center','right'].includes(state.profile.alignment)?state.profile.alignment:'left',style:profileStyle(state.profile.style),favoriteTags:validText(state.profile.favoriteTags)?state.profile.favoriteTags.slice(0,160):'',favoriteNotes:validText(state.profile.favoriteNotes)?state.profile.favoriteNotes.slice(0,1200):''}:{};
  clean.workspaceStudio=workspaceStyle(state.workspaceStudio);
  clean.dashboard=plain(state.dashboard)?{order:Array.isArray(state.dashboard.order)?[...new Set(state.dashboard.order.filter(x=>['compass','portfolio','alerts','risk','journal','workspaces'].includes(x)))].slice(0,6):[],hidden:Array.isArray(state.dashboard.hidden)?state.dashboard.hidden.filter(x=>['compass','portfolio','alerts','risk','journal','workspaces'].includes(x)).slice(0,6):[],collapsed:Array.isArray(state.dashboard.collapsed)?state.dashboard.collapsed.filter(x=>['compass','portfolio','alerts','risk','journal','workspaces'].includes(x)).slice(0,6):[],wide:Array.isArray(state.dashboard.wide)?state.dashboard.wide.filter(x=>['compass','portfolio','alerts','risk','journal','workspaces'].includes(x)).slice(0,6):[]}:{};
  clean.activeWatchlist=validText(state.activeWatchlist)?state.activeWatchlist.slice(0,80):'favorites';
  clean.activeWorkspace=validText(state.activeWorkspace)?state.activeWorkspace.slice(0,80):undefined;
  return clean;
 }
 function envelope(state){return {format:'Nalu Markets Backup',version:1,exportedAt:new Date().toISOString(),state}}
 return {normalized,envelope};
})();
