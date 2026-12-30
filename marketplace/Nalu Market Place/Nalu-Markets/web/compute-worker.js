'use strict';
self.onmessage=event=>{
 const {id,returns=[],runs=500,horizon=60}=event.data||{};
 if(!Array.isArray(returns)||!returns.length){self.postMessage({id,results:[]});return}
 let seed=4242,rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296},results=[];
 for(let run=0;run<runs;run++){
  let equity=1,peak=1,drawdown=0;
  for(let i=0;i<horizon;i++){equity*=1+returns[Math.floor(rng()*returns.length)];peak=Math.max(peak,equity);drawdown=Math.max(drawdown,1-equity/peak)}
  results.push({terminal:equity-1,drawdown});
 }
 results.sort((a,b)=>a.terminal-b.terminal);
 self.postMessage({id,results});
};
