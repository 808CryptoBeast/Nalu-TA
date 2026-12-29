import {access,readFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';

const root=process.cwd(),web=join(root,'web');
const required=['index.html','style.css','timeframes.js','market.js','storage.js','images.js','wallets.js','indicators.js','intelligence.js','guides.js','app.js','research.js','nalu-markets-logo.png','merrie-monarch.webp','polynesian-motifs.webp','christmas-emblem.webp','halloween-emblem.webp','easter-emblem.webp','hawaiian-islands.webp'];
await Promise.all(required.map(file=>access(join(web,file))));

const html=await readFile(join(web,'index.html'),'utf8'),css=await readFile(join(web,'style.css'),'utf8');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(match=>match[1]);
const duplicateIds=[...new Set(ids.filter((id,index)=>ids.indexOf(id)!==index))];
if(duplicateIds.length)throw Error('Duplicate static HTML ids: '+duplicateIds.join(', '));

const localRefs=[...html.matchAll(/\b(?:src|href)="([^"]+)"/g),...css.matchAll(/url\(["']?([^"')]+)["']?\)/g)].map(match=>match[1]).filter(ref=>!ref.startsWith('#')&&!/^(?:https?:|data:|javascript:|\/\/)/.test(ref));
const missing=[];
for(const ref of new Set(localRefs)){
 const clean=ref.split(/[?#]/)[0];
 if(!clean||clean.startsWith('--'))continue;
 try{await access(resolve(web,clean))}catch{missing.push(clean)}
}
if(missing.length)throw Error('Missing local web references: '+missing.join(', '));

const sources=await Promise.all(['web/app.js','web/market.js','web/storage.js','web/research.js','worker/archive.js','worker/router.js'].map(async file=>[file,await readFile(file,'utf8')]));
const forbidden=/(-----BEGIN (?:RSA |EC )?PRIVATE KEY-----|AKIA[0-9A-Z]{16}|NALU_PASSWORD\s*=\s*["'][^"']+)/;
for(const [file,source] of sources)if(forbidden.test(source))throw Error('Potential credential material in '+file);

const generated=await readFile(join(root,'worker/index.js'),'utf8');
if(!generated.includes('const ASSETS = ')||generated.length<100000)throw Error('worker/index.js is stale or not embedded; run npm run dev/build first');
console.log('Audited '+required.length+' embedded source/assets, '+ids.length+' HTML ids, '+new Set(localRefs).size+' local references, and source credential patterns.');
