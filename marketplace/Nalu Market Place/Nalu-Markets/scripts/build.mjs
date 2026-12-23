import './embed.mjs';
import {mkdir,cp,rm} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});
await mkdir('dist/server',{recursive:true});
await cp('worker/index.js','dist/server/index.js');
await cp('worker/standalone.js','dist/server/standalone.js');
await cp('drizzle','dist/drizzle',{recursive:true});
console.log('Built dist/server and dist/drizzle. Deploy with worker/standalone.js, not index.js directly.');
