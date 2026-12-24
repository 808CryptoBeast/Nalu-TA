/* UTC periods; no fixed 30-day proxy for calendar candles. */
const Calendar=(()=>{
 const DAY=86400000, calendar=new Set(['1M','3M','1Y']);
 const isCalendar=tf=>calendar.has(tf);
 function floor(t,tf){let d=new Date(t),y=d.getUTCFullYear(),m=d.getUTCMonth();if(tf==='1Y')return Date.UTC(y,0,1);if(tf==='3M')return Date.UTC(y,Math.floor(m/3)*3,1);if(tf==='1M')return Date.UTC(y,m,1);if(tf==='1w')return Math.floor((t+3*DAY)/(7*DAY))*7*DAY-3*DAY;return t}
 function next(t,tf,n=1){const d=new Date(t),months=tf==='1Y'?12:tf==='3M'?3:1;if(isCalendar(tf))return Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+months*n,1);return t+n*(tf==='1w'?7*DAY:DAY)}
 function end(t,tf,ms){return isCalendar(tf)?next(t,tf):t+ms}
 function aggregate(rows,tf){let groups=new Map();for(const b of rows.slice().sort((a,b)=>a.t-b.t)){let t=floor(b.t,tf),g=groups.get(t);if(!g){g={t,o:b.o,h:b.h,l:b.l,c:b.c,v:0,notional:0,days:new Set(),trades:0,uploaded:false,first:b.t,last:b.t};groups.set(t,g)}g.h=Math.max(g.h,b.h);g.l=Math.min(g.l,b.l);g.c=b.c;g.v+=b.v;g.notional+=(Number.isFinite(b.w)?b.w:(b.h+b.l+b.c)/3)*b.v;g.trades+=b.trades||0;g.days.add(Math.floor(b.t/DAY)*DAY);g.last=b.t;g.uploaded||=b.venue==='kraken-import'}
 return [...groups.values()].map(({notional,days,...g})=>{const endDay=Math.min(next(g.t,tf),Math.floor(Date.now()/DAY)*DAY+DAY),expected=Math.round((endDay-g.t)/DAY);let complete=g.first===g.t&&days.size===expected;for(let t=g.t;complete&&t<endDay;t+=DAY)if(!days.has(t)){complete=false}return {...g,w:g.v?notional/g.v:null,venue:g.uploaded?'kraken-import':undefined,days:days.size,partial:!complete}})}
 return {DAY,isCalendar,floor,next,end,aggregate};
})();
