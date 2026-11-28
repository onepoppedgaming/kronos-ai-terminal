/* Kronos Forecast – indikatorer: RSI, MACD, Liquidity Channels, Supply & Demand, sessioner, glidande medel.
   Allt räknas här i webbläsaren från candlesen som redan finns i charten. */
(function(){
'use strict';
const DEF={
  ma:[{on:false,type:'EMA',len:9,color:'#f7c948',width:1.3},{on:false,type:'EMA',len:21,color:'#2962ff',width:1.3},
      {on:false,type:'EMA',len:50,color:'#e040fb',width:1.3},{on:false,type:'EMA',len:200,color:'#ff6d00',width:1.6}],
  sessions:{style:'band',labels:true,hl:false,opacity:8,list:[
    {on:true,name:'Asien',start:'00:00',end:'09:00',color:'#9c27b0'},
    {on:true,name:'London',start:'09:00',end:'17:30',color:'#2196f3'},
    {on:true,name:'New York',start:'15:30',end:'22:00',color:'#ff9800'}]},
  rsi:{on:false,len:14,src:'c',ob:70,os:30,color:'#7e57c2',fill:true,h:110},
  macd:{on:false,fast:12,slow:26,sig:9,cMacd:'#2962ff',cSig:'#ff6d00',cUp:'#26a69a',cUp2:'#b2dfdb',cDn:'#ef5350',cDn2:'#ffcdd2',h:120},
  liq:{on:false,str:15,growth:1,channels:true,maxAge:0,count:12,swept:false,cHigh:'#2962ff',cLow:'#f23645',width:1},
  sd:{on:false,str:10,count:5,minAtr:.25,broken:false,labels:true,cSup:'#f23645',cDem:'#089981',opacity:18}
};
const clone=o=>JSON.parse(JSON.stringify(o));
function merge(def,v){ // fyll på saknade fält, behåll användarens värden
  if(Array.isArray(def))return Array.isArray(v)?v.map((x,i)=>typeof x==='object'&&x?Object.assign(clone(def[Math.min(i,def.length-1)]),x):x):clone(def);
  if(def&&typeof def==='object'){const o={};for(const k of Object.keys(def))o[k]=(v&&k in v)?merge(def[k],v[k]):clone(def[k]);return o}
  return v===undefined||v===null||(typeof def==='number'&&!isFinite(+v))?def:(typeof def==='number'?+v:v);
}
/* ---------- beräkningar ---------- */
function ema(src,n){const out=new Array(src.length).fill(null),k=2/(n+1);let e=null;for(let i=0;i<src.length;i++){const v=src[i];if(v==null)continue;e=e==null?v:v*k+e*(1-k);if(i>=n-1)out[i]=e}return out}
function sma(src,n){const out=new Array(src.length).fill(null);let s=0;for(let i=0;i<src.length;i++){s+=src[i];if(i>=n)s-=src[i-n];if(i>=n-1)out[i]=s/n}return out}
function rsi(c,n){const out=new Array(c.length).fill(null);let up=0,dn=0;
  for(let i=1;i<c.length;i++){const d=c[i]-c[i-1],u=Math.max(d,0),w=Math.max(-d,0);
    if(i<=n){up+=u;dn+=w;if(i===n){up/=n;dn/=n;out[i]=dn===0?100:100-100/(1+up/dn)}}
    else{up=(up*(n-1)+u)/n;dn=(dn*(n-1)+w)/n;out[i]=dn===0?100:100-100/(1+up/dn)}}
  return out}
function macd(c,f,s,g){const a=ema(c,f),b=ema(c,s),m=c.map((_,i)=>a[i]!=null&&b[i]!=null?a[i]-b[i]:null);
  const first=m.findIndex(v=>v!=null),sig=new Array(c.length).fill(null);
  if(first>=0){const e=ema(m.slice(first),g);for(let i=0;i<e.length;i++)sig[first+i]=e[i]}
  return {m,sig,hist:m.map((v,i)=>v!=null&&sig[i]!=null?v-sig[i]:null)}}
function atr(D,n){const out=new Array(D.c.length).fill(null);let a=null;
  for(let i=0;i<D.c.length;i++){const tr=i?Math.max(D.h[i]-D.l[i],Math.abs(D.h[i]-D.c[i-1]),Math.abs(D.l[i]-D.c[i-1])):D.h[i]-D.l[i];a=a==null?tr:(a*(n-1)+tr)/n;out[i]=a}return out}
// pivå: högsta/lägsta inom str candles på båda sidor; bekräftas först str candles senare
function pivots(D,str,last){const hi=[],lo=[];
  for(let i=str;i<=last-str;i++){let isH=true,isL=true;const h=D.h[i],l=D.l[i];
    for(let k=i-str;k<=i+str&&(isH||isL);k++){if(k===i)continue;if(D.h[k]>h||(k>i&&D.h[k]===h))isH=false;if(D.l[k]<l||(k>i&&D.l[k]===l))isL=false}
    if(isH)hi.push(i);if(isL)lo.push(i)}
  return {hi,lo}}
function liquidity(D,cfg,last){
  const {hi,lo}=pivots(D,cfg.str,last),out=[];
  const run=(list,side)=>{for(const i of list){const p=side>0?D.h[i]:D.l[i];let end=null;
      for(let k=i+cfg.str+1;k<=last;k++){if(side>0?D.h[k]>p:D.l[k]<p){end=k;break}}
      if(end==null&&cfg.maxAge>0&&last-i>cfg.maxAge)continue;
      out.push({side,p,i0:i,i1:end})}};
  run(hi,1);run(lo,-1);
  const act=s=>out.filter(o=>o.side===s&&o.i1==null).slice(-cfg.count),sw=s=>cfg.swept?out.filter(o=>o.side===s&&o.i1!=null).slice(-cfg.count):[];
  return [...sw(1),...sw(-1),...act(1),...act(-1)]}
function zones(D,cfg,last){
  const {hi,lo}=pivots(D,cfg.str,last),A=atr(D,14),out=[];
  const mk=(i,side)=>{const a=A[i]||0,bt=Math.max(D.o[i],D.c[i]),bb=Math.min(D.o[i],D.c[i]);
    let top,bot;if(side<0){top=D.h[i];bot=bt;if(top-bot<a*cfg.minAtr)bot=top-a*cfg.minAtr}else{bot=D.l[i];top=bb;if(top-bot<a*cfg.minAtr)top=bot+a*cfg.minAtr}
    let end=null;for(let k=i+cfg.str+1;k<=last;k++){if(side<0?D.c[k]>top:D.c[k]<bot){end=k;break}}
    out.push({side,top,bot,i0:i,i1:end})};
  for(const i of hi)mk(i,-1);for(const i of lo)mk(i,1);
  const act=s=>out.filter(o=>o.side===s&&o.i1==null).sort((a,b)=>a.i0-b.i0).slice(-cfg.count);
  const brk=s=>cfg.broken?out.filter(o=>o.side===s&&o.i1!=null).sort((a,b)=>a.i0-b.i0).slice(-cfg.count):[];
  return [...brk(-1),...brk(1),...act(-1),...act(1)]}

/* ---------- koppling till charten ---------- */
const hexA=(hex,a)=>{let h=String(hex||'#888').replace('#','');if(h.length===3)h=h.split('').map(x=>x+x).join('');const n=h.padEnd(6,'0');const al=(n.length>=8?parseInt(n.slice(6,8),16)/255:1)*a;return `rgba(${parseInt(n.slice(0,2),16)},${parseInt(n.slice(2,4),16)},${parseInt(n.slice(4,6),16)},${+al.toFixed(3)})`};
function make(chart,getCfg){
  const cache={};
  const key=(name,cfg)=>{const D=chart.D;return name+'|'+chart.N+'|'+chart.last()+'|'+(D?D.t[0]+'|'+D.c[chart.N-1]+'|'+D.h[chart.N-1]+'|'+D.l[chart.N-1]:'')+'|'+JSON.stringify(cfg)};
  const get=(name,cfg,fn)=>{const k=key(name,cfg);if(cache[name]&&cache[name].k===k)return cache[name].v;const v=fn();cache[name]={k,v};return v};
  const fmt2=v=>Math.abs(v)>=100?v.toFixed(1):Math.abs(v)>=1?v.toFixed(2):v.toPrecision(3);
  // RSI
  const rsiPane={get h(){return Math.round(Math.min(getCfg().rsi.h||110,Math.max(60,chart.H*.25)))},on:()=>!!(chart.D&&getCfg().rsi.on),
    data(){const c=getCfg().rsi;return get('rsi',{n:c.len},()=>rsi(chart.D.c,Math.max(2,c.len|0)))},
    range:()=>[0,100],ticks:()=>{const c=getCfg().rsi;return [c.ob,50,c.os]},fmt:v=>v.toFixed(0),
    title(i){const c=getCfg().rsi,v=this.data()[i];return `RSI ${c.len}  ${v==null?'–':v.toFixed(2)}`},
    draw(ctx,ch,a,b,y,top,h){const c=getCfg().rsi,v=this.data(),pw=ch.pw;
      ctx.fillStyle=hexA(c.color,.07);ctx.fillRect(0,y(c.ob),pw,y(c.os)-y(c.ob));
      ctx.strokeStyle=hexA(ch.colors.text||'#888',.6);ctx.setLineDash([4,4]);ctx.beginPath();for(const lv of [c.ob,50,c.os]){const yy=Math.round(y(lv))+.5;ctx.moveTo(0,yy);ctx.lineTo(pw,yy)}ctx.stroke();ctx.setLineDash([]);
      if(c.fill){for(const [lv,col,dir] of [[c.ob,'#26a69a',1],[c.os,'#ef5350',-1]]){ctx.save();ctx.beginPath();if(dir>0)ctx.rect(0,top,pw,y(lv)-top);else ctx.rect(0,y(lv),pw,top+h-y(lv));ctx.clip();
        ctx.fillStyle=hexA(col,.25);ctx.beginPath();ctx.moveTo(ch.xOf(a),y(lv));for(let i=a;i<=b;i++){if(v[i]!=null)ctx.lineTo(ch.xOf(i),y(v[i]))}ctx.lineTo(ch.xOf(b),y(lv));ctx.closePath();ctx.fill();ctx.restore()}}
      ctx.strokeStyle=c.color;ctx.lineWidth=1.4;ctx.beginPath();let st=false;for(let i=a;i<=b;i++){if(v[i]==null)continue;const x=ch.xOf(i),yy=y(v[i]);st?ctx.lineTo(x,yy):ctx.moveTo(x,yy);st=true}ctx.stroke();
      const L=Math.min(b,ch.last());if(v[L]!=null)tag(ctx,ch,y(v[L]),v[L].toFixed(1),c.color)}};
  // MACD
  const macdPane={get h(){return Math.round(Math.min(getCfg().macd.h||120,Math.max(60,chart.H*.25)))},on:()=>!!(chart.D&&getCfg().macd.on),
    data(){const c=getCfg().macd;return get('macd',{f:c.fast,s:c.slow,g:c.sig},()=>macd(chart.D.c,Math.max(1,c.fast|0),Math.max(2,c.slow|0),Math.max(1,c.sig|0)))},
    range(ch,a,b){const d=this.data();let lo=0,hi=0;for(let i=a;i<=b;i++)for(const v of [d.m[i],d.sig[i],d.hist[i]])if(v!=null){if(v<lo)lo=v;if(v>hi)hi=v}return [lo,hi]},
    fmt:fmt2,ticks:(lo,hi)=>{const r=hi-lo;return [lo+r*.1,0,hi-r*.1].filter((v,i,ar)=>i===1||Math.abs(v)>r*.15)},
    title(i){const c=getCfg().macd,d=this.data(),f=v=>v==null?'–':fmt2(v);return `MACD ${c.fast} ${c.slow} ${c.sig}  ${f(d.hist[i])}  ${f(d.m[i])}  ${f(d.sig[i])}`},
    draw(ctx,ch,a,b,y){const c=getCfg().macd,d=this.data(),pw=ch.pw,bw=Math.max(1,ch.bs*.6),y0=y(0);
      ctx.strokeStyle=hexA(ch.colors.text||'#888',.35);ctx.beginPath();ctx.moveTo(0,Math.round(y0)+.5);ctx.lineTo(pw,Math.round(y0)+.5);ctx.stroke();
      for(let i=a;i<=b;i++){const v=d.hist[i];if(v==null)continue;const p=d.hist[i-1]??v;ctx.fillStyle=v>=0?(v>=p?c.cUp:c.cUp2):(v<=p?c.cDn:c.cDn2);const yy=y(v);ctx.fillRect(ch.xOf(i)-bw/2,Math.min(yy,y0),bw,Math.max(1,Math.abs(yy-y0)))}
      for(const [arr,col] of [[d.m,c.cMacd],[d.sig,c.cSig]]){ctx.strokeStyle=col;ctx.lineWidth=1.3;ctx.beginPath();let st=false;for(let i=a;i<=b;i++){const v=arr[i];if(v==null)continue;const x=ch.xOf(i),yy=y(v);st?ctx.lineTo(x,yy):ctx.moveTo(x,yy);st=true}ctx.stroke()}}};
  function tag(ctx,ch,yy,txt,col){ctx.save();ctx.font='10px Inter,system-ui,sans-serif';const w=ch.axisW;ctx.fillStyle=col;ctx.fillRect(ch.pw,yy-8,w,16);ctx.fillStyle='#fff';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(txt,ch.pw+6,yy);ctx.restore()}
  // överlägg i huvudcharten
  const overlay={
    priceRange:null,
    under(ctx,ch){const C=getCfg();if(!ch.D)return;const [a,b]=ch.visibleRange(),last=ch.last();
      if(C.sd.on){const c=C.sd,Z=get('sd',{s:c.str,n:c.count,m:c.minAtr,b:c.broken},()=>zones(ch.D,{str:Math.max(2,c.str|0),count:Math.max(1,c.count|0),minAtr:+c.minAtr||0,broken:!!c.broken},last));
        ctx.font='10px Inter,system-ui,sans-serif';ctx.textBaseline='middle';
        for(const z of Z){const i1=z.i1??(last+Math.max(5,(ch.pw-ch.xOf(last))/ch.bs));if(i1<a-2||z.i0>b+2)continue;
          const x1=ch.xOf(z.i0)-ch.bs/2,x2=z.i1!=null?ch.xOf(z.i1):ch.pw,y1=ch.yOf(z.top),y2=ch.yOf(z.bot),col=z.side<0?c.cSup:c.cDem,al=(c.opacity/100)*(z.i1!=null?.45:1);
          ctx.fillStyle=hexA(col,al);ctx.fillRect(x1,y1,x2-x1,y2-y1);ctx.strokeStyle=hexA(col,z.i1!=null?.35:.8);ctx.lineWidth=1;ctx.strokeRect(Math.round(x1)+.5,Math.round(y1)+.5,Math.round(x2-x1),Math.round(y2-y1));
          if(c.labels&&x2-x1>70&&Math.abs(y2-y1)>11){ctx.fillStyle=hexA(col,.95);ctx.textAlign='right';ctx.fillText(z.side<0?'Supply':'Demand',x2-6,(y1+y2)/2)}}}
      if(C.liq.on){const c=C.liq,L=get('liq',{s:c.str,n:c.count,a:c.maxAge,w:c.swept},()=>liquidity(ch.D,{str:Math.max(2,c.str|0),count:Math.max(1,c.count|0),maxAge:Math.max(0,c.maxAge|0),swept:!!c.swept},last));
        const A=get('atr',{},()=>atr(ch.D,14)),aN=A[last]||0;
        for(const o of L){const end=o.i1??last;if(end<a-2&&o.i1!=null)continue;if(o.i0>b+2)continue;
          const col=o.side>0?c.cHigh:c.cLow,x1=ch.xOf(o.i0),x2=o.i1!=null?ch.xOf(o.i1):ch.pw,yy=Math.round(ch.yOf(o.p))+.5;
          if(c.channels&&o.i1==null){const k=last-o.i0,w=Math.min(8*aN,c.growth*k*aN*.004),y2=ch.yOf(o.p+o.side*w),xL=ch.xOf(last);
            const g=ctx.createLinearGradient(0,yy,0,y2);g.addColorStop(0,hexA(col,.22));g.addColorStop(1,hexA(col,0));
            ctx.fillStyle=g;ctx.beginPath();ctx.moveTo(x1,yy);ctx.lineTo(xL,y2);ctx.lineTo(x2,y2);ctx.lineTo(x2,yy);ctx.closePath();ctx.fill();
            ctx.strokeStyle=hexA(col,.5);ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x1,yy);ctx.lineTo(xL,y2);ctx.stroke()}
          ctx.strokeStyle=hexA(col,o.i1!=null?.45:.95);ctx.lineWidth=c.width;if(o.i1!=null)ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(x1,yy);ctx.lineTo(x2,yy);ctx.stroke();ctx.setLineDash([])}}
    }};
  return {panes:[rsiPane,macdPane],overlay};
}
window.Ind={DEF,merge,clone,ema,sma,rsi,macd,atr,pivots,liquidity,zones,make,hexA};
})();
