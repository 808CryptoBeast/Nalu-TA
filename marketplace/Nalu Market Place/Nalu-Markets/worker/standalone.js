// Owner-private, single-user standalone deployment.
// Do not deploy worker/index.js directly to a public endpoint: Sites provided its own access gate.
import app from './index.js';

const encoder = new TextEncoder();
async function sameCredential(a, b) {
  const [x,y]=await Promise.all([a,b].map(s=>crypto.subtle.digest('SHA-256',encoder.encode(s))));
  const aa=new Uint8Array(x),bb=new Uint8Array(y);
  let diff=0;
  for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];
  return diff===0;
}
const reply=(body,status,headers={})=>new Response(body,{status,headers:{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8',...headers}});
async function authenticatedFetch(request,env) {
  if(!env?.NALU_USERNAME||!env?.NALU_PASSWORD)return reply('Nalu Markets is not configured. Set owner credentials in Worker secrets.',503);
  if(new URL(request.url).protocol!=='https:' && !['localhost','127.0.0.1','[::1]'].includes(new URL(request.url).hostname))return reply('HTTPS required',403);
  const auth=request.headers.get('Authorization')||'';
  let decoded='';
  if(auth.startsWith('Basic '))try{decoded=atob(auth.slice(6))}catch{}
  const valid=await sameCredential(decoded,env.NALU_USERNAME+':'+env.NALU_PASSWORD);
  if(!valid)return reply('Owner sign-in required',401,{'WWW-Authenticate':'Basic realm="Nalu Markets", charset="UTF-8"'});
  // All browser write requests must be same-origin; reject cross-site fetches as well.
  const origin=request.headers.get('Origin');
  if(!['GET','HEAD','OPTIONS'].includes(request.method)&&(origin&&origin!==new URL(request.url).origin||request.headers.get('Sec-Fetch-Site')==='cross-site'))return reply('Cross-origin write rejected',403);
  const result=await app.fetch(request,env);
  const headers=new Headers(result.headers);
  headers.set('Cache-Control','no-store');
  return new Response(result.body,{status:result.status,headers});
}
async function runMonitor(env) {
  if(!env?.DB)throw new Error('D1 DB binding is missing');
  const result=await app.fetch(new Request('https://nalu.internal/api/monitor',{method:'POST'}),env);
  if(!result.ok)throw new Error('Market monitor failed: HTTP '+result.status);
  const status=await result.json();
  console.log('Nalu Markets monitor',JSON.stringify({at:status.at,checked:status.checked,triggered:status.triggered,collections:status.collected?.length,history:status.historical?.length,errors:status.errors?.length}));
  return status;
}
export default {
  fetch: authenticatedFetch,
  scheduled(_event,env,ctx){ctx.waitUntil(runMonitor(env));}
};
