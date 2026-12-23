import { createServer } from 'node:http';
import app from '../worker/index.js';
import {localDB} from './local-db.mjs';
const DB=localDB();
const flag=(name)=>{const i=process.argv.indexOf(name);return i>=0?process.argv[i+1]:null};
const port=Number(flag('--port')||process.env.PORT||4173);
createServer(async (req,res)=>{
 try{let chunks=[];for await(const chunk of req)chunks.push(chunk);let request=new Request('http://'+(req.headers.host||'localhost:'+port)+req.url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:Buffer.concat(chunks)}:{})});let r=await app.fetch(request,{DB});res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}
 catch(e){res.writeHead(500);res.end('Local development server error');}
}).listen(port,'127.0.0.1',()=>console.log('Nalu Markets development server listening on '+port));
