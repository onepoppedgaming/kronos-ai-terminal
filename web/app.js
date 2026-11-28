/* Kronos Forecast 3.0 – appen: chart, ritverktyg, AI, backtest, nyheter, demokonto, replay. */
(function(){
'use strict';
const $=id=>document.getElementById(id);
const el=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e};
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const fT=t=>{const d=window.KTZ?KTZ.zDate((typeof S!=='undefined'&&S.tz)||null,t):new Date(t);return window.KTZ?`${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`:`${pad(d.getHours())}:${pad(d.getMinutes())}`};
const fD=t=>new Date(t).toLocaleDateString('sv-SE',{weekday:'long',day:'numeric',month:'short'});
const fDs=t=>{try{return new Date(t).toLocaleDateString('sv-SE',{day:'numeric',month:'short',year:'2-digit',timeZone:(typeof S!=='undefined'&&S.tz)||undefined})}catch(e){return new Date(t).toLocaleDateString('sv-SE')}};
const money=(v,sign)=>(sign&&v>0?'+':'')+(v<0?'-':'')+'$'+Math.abs(Math.round(v)).toLocaleString('en-US');
const pct=(a,n)=>n?Math.round(a/n*100)+'%':'–';
const fmtSec=s=>s==null?'–':s<60?`${Math.round(s)} s`:s<3600?`${Math.floor(s/60)} min ${Math.round(s%60)} s`:`${Math.floor(s/3600)} h ${Math.round(s%3600/60)} min`;
const SYMS={XAUUSD:{name:'XAUUSD',label:'Guld',full:'XAUUSD · Guld (GC-terminen)'},NQ:{name:'NQ',label:'Nasdaq 100',full:'NQ · Nasdaq 100-terminen'},ES:{name:'ES',label:'S&P 500',full:'ES · S&P 500-terminen'}};
const DEF_WL=[
  {name:'Metaller',open:true,items:[['Y:SI=F','SI1!','Silver-terminen'],['Y:SIL=F','SIL1!','Micro silver'],['XAUUSD','XAUUSD','Guld (GC + Binance)'],['BF:XAUUSDT','XAUUSDT','Guld spot (Binance)'],['Y:GC=F','GC1!','Guld-terminen'],['Y:MGC=F','MGC1!','Micro guld']]},
  {name:'Trading',open:true,items:[['Y:DX-Y.NYB','DXY','Dollarindex'],['Y:MNQ=F','MNQ1!','Micro Nasdaq 100'],['NQ','NQ1!','Nasdaq 100-terminen'],['ES','ES1!','S&P 500-terminen'],['Y:MES=F','MES1!','Micro S&P 500'],['Y:^TNX','US10Y','USA 10-årig ränta']]},
  {name:'Forex',open:true,items:[['Y:GBPUSD=X','GBPUSD','Pund/dollar'],['Y:EURUSD=X','EURUSD','Euro/dollar'],['Y:AUDUSD=X','AUDUSD','Aussie/dollar']]},
  {name:'Aktier',open:true,items:[['Y:NVDA','NVDA','NVIDIA'],['Y:AMZN','AMZN','Amazon'],['Y:AMD','AMD','AMD'],['Y:ABB.ST','ABB','ABB'],['Y:QUBT','QUBT','Quantum Computing'],['Y:VOLV-B.ST','VOLV_B','Volvo B'],['Y:SAAB-B.ST','SAAB_B','Saab B'],['Y:INVE-B.ST','INVE_B','Investor B'],['Y:SECU-B.ST','SECU_B','Securitas B'],['Y:SEB-A.ST','SEB_A','SEB A']]},
  {name:'Krypto',open:true,items:[['B:BTCUSDT','BTCUSD','Bitcoin'],['B:XRPUSDT','XRPUSD','XRP']]},
  {name:'Marknader',open:true,items:[['Y:^OMX','OMXS30','OMX Stockholm 30'],['Y:DX-Y.NYB','USDX','Dollarindex']]},
].map(s=>({name:s.name,open:s.open,items:s.items.map(([id,label,name])=>({id,label,name}))}));
const WL_COLS=[['last','Senast'],['chg','Förändring'],['pct','Förändring %'],['high','Dagens högsta'],['low','Dagens lägsta'],['vol','Volym']];
function wlFind(id){for(const sec of (S.wl||[]))for(const it of sec.items)if(it.id===id)return it;return (S.symNames||{})[id]||null}
function symInfo(id){if(SYMS[id])return SYMS[id];const it=wlFind(id),label=it?it.label:String(id).split(':').pop(),name=it?it.name:(String(id).startsWith('B')?'Binance':'Yahoo');return {name:label,label:name,full:`${label} · ${name}`}}
const srcOf=id=>/^BF?:/.test(id)?'Binance':DEMO?'förhandsvisning':'Yahoo';
const dispC=c=>String(c||'').split(':').pop();
const decFor=p=>!p||!isFinite(p)?2:Math.abs(p)<2?5:Math.abs(p)<20?3:2;
const TFS=[['1m','1m'],['2m','2m'],['3m','3m'],['4m','4m'],['5m','5m'],['15m','15m'],['30m','30m'],['1h','1h'],['2h','2h'],['4h','4h'],['1d','D'],['1w','W']];
// tidsram -> minuter, för både fasta och egna tidsramar (t.ex. 7m, 45m, 3h, 2d)
const parseTf=tf=>{const m=/^(\d{1,4})(m|h|d|w)$/.exec(String(tf||''));if(!m)return null;const n=+m[1],u=m[2],lim={m:1440,h:24,d:7,w:1}[u];return n>=1&&n<=lim?n*{m:1,h:60,d:1440,w:10080}[u]:null};
const STEP=new Proxy({},{get:(_,k)=>parseTf(k)});
const tfLabel=tf=>(TFS.find(x=>x[0]===tf)||[0,tf])[1];
const BT_N=[10,20,30,40,50,60,70,80,90,100,150,200];
const IMP={High:{c:'#f23645',n:'Röd'},Medium:{c:'#ff9800',n:'Orange'},Low:{c:'#ffeb3b',n:'Gul'},Holiday:{c:'#787b86',n:'Helgdag'}};
const H=24;

/* ---------- inställningar ---------- */
const DEF={wl:null,wlCols:{last:true,chg:true,pct:true,high:false,low:false,vol:false},symNames:{},symbol:'NQ',tf:'1h',type:'candles',theme:'dark',colors:null,emas:{9:false,21:false,50:false,200:false},ind:null,legend:null,tz:null,favPos:null,chartOpt:null,chartFavs:[],volume:true,sessions:false,grid:true,
  newsLines:true,showBase:true,btMarks:true,favs:['trend','hline','hray','rect','fib','long','short','text'],panel:'watch',bottom:true,
  model:'Kronos-mini',samples:20,context:512,btN:20,news:{usd:true,High:true,Medium:true,Low:true},autoForecast:false};
let S=JSON.parse(JSON.stringify(DEF));
let DEMO=false,INFO={},SERIES=null,FC=null,BT=null,btSel=null,NEWS=[],QUOTES={},running=false,btJob=null,warned=new Set();
let replay=null; // {idx,playing,timer,picking}

/* ---------- serveranrop, med förhandsvisning som reserv ---------- */
async function api(path,opt){const r=await fetch(path,{cache:'no-store',...opt});const j=await r.json();if(!r.ok||j.error)throw new Error(j.error||('fel '+r.status));return j}
async function job(id,onProg){for(;;){await sleep(900);const j=await api('/api/job?id='+encodeURIComponent(id)+'&partial=1');if(onProg)onProg(j);if(j.status==='done'||j.status==='cancelled')return j.result;if(j.status==='error')throw new Error(j.error||'fel')}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function loadState(key){if(DEMO){try{return JSON.parse(localStorage.getItem('kf3-'+key)||'null')}catch(e){return null}}try{return (await api('/api/state?key='+key)).value}catch(e){try{return JSON.parse(localStorage.getItem('kf3-'+key)||'null')}catch(x){return null}}}
const saveTimers={},pendingSave={};
function flushSaves(){for(const k of Object.keys(pendingSave)){const body=JSON.stringify(pendingSave[k]);delete pendingSave[k];clearTimeout(saveTimers[k]);try{localStorage.setItem('kf3-'+k,body)}catch(e){}if(!DEMO&&body.length<60000){try{fetch('/api/state?key='+k,{method:'POST',headers:{'Content-Type':'application/json'},body,keepalive:true})}catch(e){}}}}
addEventListener('pagehide',flushSaves);addEventListener('beforeunload',flushSaves);
function saveState(key,val){pendingSave[key]=val;clearTimeout(saveTimers[key]);saveTimers[key]=setTimeout(async()=>{delete pendingSave[key];const body=JSON.stringify(val);try{localStorage.setItem('kf3-'+key,body)}catch(e){}if(!DEMO){try{await api('/api/state?key='+key,{method:'POST',headers:{'Content-Type':'application/json'},body})}catch(e){}}},600)}

/* förhandsvisning: påhittad data i webbläsaren */
const Demo={
  rng(seed){return()=>{seed=(seed*1664525+1013904223)%4294967296;return seed/4294967296}},
  g(r){let u=0,v=0;while(!u)u=r();while(!v)v=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)},
  cache:{},
  series(sym,tf){const k=sym+tf;if(this.cache[k])return this.cache[k];
    const r=this.rng(sym.length*997+STEP[tf]*13),step=STEP[tf]*60000,n={'5m':6000,'15m':4000,'30m':2800,'1h':6000,'2h':4000,'4h':3000,'1d':3000,'1w':900}[tf]||3000;
    const now=Math.floor(Date.now()/step)*step;let p={XAUUSD:3500,NQ:24000,ES:6900}[sym]||(20+[...String(sym)].reduce((a,c)=>a+c.charCodeAt(0),0)%400);const D={t:[],o:[],h:[],l:[],c:[],v:[],step_ms:step};
    const vol=.0032*Math.sqrt(STEP[tf]/60);
    for(let i=0;i<n;i++){const o=p;p=p*Math.exp(.00002+this.g(r)*vol);D.t.push(now-(n-1-i)*step);D.o.push(o);D.c.push(p);D.h.push(Math.max(o,p)*(1+Math.abs(this.g(r))*vol/3));D.l.push(Math.min(o,p)*(1-Math.abs(this.g(r))*vol/3));D.v.push(500+Math.floor(r()*4000))}
    return this.cache[k]=D},
  forecast(sym,tf,endIdx,samples){const D=this.series(sym,tf),end=endIdx??D.t.length-1,r=this.rng(end*7+samples),closes=D.c.slice(Math.max(0,end-240),end),p0=closes[closes.length-1];
    const rets=[];for(let i=1;i<closes.length;i++)rets.push(Math.log(closes[i]/closes[i-1]));
    const futReal=end+H<=D.t.length&&endIdx!=null?D.c[end-1+H]:null,drift=futReal?Math.log(futReal/p0)/H*.3:0;
    const mk=(d,rr)=>Array.from({length:samples},()=>{let p=p0;return Array.from({length:H},()=>p*=Math.exp(rets[Math.floor(rr()*rets.length)]+d))});
    const paths=mk(drift,r),base=mk(0,this.rng(end));const times=Array.from({length:H},(_,k)=>end-1+k+1<D.t.length?D.t[end+k]:D.t[end-1]+(k+1)*D.step_ms);
    const sm=(ps,real)=>{const f=ps.map(a=>a[H-1]).sort((a,b)=>a-b),n=f.length,q=x=>f[Math.floor(x*(n-1))];const s={med:q(.5),p10:q(.1),p90:q(.9),up:f.filter(x=>x>p0).length,n,width:(q(.9)-q(.1))/p0*100};if(real!=null){s.hit=real>=s.p10&&real<=s.p90;s.dir=(s.med>p0)===(real>p0);s.move=(real-p0)/p0*100}return s};
    return {symbol:sym,interval:tf,step_ms:D.step_ms,model:'förhandsvisning',samples,context:Math.min(512,end),elapsed:.4,t0:D.t[end-1],p0,end,paths,base,times,k:sm(paths,futReal),b:sm(base,futReal),real:futReal}},
  news(){const now=Math.floor(Date.now()/3600000)*3600000,L=[['Non-Farm Employment Change','High'],['CPI m/m','High'],['FOMC Member Speaks','Medium'],['Unemployment Claims','Medium'],['Crude Oil Inventories','Low'],['Building Permits','Low'],['Federal Funds Rate','High'],['ISM Manufacturing PMI','Medium']];
    const out=[];let i=0;for(let k=-160;k<60;k+=7){const [n,im]=L[i++%L.length];out.push({t:now+k*3600000,title:n+' (exempel)',country:'USD',impact:im,forecast:'0.3%',previous:'0.2%'})}
    out.push({t:Date.now()+9*60000,title:'Core PCE Price Index m/m (exempel)',country:'USD',impact:'High',forecast:'0.2%',previous:'0.3%'});return out.sort((a,b)=>a.t-b.t)},
};
async function getCandles(sym,tf,since){if(DEMO){const D=Demo.series(sym,tf);return {...D,t:[...D.t],o:[...D.o],h:[...D.h],l:[...D.l],c:[...D.c],v:[...D.v],symbol:sym,interval:tf}}
  return api(`/api/candles?symbol=${sym}&interval=${tf}`+(since?`&since=${since}`:''))}
async function getQuotes(){if(DEMO){const out=[];for(const s of Object.keys(SYMS)){const D=Demo.series(s,'1d'),last=D.c[D.c.length-1],prev=D.c[D.c.length-2];out.push({symbol:s,last,prev,chg:last-prev,pct:(last-prev)/prev*100})}return out}
  return (await api('/api/quotes')).quotes}

/* ---------- chart, ritningar, demokonto ---------- */
const chart=new KChart($('chart'));
const paper=new Paper();
// replay-start och handelslinjer måste gå före ritverktygen
chart.on('down',a=>{if(replay&&replay.picking&&a.x<chart.pw&&a.y<chart.ph){const i=Math.round(chart.iOf(a.x));startReplayAt(i);return true}return false});
const tradeOverlay=makeTradeOverlay();
const draw=new Drawings(chart,{
  onTool:t=>{renderTools();if(t==='path'||t==='polyline')toast('Klicka för varje led. Avsluta med dubbelklick, Enter eller klick på sista punkten.')},onSelect:d=>renderSelTool(d),
  askText:(v,cb)=>askArea('Text','',v,cb),editLabel:d=>openDrawSettings(d,'text'),pointValue:()=>{const c=paper.state.ai.contract[S.symbol]||(paper.contractsFor(S.symbol)[0]);return Paper.SPECS[c]?Paper.SPECS[c].pv:1},
});
draw.onChange=all=>saveState('ritningar',all);
paper.onChange=st=>{saveState('konto',st);renderAccount();renderBottom();if(S.panel==='demo')renderPanel();chart.invalidate()};
paper.onFill=f=>{if(f.type==='out')toast(`${f.reason}: ${money(f.pnl,true)}`,f.pnl>=0?'ok':'err');else toast(`${f.ord.side>0?'Köpt':'Sålt'} ${f.ord.qty} ${dispC(f.ord.contract)} @ ${chart.fmtP(f.price)}`,'ok')};
chart.overlays.push(makeNewsOverlay(),makeForecastOverlay(),makeBtOverlay());
chart.on('cross',i=>updateLegend(i));

/* ---------- vänster verktygsrad + favoriter ---------- */
let flyout=null;
function renderTools(){
  const T=$('tools');T.textContent='';const D=Drawings;
  for(const g of D.GROUPS){
    const cur=g.tools.includes(draw.tool)?draw.tool:(g.last||g.tools[0]);g.last=cur;
    const b=el('button','tool'+(g.tools.includes(draw.tool)?' on':''));b.innerHTML=D.ICONS[cur]+(g.tools.length>1?'<span class="more"></span>':'');b.title=D.TOOLS[cur].n;
    b.onclick=e=>{if(g.tools.length>1&&(e.offsetX>30||g.tools.includes(draw.tool)&&draw.tool===cur&&false))openFly(g,b);else draw.setTool(cur)};
    b.oncontextmenu=e=>{e.preventDefault();openFly(g,b)};
    let pt;b.onpointerdown=()=>{pt=setTimeout(()=>openFly(g,b),450)};b.onpointerup=b.onpointerleave=()=>clearTimeout(pt);
    if(g.tools.length>1){const m=el('button','tool');m.style.cssText='width:40px;height:14px;margin-top:-4px';m.innerHTML='<span style="font-size:9px;color:#787b86">▾</span>';m.title='Fler verktyg';m.onclick=()=>openFly(g,b);T.append(b,m)}else T.append(b);
    if(g.id==='cursor'||g.id==='proj')T.append(el('hr'));
  }
  const tg=(ico,title,on,fn)=>{const b=el('button','tool'+(on?' on':''));b.innerHTML=D.ICONS[ico];b.title=title;b.onclick=fn;T.append(b)};
  tg('magnet','Magnet – fäster mot öppning/högsta/lägsta/stängning',draw.magnet,()=>{draw.magnet=!draw.magnet;renderTools()});
  tg('stay','Stanna i ritläge efter varje ritning',draw.stay,()=>{draw.stay=!draw.stay;renderTools()});
  tg('lock','Lås alla ritningar',draw.locked,()=>{draw.locked=!draw.locked;renderTools()});
  tg('eye','Dölj alla ritningar',draw.hidden,()=>{draw.hidden=!draw.hidden;chart.invalidate();renderTools()});
  tg('trash','Ta bort alla ritningar på den här marknaden',false,()=>{if(draw.list.length)confirmBox('Ta bort alla ritningar?',`Alla ${draw.list.length} ritningar på ${S.symbol} tas bort. Du kan ångra med Ctrl+Z.`,()=>draw.clearAll())});
  // favoritrad
  const F=$('favbar');F.textContent='';
  const favs=S.favs.filter(t=>D.TOOLS[t]);
  if(favs.length){const g=el('div','fgrip','⋮⋮');g.title='Dra för att flytta raden (dubbelklick = tillbaka)';F.append(g);favDragBar(g,F)}
  favs.forEach((t,k)=>{const b=el('button','tool'+(draw.tool===t?' on':''));b.innerHTML=D.ICONS[t];b.title=D.TOOLS[t].n+' – dra för att byta plats, högerklicka för fler val';b.dataset.t=t;
    b.onclick=()=>{if(b._dragged){b._dragged=false;return}draw.setTool(draw.tool===t?'cursor':t)};
    b.oncontextmenu=e=>{e.preventDefault();e.stopPropagation();const mv=d=>{const a=S.favs.filter(x=>D.TOOLS[x]),i=a.indexOf(t),j=i+d;if(j<0||j>=a.length)return;[a[i],a[j]]=[a[j],a[i]];S.favs=a;saveS();renderTools()};
      menu(b,[{head:D.TOOLS[t].n},{label:'Flytta till vänster',dis:k===0,fn:()=>mv(-1)},{label:'Flytta till höger',dis:k===favs.length-1,fn:()=>mv(1)},{label:'Ta bort från favoriter',fn:()=>{S.favs=S.favs.filter(x=>x!==t);saveS();renderTools()}},{sep:true},{label:'Flytta tillbaka raden till standardplatsen',fn:()=>{S.favPos=null;saveS();placeFavbar()}}])};
    favDragTool(b,F);F.append(b)});
  placeFavbar();
}
function placeFavbar(){const F=$('favbar'),W=$('chartwrap');if(!F||!W)return;const P=S.favPos;
  if(!P){F.style.left='';F.style.top='';F.style.right='';F.style.bottom='';F.classList.remove('moved');return}
  const fw=F.offsetWidth||200,fh=F.offsetHeight||38,ww=W.clientWidth,wh=W.clientHeight;
  const x=Math.max(0,Math.min(ww-fw,P.x*ww)),y=Math.max(0,Math.min(wh-fh,P.y*wh));
  F.classList.add('moved');F.style.left=x+'px';F.style.top=y+'px';F.style.right='auto';F.style.bottom='auto'}
window.addEventListener("resize",()=>placeFavbar());try{new ResizeObserver(()=>placeFavbar()).observe(document.getElementById("chartwrap"))}catch(e){}
function favDragBar(g,F){let st=null;
  g.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();g.setPointerCapture(e.pointerId);const W=$('chartwrap').getBoundingClientRect(),f=F.getBoundingClientRect();st={dx:e.clientX-f.left,dy:e.clientY-f.top,W};F.classList.add('dragging')});
  g.addEventListener('pointermove',e=>{if(!st)return;const ww=st.W.width,wh=st.W.height,x=e.clientX-st.W.left-st.dx,y=e.clientY-st.W.top-st.dy;S.favPos={x:Math.max(0,Math.min(ww-F.offsetWidth,x))/ww,y:Math.max(0,Math.min(wh-F.offsetHeight,y))/wh};placeFavbar()});
  const end=()=>{if(!st)return;st=null;F.classList.remove('dragging');saveS()};g.addEventListener('pointerup',end);g.addEventListener('pointercancel',end);
  g.addEventListener('dblclick',()=>{S.favPos=null;saveS();placeFavbar()})}
function favDragTool(b,F){
  b.addEventListener('pointerdown',e=>{if(e.button!==0)return;const st={x:e.clientX,y:e.clientY,on:false};
    const move=ev=>{if(!st.on){if(Math.hypot(ev.clientX-st.x,ev.clientY-st.y)<6)return;st.on=true;b.classList.add('dragging');document.body.classList.add('resizing')}
      ev.preventDefault();const bs=[...F.querySelectorAll('.tool')].filter(o=>o!==b);const vert=F.offsetHeight>F.offsetWidth*1.5;let target=null;
      for(const o of bs){const r=o.getBoundingClientRect();const mid=vert?r.top+r.height/2:r.left+r.width/2;if((vert?ev.clientY:ev.clientX)<mid){target=o;break}}
      if(target){if(target!==b.nextSibling)F.insertBefore(b,target)}else if(F.lastChild!==b)F.append(b)};
    const up=()=>{document.removeEventListener('pointermove',move);document.removeEventListener('pointerup',up);document.removeEventListener('pointercancel',up);
      if(!st.on)return;b.classList.remove('dragging');document.body.classList.remove('resizing');b._dragged=true;setTimeout(()=>b._dragged=false,60);
      const order=[...F.querySelectorAll('.tool')].map(x=>x.dataset.t);S.favs=[...order,...S.favs.filter(x=>!order.includes(x))];saveS();toast('Ordningen på favoriterna sparad')};
    document.addEventListener('pointermove',move);document.addEventListener('pointerup',up);document.addEventListener('pointercancel',up)})}
function openFly(g,anchor){
  closeFly();const D=Drawings,f=el('div','flyout');const r=anchor.getBoundingClientRect();
  for(const t of g.tools){const row=el('button','fi');row.innerHTML=D.ICONS[t];row.append(el('span','fn',D.TOOLS[t].n));row.append(el('span','k',D.TOOLS[t].key||''));
    const st=el('span','st'+(S.favs.includes(t)?' on':''),S.favs.includes(t)?'★':'☆');st.title='Favorit';st.onclick=e=>{e.stopPropagation();S.favs=S.favs.includes(t)?S.favs.filter(x=>x!==t):[...S.favs,t];saveS();renderTools();openFly(g,anchor)};
    row.append(st);row.onclick=()=>{g.last=t;draw.setTool(t);closeFly()};f.append(row)}
  document.body.append(f);const fw=f.offsetWidth,fh=f.offsetHeight;
  if(innerWidth<=760){f.style.left=Math.max(4,Math.min(innerWidth-fw-4,r.left))+'px';f.style.top=Math.max(4,r.top-fh-6)+'px'}else{f.style.left=(r.right+6)+'px';f.style.top=Math.max(4,Math.min(innerHeight-fh-4,r.top))+'px'}
  flyout=f;setTimeout(()=>document.addEventListener('pointerdown',flyClose),0);
}
function flyClose(e){if(flyout&&!flyout.contains(e.target))closeFly()}
function closeFly(){if(flyout){flyout.remove();flyout=null}document.removeEventListener('pointerdown',flyClose)}

/* vald ritning: liten verktygsrad */
function renderSelTool(d){
  const B=$('selTool');if(!d){B.hidden=true;return}B.hidden=false;B.textContent='';
  const col=cpick(()=>d.style.color,v=>{d.style.color=v;draw.defaults.color=v;draw.c.invalidate();clearTimeout(col._t);col._t=setTimeout(()=>draw.onChange(draw.all),300)},'Färg och genomskinlighet');B.append(col);
  const w=el('select');w.title='Linjetjocklek';for(const v of [1,2,3,4])w.append(new Option(v+' px',v));w.value=d.style.width||1;w.onchange=()=>{d.style.width=+w.value;draw.changed()};B.append(w);
  const ds=el('select');ds.title='Linjestil';[['0','───'],['1','- - -'],['2','— —']].forEach(([v,t])=>ds.append(new Option(t,v)));ds.value=String(d.style.dash||0);ds.onchange=()=>{d.style.dash=+ds.value;draw.changed()};B.append(ds);
  if(d.type==='text'||d.type==='callout'){const e=el('button','','✎ Text');e.onclick=()=>draw.editText(d);B.append(e)}
  else{const e=el('button','',d.style.label?'✎ Text':'T+ Text');e.title='Skriv text på ritningen (eller dubbelklicka på den)';e.onclick=()=>openDrawSettings(d,'text');B.append(e)}
  const gs=el('button','','⚙');gs.title='Inställningar för ritningen: färger, linje, text';gs.onclick=()=>openDrawSettings(d,'style');B.append(gs);
  if(d.type==='long'||d.type==='short'){
    const cs=paper.contractsFor(S.symbol),sel=el('select');sel.title='Kontrakt';cs.forEach(c=>sel.append(new Option(c,c)));sel.value=d.style.contract||paper.state.ai.contract[S.symbol]||(cs[1]||cs[0]);sel.onchange=()=>{d.style.contract=sel.value;draw.changed()};
    const q=el('input');q.type='number';q.min=1;q.value=d.style.contracts||1;q.style.cssText='width:56px;height:30px;background:#2a2e39;border:0;border-radius:4px;padding:0 6px';q.title='Antal kontrakt';q.onchange=()=>{d.style.contracts=Math.max(1,+q.value||1);draw.changed()};
    const o=el('button','','➜ Lägg som order');o.style.color='#26a69a';o.onclick=()=>positionToOrder(d,sel.value);B.append(sel,q,o)}
  const lk=el('button','',d.locked?'🔒':'🔓');lk.title='Lås';lk.onclick=()=>{d.locked=!d.locked;draw.changed();renderSelTool(d)};
  const cl=el('button','','⧉');cl.title='Klona';cl.onclick=()=>{const n=JSON.parse(JSON.stringify(d));n.id=Math.random().toString(36).slice(2);const dt=chart.step*5;n.pts=n.pts.map(p=>({t:p.t+dt,p:p.p}));draw.snapshot();draw.list.push(n);draw.select(n);draw.changed()};
  const del=el('button','','🗑');del.title='Ta bort (Delete)';del.onclick=()=>draw.remove(d);B.append(lk,cl,del);
}
function askArea(title,ph,val,cb){const M=$('modal'),B=$('mbox');B.textContent='';B.classList.remove('wide');B.append(el('h3','',title));const i=el('textarea','inp');i.rows=4;i.placeholder=ph||'Skriv här… (Enter = ny rad)';i.value=val||'';i.style.cssText='width:100%;resize:vertical;min-height:80px;font:inherit;padding:8px';B.append(i);
  const acts=el('div','acts');const ok=btn('OK','pri',()=>{M.hidden=true;cb(i.value)}),no=btn('Avbryt','',()=>{M.hidden=true;cb(null)});acts.append(no,ok);B.append(acts);M.hidden=false;setTimeout(()=>i.focus(),30);i.onkeydown=e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey))ok.click();if(e.key==='Escape')no.click()}}
const DCOLORS=['#2962ff','#089981','#f23645','#ff9800','#ffeb3b','#9c27b0','#00bcd4','#e91e63','#ffffff','#b2b5be','#787b86','#000000'];
function openDrawSettings(d,tab){const M=$('modal'),B=$('mbox');const before=JSON.stringify(d);let cur=tab||'style';
  const ch=()=>{draw.changed();renderSelTool(d)};
  const render=()=>{B.textContent='';B.classList.add('wide');const T=Drawings.TOOLS[d.type]||{n:d.type};
    const head=el('div','indhead');head.append(el('h3','',T.n));B.append(head);
    const tabs=el('div','dtabs');for(const [k,l] of [['style','Stil'],['text','Text'],['coords','Koordinater']]){const b=el('button',cur===k?'on':'',l);b.onclick=()=>{cur=k;render()};tabs.append(b)}B.append(tabs);
    const box=el('div','dbody');B.append(box);const s=d.style;
    const row=(label,...els)=>{const r=el('div','drow');r.append(el('span','dl',label));const g=el('div','dg');g.append(...els);r.append(g);box.append(r)};
    const sw=(get,set)=>cpick(get,v=>{set(v);ch()});
    const selx=(opts,v,set)=>{const x=el('select','inp');for(const [a,b] of opts)x.append(new Option(b,a));x.value=String(v);x.onchange=()=>{set(x.value);ch()};return x};
    const chk=(v,set)=>{const i=el('input');i.type='checkbox';i.checked=!!v;i.onchange=()=>{set(i.checked);ch()};return i};
    if(cur==='style'){
      row('Färg',sw(()=>s.color,v=>{s.color=v;draw.defaults.color=v}));
      if(!['text','arrowup','arrowdown','long','short'].includes(d.type)){row('Linje',selx([[1,'1 px'],[2,'2 px'],[3,'3 px'],[4,'4 px'],[6,'6 px']],s.width||1,v=>s.width=+v),selx([[0,'Heldragen'],[1,'Streckad'],[2,'Långa streck']],s.dash||0,v=>s.dash=+v))}
      if(['rect','ellipse','triangle'].includes(d.type)){row('Fyllning',chk(s.fill,v=>s.fill=v),sw(()=>s.fillColor||s.color,v=>s.fillColor=v),selx([[.05,'5 %'],[.1,'10 %'],[.15,'15 %'],[.25,'25 %'],[.4,'40 %'],[.6,'60 %']],s.fillA??.15,v=>s.fillA=+v))}
      if(d.type==='text'){row('Storlek',selx([[10,'10'],[12,'12'],[14,'14'],[18,'18'],[24,'24'],[32,'32']],s.size||14,v=>s.size=+v),chk(s.bold!==false,v=>s.bold=v),el('span','small','Fet'))}
      row('Lås',chk(d.locked,v=>d.locked=v),el('span','small','Kan inte flyttas av misstag'));
    }else if(cur==='text'){
      if(d.type==='text'||d.type==='callout'){const t=el('textarea','inp');t.rows=4;t.value=s.text||'';t.oninput=()=>{s.text=t.value;draw.c.invalidate()};t.onchange=ch;box.append(t);setTimeout(()=>t.focus(),30)}
      else{const t=el('textarea','inp');t.rows=3;t.placeholder='Skriv text som visas på ritningen…';t.value=s.label||'';t.oninput=()=>{s.label=t.value;draw.c.invalidate()};t.onchange=ch;box.append(t);setTimeout(()=>t.focus(),30);
        row('Textfärg',sw(()=>s.lcolor||s.color,v=>s.lcolor=v));
        row('Storlek',selx([[10,'10'],[11,'11'],[12,'12'],[14,'14'],[16,'16'],[20,'20'],[24,'24']],s.lsize||12,v=>s.lsize=+v),chk(s.lbold!==false,v=>s.lbold=v),el('span','small','Fet'));
        const posOpts=['hline','hray'].includes(d.type)?[['auto','Höger'],['center','Mitten'],['left','Vänster']]:['rect','ellipse','measure','pricerange','daterange','triangle'].includes(d.type)?[['auto','Uppe till vänster'],['center','Uppe i mitten'],['right','Uppe till höger'],['bottom','Nere']]:['trend','ray','extended','arrow'].includes(d.type)?[['auto','Längs linjen'],['flat','Rak']]:null;
        if(posOpts)row('Placering',selx(posOpts,s.lpos||'auto',v=>s.lpos=v));
        row('Bakgrund',chk(!!s.lbg,v=>{s.lbg=v?'#131722':null;render()}),...(s.lbg?[sw(()=>s.lbg,v=>s.lbg=v)]:[]))}
    }else{
      d.pts.forEach((q,k)=>{const p=el('input','inp');p.type='number';p.step='any';p.value=+q.p.toFixed(6);p.onchange=()=>{const v=+p.value;if(isFinite(v)){q.p=v;ch()}};
        row(`Punkt ${k+1} – pris`,p,el('span','small',fDs(q.t)+' '+fT(q.t)))});
      if(d.type==='long'||d.type==='short'){for(const [k,l] of [['tp','Take profit'],['sl','Stop loss']]){const p=el('input','inp');p.type='number';p.step='any';p.value=+(+s[k]).toFixed(6);p.onchange=()=>{const v=+p.value;if(isFinite(v)){s[k]=v;ch()}};row(l,p)}}
    }
    const foot=el('div','acts');foot.append(btn('Avbryt','',()=>{const o=JSON.parse(before);Object.assign(d,o);d.style=o.style;d.pts=o.pts;M.hidden=true;B.classList.remove('wide');draw.changed();renderSelTool(d)}),btn('OK','pri',()=>{M.hidden=true;B.classList.remove('wide');draw.changed()}));B.append(foot)};
  draw.select(d);render();M.hidden=false}
function positionToOrder(d,contract){
  const side=d.type==='long'?1:-1,entry=d.pts[0].p,p=paper.price(S.symbol);
  if(p==null)return toast('Inget pris än','err');
  const type=Math.abs(entry-p)/p<.0002?'market':((side>0)===(entry<p)?'limit':'stop');
  try{paper.place({contract,side,qty:d.style.contracts||1,type,price:type==='market'?null:entry,sl:d.style.sl,tp:d.style.tp,note:'från positionsverktyget'},nowT());toast(type==='market'?'Order fylld':'Order lagd ('+(type==='limit'?'limit':'stop')+')','ok')}catch(e){toast(e.message,'err')}
}

/* ---------- toppmeny ---------- */
function renderTop(){
  const T=$('tfs');T.textContent='';const list=[...TFS,...(S.customTfs||[]).filter(t=>!TFS.some(x=>x[0]===t)).map(t=>[t,t])];
  if(!list.some(x=>x[0]===S.tf))list.push([S.tf,S.tf]);
  for(const [k,l] of list){const b=el('button',S.tf===k?'on':'',l);b.onclick=()=>setTf(k);const custom=!TFS.some(x=>x[0]===k);
    if(custom){b.title='Egen tidsram – högerklicka för att ta bort';b.oncontextmenu=e=>{e.preventDefault();S.customTfs=(S.customTfs||[]).filter(x=>x!==k);if(S.tf===k)setTf('1h');saveS();renderTop()}}T.append(b)}
  const add=el('button','','+');add.title='Egen tidsram (t.ex. 7m, 10m, 45m, 3h, 6h, 2d)';add.onclick=()=>ask('Egen tidsram','t.ex. 7m, 10m, 45m, 3h, 6h, 12h eller 2d','',v=>{if(v==null)return;const t=String(v).trim().toLowerCase().replace(/\s+/g,'').replace(/min$/,'m');
    if(!parseTf(t)){toast('Skriv ett tal följt av m, h eller d – t.ex. 7m, 45m, 3h eller 2d (max 1440m, 24h, 7d)','err');return}
    S.customTfs=[...new Set([...(S.customTfs||[]),t])];saveS();setTf(t)});T.append(add);
  $('symName').textContent=S.symbol;
  const TYPES=[['candles','Candles'],['hollow','Ihåliga candles'],['bars','Staplar'],['heikin','Heikin Ashi'],['line','Linje'],['area','Yta']];
  dd('typeDd','▮▯<span class="lbl"> '+(TYPES.find(t=>t[0]===S.type)||TYPES[0])[1].split(' ')[0]+'</span>',()=>TYPES.map(([k,l])=>({label:l,on:S.type===k,fn:()=>{S.type=k;chart.setType(k);saveS();renderTop()}})),'Charttyp');
  dd('indDd','ƒx<span class="lbl"> Indikatorer</span>',()=>{const I=S.ind,t=(lab,get,set)=>({label:lab,on:get(),fn:()=>{set(!get());applyInd();saveS()},keep:true});
    return [{head:'Indikatorer (⚙ = ändra inställningar)'},
    ...I.ma.map((m,k)=>t(`${m.type} ${m.len}`,()=>m.on,v=>m.on=v)),
    t('Sessioner',()=>S.sessions,v=>S.sessions=v),t('RSI',()=>I.rsi.on,v=>I.rsi.on=v),t('MACD',()=>I.macd.on,v=>I.macd.on=v),
    t('Liquidity Channels',()=>I.liq.on,v=>I.liq.on=v),t('Supply & Demand',()=>I.sd.on,v=>I.sd.on=v),t('Volym',()=>S.volume,v=>S.volume=v),
    {label:'⚙ Inställningar för indikatorer…',fn:()=>openInd()},
    {head:'Visa'},
    {label:'Rutnät',on:S.grid,fn:()=>{S.grid=!S.grid;chart.showGrid=S.grid;chart.invalidate();saveS()},keep:true},
    {label:'Nyhetslinjer i charten',on:S.newsLines,fn:()=>{S.newsLines=!S.newsLines;chart.invalidate();saveS()},keep:true},
    {label:'Slumpmodell i prognosen',on:S.showBase,fn:()=>{S.showBase=!S.showBase;chart.invalidate();saveS()},keep:true},
    {label:'Backtest-markörer',on:S.btMarks,fn:()=>{S.btMarks=!S.btMarks;chart.invalidate();saveS()},keep:true}]},'Indikatorer');
  $('btnReplay').classList.toggle('on',!!replay);
}
function dd(id,label,items,title){const box=$(id);box.textContent='';const b=el('button','');b.innerHTML=label;b.title=title;b.onclick=()=>menu(b,items());box.append(b)}
function menu(anchor,items){
  const M=$('menu');M.textContent='';
  for(const it of items){if(it.head){M.append(el('div','mh',it.head));continue}
    if(it.sep){M.append(el('div','msep'));continue}
    const r=el('button','mi'+(it.sub?' hassub':'')+(it.dis?' dis':''));r.append(el('span','ck',it.on?'✓':''),el('span','',it.label));if(it.sub)r.append(el('span','sa','›'));if(it.hint)r.append(el('span','mhint',it.hint));
    r.onclick=()=>{if(it.dis)return;if(it.sub){menu(anchor,[{label:'‹ Tillbaka',back:true,fn:()=>menu(anchor,items),stay:true},{sep:true},...it.sub()]);return}it.fn();if(it.stay)return;if(it.keep){menu(anchor,items.map(x=>x.label===it.label?{...x,on:!x.on}:x))}else hideMenu()};M.append(r)}
  M.hidden=false;const r=anchor.getBoundingClientRect();M.style.left=Math.max(4,Math.min(innerWidth-M.offsetWidth-4,r.left))+'px';M.style.top=Math.max(4,Math.min(innerHeight-M.offsetHeight-4,r.bottom+4))+'px';
  setTimeout(()=>document.addEventListener('pointerdown',menuClose),0);
}
function menuClose(e){if(!$('menu').contains(e.target))hideMenu()}
function hideMenu(){$('menu').hidden=true;document.removeEventListener('pointerdown',menuClose)}
$('symBtn').onclick=()=>openSearch();
$('lgEye').onclick=e=>{e.stopPropagation();legendMenu(e.currentTarget)};
function applyEmas(){applyInd()}
const TZS=[[null,'Datorns tid'],['UTC','UTC'],['Europe/Stockholm','Stockholm'],['Europe/London','London'],['Europe/Berlin','Frankfurt / Berlin'],['Europe/Moscow','Moskva'],['America/New_York','New York'],['America/Chicago','Chicago'],['America/Los_Angeles','Los Angeles'],['America/Toronto','Toronto'],['America/Sao_Paulo','São Paulo'],['Asia/Dubai','Dubai'],['Asia/Kolkata','Mumbai'],['Asia/Singapore','Singapore'],['Asia/Hong_Kong','Hongkong'],['Asia/Shanghai','Shanghai'],['Asia/Tokyo','Tokyo'],['Australia/Sydney','Sydney'],['Pacific/Auckland','Auckland']];
function copyText(t,msg){const old=()=>{try{const a=document.createElement('textarea');a.value=t;a.style.position='fixed';a.style.opacity='0';document.body.append(a);a.select();const ok=document.execCommand('copy');a.remove();toast(ok?msg:'Kunde inte kopiera – priset är '+t)}catch(e){toast('Priset är '+t)}};
  try{if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(t).then(()=>toast(msg),old);else old()}catch(e){old()}}
function tzLabel(z){const o=KTZ.tzOff(z,Date.now())/3600000;const n=(TZS.find(x=>x[0]===z)||[z,z])[1];return `${n} (UTC${o>=0?'+':'−'}${Math.abs(o)%1?Math.abs(o).toFixed(1):Math.abs(o)})`}
function setTz(z){S.tz=z||null;chart.tz=S.tz;chart.invalidate();updateLegend(null);renderBottom&&renderBottom();if(S.panel)renderPanel();saveS();toast('Tidszon: '+tzLabel(S.tz))}
chart.canContext=()=>!draw.tool||draw.tool==='cursor';
const CTYPES=[['candles','Candles'],['hollow','Ihåliga candles'],['bars','Staplar'],['heikin','Heikin Ashi'],['line','Linje'],['area','Yta']];
chart.onContext=ev=>{
  const at={getBoundingClientRect:()=>({left:ev.clientX,bottom:ev.clientY-4})};const P=ev.price,fp=P!=null?chart.fmtP(P):null;
  const view=()=>{chart.auto=true;chart.pScale=1;chart.pShift=0;chart.goToEnd?chart.goToEnd():0;chart.invalidate()};
  const items=[];
  const hd=draw.hit?draw.hit({x:ev.x,y:ev.y}):null;if(hd&&hd.d){const d=hd.d;items.push({label:'Ta bort ritningen',hint:'Delete',fn:()=>{draw.remove(d);chart.invalidate()}});items.push({sep:true})}
  items.push({label:'Återställ chartvyn',hint:'dubbelklick',fn:view});
  if(fp){items.push({label:`Kopiera pris ${fp}`,fn:()=>copyText(String(+P.toFixed(chart.decimals||2)),'Kopierade '+fp)});
    items.push({label:`Horisontell linje vid ${fp}`,fn:()=>{draw.snapshot();draw.list.push({id:'h'+Date.now().toString(36),type:'hline',pts:[{t:ev.time,p:P}],style:draw.style('hline')});draw.changed();chart.invalidate()}});
    const cur=paper.price(S.symbol);if(cur){const below=P<cur;
      items.push({label:`${below?'Köp limit':'Köp stop'} @ ${fp}…`,fn:()=>{T.type=below?'limit':'stop';T.price=+P.toFixed(chart.decimals||2);openPanel('demo');toast('Kontrollera antal och tryck Köp i Demo-panelen')}});
      items.push({label:`${below?'Sälj stop':'Sälj limit'} @ ${fp}…`,fn:()=>{T.type=below?'stop':'limit';T.price=+P.toFixed(chart.decimals||2);openPanel('demo');toast('Kontrollera antal och tryck Sälj i Demo-panelen')}})}}
  items.push({label:'Kronos-prognos nu',hint:'P',fn:()=>runForecast()});
  if(!replay&&ev.time&&SERIES)items.push({label:'Starta replay härifrån',fn:()=>{enterReplay();setTimeout(()=>{const i=SERIES.t.findIndex(t=>t>=ev.time);startReplayAt(i<0?SERIES.t.length-2:i)},60)}});
  items.push({sep:true});
  items.push({label:'Charttyp',sub:()=>CTYPES.map(([k,l])=>({label:l,on:S.type===k,fn:()=>{S.type=k;chart.setType(k);saveS();renderTop()}}))});
  items.push({label:'Tidsram',sub:()=>[...TFS,...(S.customTfs||[]).map(t=>[t,tfLabel(t)])].map(([k,l])=>({label:l,on:S.tf===k,fn:()=>setTf(k)}))});
  items.push({label:'Tidszon',hint:(tzLabel(S.tz).match(/\(([^)]*)\)/)||[,''])[1],sub:()=>TZS.map(([z])=>({label:tzLabel(z),on:(S.tz||null)===z,fn:()=>setTz(z)}))});
  items.push({label:'Indikatorer…',fn:()=>openInd()});
  items.push({label:'Text i charten',sub:()=>LG_ITEMS.map(([k,l])=>({label:l,on:lg(k),fn:()=>{S.legend=Object.assign({},LG_DEF,S.legend||{});S.legend[k]=!lg(k);applyLegend();saveS()},keep:true}))});
  items.push({label:'Visa',sub:()=>[
    {label:'Volym',on:S.volume,fn:()=>{S.volume=!S.volume;applyInd();saveS()},keep:true},{label:'Rutnät',on:S.grid,fn:()=>{S.grid=!S.grid;chart.showGrid=S.grid;chart.invalidate();saveS()},keep:true},
    {label:'Sessioner',on:S.sessions,fn:()=>{S.sessions=!S.sessions;applyInd();saveS()},keep:true},{label:'Nyhetslinjer',on:S.newsLines,fn:()=>{S.newsLines=!S.newsLines;chart.invalidate();saveS()},keep:true},
    {label:'Backtest-markörer',on:S.btMarks,fn:()=>{S.btMarks=!S.btMarks;chart.invalidate();saveS()},keep:true}]});
  if(draw.list.length)items.push({label:`Ta bort alla ritningar (${draw.list.length})`,fn:()=>confirmBox('Ta bort alla ritningar?','Alla ritningar på '+S.symbol+' tas bort. Du kan ångra med Ctrl+Z.',()=>draw.clearAll())});
  items.push({sep:true});
  if((S.chartFavs||[]).length)items.push({label:'★ Färgfavoriter',sub:()=>S.chartFavs.map(f=>({label:f.name,fn:()=>{applyFav(f);toast('Favorit "'+f.name+'" används')}}))});
  items.push({label:'⚙ Inställningar för charten…',fn:()=>openChartSettings()});
  menu(at,items)};
/* ---------- färgväljare med genomskinlighet ---------- */
function splitCol(v){v=String(v||'#888888').trim();let m;
  if((m=/^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+))?\)/i.exec(v)))return {hex:'#'+[m[1],m[2],m[3]].map(x=>(+x).toString(16).padStart(2,'0')).join(''),a:m[4]==null?1:+m[4]};
  let h=v.replace('#','');if(h.length===3)h=h.split('').map(x=>x+x).join('');if(!/^[0-9a-f]{6}([0-9a-f]{2})?$/i.test(h))return {hex:'#888888',a:1};return {hex:'#'+h.slice(0,6).toLowerCase(),a:h.length===8?parseInt(h.slice(6),16)/255:1}}
function joinCol(hex,a){a=Math.max(0,Math.min(1,a));return a>=.995?hex:hex+Math.round(a*255).toString(16).padStart(2,'0')}
const CPAL=['#ffffff','#d1d4dc','#b2b5be','#9598a1','#787b86','#5d606b','#434651','#2a2e39','#131722','#000000',
  '#f23645','#ff9800','#ffeb3b','#4caf50','#089981','#00bcd4','#2962ff','#673ab7','#9c27b0','#e91e63',
  '#fccbcd','#ffe0b2','#fff9c4','#c8e6c9','#ace5dc','#b2ebf2','#bbd9fb','#d1c4e9','#e1bee7','#f8bbd0',
  '#b22833','#e65100','#f57f17','#1b5e20','#056656','#006064','#0c3299','#311b92','#4a148c','#880e4f'];
let cpopEl=null;function closeCpop(){if(cpopEl){cpopEl.remove();cpopEl=null;document.removeEventListener('pointerdown',cpopOut,true)}}
function cpopOut(e){if(cpopEl&&!cpopEl.contains(e.target)&&!e.target.closest('.cp'))closeCpop()}
function cpick(get,set,title){const w=el('button','cp');w.type='button';if(title)w.title=title;const fill=el('i');w.append(fill);
  const paint=()=>{const c=splitCol(get()),rg=`rgba(${parseInt(c.hex.slice(1,3),16)},${parseInt(c.hex.slice(3,5),16)},${parseInt(c.hex.slice(5,7),16)},${c.a})`;fill.style.background=c.a>=.995?c.hex:`linear-gradient(${rg},${rg}),repeating-conic-gradient(#9aa0aa 0 25%,#d8dce3 0 50%) 50%/8px 8px`};paint();
  w.onclick=e=>{e.preventDefault();e.stopPropagation();if(cpopEl&&cpopEl._for===w){closeCpop();return}closeCpop();const P=el('div','cpop');P._for=w;cpopEl=P;
    const grid=el('div','cpg');let c=splitCol(get());
    const apply=()=>{set(joinCol(c.hex,c.a));paint();pct.textContent=Math.round(c.a*100)+' %';rng.value=Math.round(c.a*100);nat.value=c.hex;rng.style.setProperty('--c',c.hex)};
    for(const col of CPAL){const b=el('button','');b.type='button';b.style.background=col;b.title=col;if(col===c.hex)b.classList.add('on');b.onclick=()=>{c.hex=col;grid.querySelectorAll('.on').forEach(x=>x.classList.remove('on'));b.classList.add('on');apply()};grid.append(b)}
    const own=el('label','cpown');const nat=el('input');nat.type='color';nat.value=c.hex;nat.oninput=()=>{c.hex=nat.value;apply()};own.append(nat,el('span','','+ Egen färg'));
    const op=el('div','cpop-op');op.append(el('span','','Genomskinlighet'));const rng=el('input');rng.type='range';rng.min=0;rng.max=100;rng.value=Math.round(c.a*100);rng.oninput=()=>{c.a=+rng.value/100;apply()};const pct=el('b','',Math.round(c.a*100)+' %');op.append(rng,pct);
    rng.style.setProperty('--c',c.hex);P.append(grid,own,op);document.body.append(P);
    const r=w.getBoundingClientRect(),pw=P.offsetWidth,ph=P.offsetHeight;P.style.left=Math.max(4,Math.min(innerWidth-pw-4,r.left))+'px';P.style.top=(r.bottom+6+ph>innerHeight?Math.max(4,r.top-ph-6):r.bottom+6)+'px';
    setTimeout(()=>document.addEventListener('pointerdown',cpopOut,true),0)};
  w._paint=paint;return w}

/* ---------- inställningar för charten (som TradingView) ---------- */
const CHART_OPT_DEF={body:true,border:true,wick:true,prevClose:false,gridV:true,gridH:true,bgType:'solid',crossStyle:'dash',crossWidth:1,watermark:'hidden',fontSize:11,precision:'auto',lastLine:true};
function applyChartOpt(){if(!S.chartOpt||typeof S.chartOpt!=='object')S.chartOpt={};for(const k in CHART_OPT_DEF)if(!(k in S.chartOpt))S.chartOpt[k]=CHART_OPT_DEF[k];chart.opt=S.chartOpt;chart.watermark=`${symInfo(S.symbol).name||S.symbol} · ${tfLabel(S.tf)}`;chart.invalidate()}
const CS_ICONS={symbol:'<svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M9 4v20M19 4v20"/><rect x="6" y="8" width="6" height="10" rx="1"/><rect x="16" y="11" width="6" height="8" rx="1"/></svg>',
  status:'<svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M5 7h18M5 12h14M5 17h18M5 22h10"/></svg>',
  scales:'<svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 4v18h18"/><path d="M3 7l3-3 3 3M21 19l3 3-3 3"/></svg>',
  canvas:'<svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M19 4l5 5L10 23H5v-5z"/><path d="M16 7l5 5"/></svg>',
  trading:'<svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M4 20l6-6 4 4 9-9"/><path d="M4 9c3 2 6 2 9 0s6-2 9 0" opacity=".6"/></svg>',
  fav:'<svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 4l3 6.5 7 .8-5.2 4.8 1.4 7L14 19.6 7.8 23l1.4-7L4 11.3l7-.8z"/></svg>'};
let csTab='symbol';
function chartSnapshot(){return JSON.parse(JSON.stringify({colors:S.colors,chartOpt:S.chartOpt,type:S.type,tz:S.tz,legend:S.legend,grid:S.grid,volume:S.volume,sessions:S.sessions,newsLines:S.newsLines,btMarks:S.btMarks,theme:S.theme}))}
function chartRestore(o,partial){for(const k of Object.keys(o)){if(partial&&['tz','legend','volume','sessions','newsLines','btMarks'].includes(k))continue;S[k]=o[k]}chart.setType(S.type);chart.tz=S.tz||null;chart.showGrid=S.grid;applyColors();applyChartOpt();applyInd();applyLegend();saveS();renderTop()}
function openChartSettings(tab){if(tab)csTab=tab;const M=$('modal'),B=$('mbox');const snap=chartSnapshot();applyChartOpt();
  const C=()=>chart.colors,setC=(k,v)=>{S.colors=Object.assign({},S.colors||{},{[k]:v});applyColors();saveS()},setO=(k,v)=>{S.chartOpt[k]=v;applyChartOpt();saveS()};
  const close=()=>{closeCpop();M.hidden=true;B.classList.remove('cset','wide')};
  const render=()=>{closeCpop();B.textContent='';B.classList.add('cset');B.classList.remove('wide');
    const hd=el('div','cs-head');hd.append(el('h3','','Inställningar'));const x=el('button','cs-x','✕');x.title='Stäng (ändringarna behålls)';x.onclick=close;hd.append(x);B.append(hd);
    const wrap=el('div','cs-wrap');const nav=el('div','cs-nav');const body=el('div','cs-body');wrap.append(nav,body);B.append(wrap);
    for(const [k,l] of [['symbol','Candles och data'],['status','Statusrad'],['scales','Skalor'],['canvas','Utseende'],['trading','Handel'],['fav','Favoriter']]){const b=el('button',csTab===k?'on':'');b.innerHTML=CS_ICONS[k]+`<span>${l}</span>`;b.title=l;b.onclick=()=>{csTab=k;render()};nav.append(b)}
    const H=t=>body.append(el('div','cs-h',t));
    const row=(label,...els)=>{const r=el('div','cs-row');const l=el('div','cs-l');if(typeof label==='string')l.append(el('span','',label));else l.append(...label);r.append(l);const g=el('div','cs-c');g.append(...els);r.append(g);body.append(r);return r};
    const cb=(v,fn)=>{const i=el('input','cs-cb');i.type='checkbox';i.checked=!!v;i.onchange=()=>fn(i.checked);return i};
    const lab=(v,fn,t)=>{const l=el('label','cs-lab');l.append(cb(v,fn),el('span','',t));return l};
    const sel=(opts,v,fn)=>{const x=el('select','cs-sel');for(const [a,b] of opts)x.append(new Option(b,a));x.value=String(v);x.onchange=()=>fn(x.value);return x};
    const pc=(k,t)=>cpick(()=>C()[k],v=>setC(k,v),t);
    if(csTab==='symbol'){H('Candles');row([lab(S.chartOpt.prevClose,v=>setO('prevClose',v),'Färga candles efter föregående stängning')]);
      row([lab(S.chartOpt.body,v=>setO('body',v),'Kropp')],pc('up','Upp'),pc('down','Ner'));
      row([lab(S.chartOpt.border,v=>setO('border',v),'Kanter')],pc('borderUp','Upp'),pc('borderDown','Ner'));
      row([lab(S.chartOpt.wick,v=>setO('wick',v),'Vekar')],pc('wickUp','Upp'),pc('wickDown','Ner'));
      row('Charttyp',sel(CTYPES,S.type,v=>{S.type=v;chart.setType(v);saveS();renderTop()}));
      row('Linje (linje-/ytdiagram)',pc('line'));
      const pr=el('div','chips');for(const [n,[u,d]] of Object.entries({'Grön/röd':['#26a69a','#ef5350'],'TradingView':['#089981','#f23645'],'Blå/röd':['#2962ff','#f23645'],'Vit/svart':['#ffffff','#000000'],'Ljusblå':['#5b9cf6','#1e3a8a'],'Ihålig':['#00000000','#ef5350']})){const b=el('button','chip',n);b.onclick=()=>{S.colors=Object.assign({},S.colors,{up:u,down:d,wickUp:u==='#00000000'?'#26a69a':u,wickDown:d,borderUp:u==='#00000000'?'#26a69a':u,borderDown:d});applyColors();saveS();render()};pr.append(b)}row('Snabbval',pr);
      H('Data');row('Decimaler',sel([['auto','Standard'],...[0,1,2,3,4,5,6,8].map(n=>[String(n),n?('0.'+'0'.repeat(n-1)+'1'):'1'])],S.chartOpt.precision,v=>setO('precision',v)));
      row('Tidszon',sel(TZS.map(([z])=>[z||'',tzLabel(z)]),S.tz||'',v=>setTz(v||null)))}
    else if(csTab==='status'){H('Text uppe till vänster');for(const [k,l] of LG_ITEMS.slice(0,8))row([lab(lg(k),v=>{S.legend=Object.assign({},LG_DEF,S.legend||{});S.legend[k]=v;applyLegend();saveS()},l)])}
    else if(csTab==='scales'){H('Skalor');row('Text',pc('text','Text på axlarna'),sel([10,11,12,13,14,16].map(n=>[String(n),String(n)]),S.chartOpt.fontSize,v=>setO('fontSize',+v)));
      row('Stark text (datum)',pc('textStrong'));row('Linjer',pc('axisLine'));row('Etikett på axeln',pc('tagBg','Bakgrund'),pc('tagText','Text'));
      row([lab(S.chartOpt.lastLine,v=>setO('lastLine',v),'Linje vid senaste pris')])}
    else if(csTab==='canvas'){H('Grundstil');
      const bgr=row('Bakgrund',sel([['solid','Enfärgad'],['gradient','Övertoning']],S.chartOpt.bgType,v=>{setO('bgType',v);render()}),pc('bg'));if(S.chartOpt.bgType==='gradient')bgr.querySelector('.cs-c').append(cpick(()=>C().bg2||C().bg,v=>setC('bg2',v),'Nedre färg'));
      row([lab(S.grid&&S.chartOpt.gridV,v=>{setO('gridV',v);S.grid=v||S.chartOpt.gridH;chart.showGrid=S.grid;saveS();chart.invalidate()},'Vertikala rutnätslinjer')],cpick(()=>C().gridV||C().grid,v=>setC('gridV',v)));
      row([lab(S.grid&&S.chartOpt.gridH,v=>{setO('gridH',v);S.grid=v||S.chartOpt.gridV;chart.showGrid=S.grid;saveS();chart.invalidate()},'Horisontella rutnätslinjer')],cpick(()=>C().gridH||C().grid,v=>setC('gridH',v)));
      row('Hårkors',pc('cross'),sel([['dash','- - - -'],['dot','· · · ·'],['solid','———']],S.chartOpt.crossStyle,v=>setO('crossStyle',v)),sel([['1','1 px'],['2','2 px']],S.chartOpt.crossWidth||1,v=>setO('crossWidth',+v)));
      row('Vattenmärke',sel([['hidden','Dolt'],['symbol','Symbol'],['full','Symbol och tidsram']],S.chartOpt.watermark,v=>setO('watermark',v)),cpick(()=>C().wm||'#80808020',v=>setC('wm',v)));
      H('Visa');row([lab(S.volume,v=>{S.volume=v;applyInd();saveS()},'Volym')],pc('volUp','Upp'),pc('volDown','Ner'));
      row([lab(S.sessions,v=>{S.sessions=v;applyInd();saveS()},'Sessioner')],btnS('Ändra tider och färger…',()=>{close();openInd('sessions')}));
      row([lab(S.newsLines,v=>{S.newsLines=v;chart.invalidate();saveS()},'Nyhetslinjer')]);
      const th=el('div','chips');th.append(Object.assign(el('button','chip','Mörkt tema'),{onclick:()=>{S.theme='dark';S.colors=null;applyColors();saveS();render()}}),Object.assign(el('button','chip','Ljust tema'),{onclick:()=>{S.theme='light';S.colors=null;applyColors();saveS();render()}}));row('Tema',th)}
    else if(csTab==='trading'){H('Handel i charten');row([lab(lg('posTags'),v=>{S.legend=Object.assign({},LG_DEF,S.legend||{});S.legend.posTags=v;applyLegend();saveS()},'Etiketter för positioner och order (SL / TP)')]);
      row([lab(lg('fcTags'),v=>{S.legend=Object.assign({},LG_DEF,S.legend||{});S.legend.fcTags=v;applyLegend();saveS()},'Prognosens prisetiketter (p90 / med / p10)')]);
      row([lab(S.btMarks,v=>{S.btMarks=v;chart.invalidate();saveS()},'Backtest-markörer')]);
      row([lab(S.showBase,v=>{S.showBase=v;chart.invalidate();saveS()},'Slumpmodell i prognosen')])}
    else if(csTab==='fav'){H('Sparade favoriter');const F=S.chartFavs||[];
      if(!F.length)body.append(el('div','small','Inga favoriter än. Ställ in färgerna som du vill ha dem och tryck "Spara nuvarande som favorit". Favoriterna når du också snabbt genom att högerklicka i charten.'));
      F.forEach((f,k)=>{const prev=el('span','cs-prev');for(const c of [f.colors&&f.colors.up||'#26a69a',f.colors&&f.colors.down||'#ef5350',f.colors&&f.colors.bg||'#131722']){const i=el('i');i.style.background=c;prev.append(i)}
        const use=btnS('Använd',()=>{applyFav(f);render();toast('Favorit "'+f.name+'" används')});const ren=btnS('Byt namn',()=>ask('Nytt namn','',f.name,v=>{if(v){f.name=v.slice(0,40);saveS();render()}}));const del=btnS('🗑',()=>{S.chartFavs.splice(k,1);saveS();render()});del.title='Ta bort';
        row([prev,el('b','',f.name)],use,ren,del)});
      const sv=btnS('★ Spara nuvarande som favorit',()=>saveFav(render));sv.classList.add('pri');body.append(el('div','cs-sp'),sv)}
    const ft=el('div','cs-foot');const more=el('button','cs-more','•••');more.title='Favoriter och mallar';
    more.onclick=()=>menu(more,[{head:'Favoriter'},{label:'★ Spara nuvarande som favorit…',fn:()=>saveFav(render)},...(S.chartFavs||[]).map(f=>({label:'Använd: '+f.name,fn:()=>{applyFav(f);render()}})),{sep:true},{label:'Återställ allt till standard',fn:()=>{S.colors=null;S.chartOpt=Object.assign({},CHART_OPT_DEF);S.type='candles';S.grid=true;chart.setType('candles');chart.showGrid=true;applyColors();applyChartOpt();saveS();renderTop();render()}}]);
    const cancel=el('button','cs-btn','Avbryt');cancel.onclick=()=>{chartRestore(snap);close()};const ok=el('button','cs-btn ok','OK');ok.onclick=()=>{saveS();close()};
    ft.append(more,el('div','grow'),cancel,ok);B.append(ft)};
  render();M.hidden=false}
function btnS(t,fn){const b=el('button','cs-sbtn',t);b.type='button';b.onclick=fn;return b}
function saveFav(after){ask('Spara favorit','Namn, t.ex. "Min blå"','Favorit '+((S.chartFavs||[]).length+1),v=>{if(!v){after&&after();return}S.chartFavs=S.chartFavs||[];const f={name:v.slice(0,40),colors:JSON.parse(JSON.stringify(S.colors||{})),opt:JSON.parse(JSON.stringify(S.chartOpt||{})),type:S.type,theme:S.theme};
  const i=S.chartFavs.findIndex(x=>x.name===f.name);if(i>=0)S.chartFavs[i]=f;else S.chartFavs.push(f);saveS();toast('Favorit sparad: '+f.name);after&&openChartSettings('fav')})}
function applyFav(f){S.theme=f.theme||S.theme;S.colors=JSON.parse(JSON.stringify(f.colors||{}));S.chartOpt=Object.assign({},CHART_OPT_DEF,f.opt||{});if(f.type){S.type=f.type;chart.setType(f.type)}applyColors();applyChartOpt();saveS();renderTop()}
const IND=Ind.make(chart,()=>S.ind);chart.panes=IND.panes;chart.overlays.push(IND.overlay);
let indFixed=null;
function fixInd(){if(S.ind&&S.ind===indFixed)return;const fresh=!S.ind;S.ind=Ind.merge(Ind.DEF,S.ind);if(fresh&&S.emas)S.ind.ma.forEach(m=>{if(S.emas[m.len])m.on=true});indFixed=S.ind}
function applyInd(){fixInd();const I=S.ind;
  chart.setEmas(I.ma.filter(m=>m.on&&m.len>0).map(m=>({len:+m.len,color:m.color,type:m.type,width:+m.width||1.3})));
  chart.sessionCfg=I.sessions;chart.showSessions=!!S.sessions;chart.showVolume=!!S.volume;chart.invalidate();renderIndLegend()}
function renderIndLegend(){const box=$('lgInd');if(!box)return;box.textContent='';const I=S.ind;if(!I)return;
  const rows=[];const ma=I.ma.filter(m=>m.on);if(ma.length)rows.push(['ma',ma.map(m=>`<span style="color:${esc(m.color)}">${esc(m.type)} ${+m.len}</span>`).join(' '),()=>ma.forEach(m=>m.on=false)]);
  if(S.sessions)rows.push(['sessions','Sessioner '+I.sessions.list.filter(x=>x.on).map(x=>`<span style="color:${esc(x.color)}">${esc(x.name)}</span>`).join(' '),()=>S.sessions=false]);
  if(I.liq.on)rows.push(['liq',`Liquidity Channels ${+I.liq.str}`,()=>I.liq.on=false]);
  if(I.sd.on)rows.push(['sd',`Supply &amp; Demand ${+I.sd.str}`,()=>I.sd.on=false]);
  if(I.rsi.on)rows.push(['rsi',`RSI ${+I.rsi.len}`,()=>I.rsi.on=false]);
  if(I.macd.on)rows.push(['macd',`MACD ${+I.macd.fast} ${+I.macd.slow} ${+I.macd.sig}`,()=>I.macd.on=false]);
  for(const [k,html,off] of rows){const r=el('div','lgi');const n=el('span','n');n.innerHTML=html;n.onclick=()=>openInd(k);
    const g=el('button','',"⚙");g.title='Inställningar';g.onclick=()=>openInd(k);const x=el('button','','✕');x.title='Ta bort från charten';x.onclick=()=>{off();applyInd();saveS()};r.append(n,g,x);box.append(r)}}
function openInd(focus){fixInd();const M=$('modal'),B=$('mbox');B.textContent='';B.classList.add('wide');const I=S.ind;
  const head=el('div','indhead');head.append(el('h3','','Indikatorer'),btn('Stäng','',()=>{M.hidden=true;B.classList.remove('wide')}));B.append(head);
  const ch=()=>{applyInd();saveS()};
  const row=(box,label,inp)=>{const r=el('label','ifr');r.append(el('span','',label),inp);box.append(r);return inp};
  const num=(box,label,o,k,min,max,step)=>{const i=el('input','inp');i.type='number';i.min=min;i.max=max;i.step=step||1;i.value=o[k];i.oninput=()=>{const v=+i.value;if(i.value===''||!isFinite(v))return;o[k]=Math.max(min,Math.min(max,v));ch()};return row(box,label,i)};
  const col=(box,label,o,k)=>row(box,label,cpick(()=>o[k],v=>{o[k]=v;ch()}));
  const chk=(box,label,o,k)=>{const i=el('input');i.type='checkbox';i.checked=!!o[k];i.onchange=()=>{o[k]=i.checked;ch()};return row(box,label,i)};
  const sel=(box,label,o,k,opts)=>{const i=el('select','inp');for(const [v,l] of opts){const op=el('option','',l);op.value=v;i.append(op)}i.value=o[k];i.onchange=()=>{o[k]=i.value;ch()};return row(box,label,i)};
  const sect=(key,title,getOn,setOn,desc,body,reset)=>{const w=el('div','isec'+(focus===key?' open':''));const h=el('div','ish');
    const cb=el('input');cb.type='checkbox';cb.checked=getOn();cb.onchange=()=>{setOn(cb.checked);ch()};cb.onclick=e=>e.stopPropagation();
    h.append(cb,el('b','',title),el('span','arr','⚙'));h.onclick=()=>w.classList.toggle('open');const bd=el('div','isb');if(desc)bd.append(el('div','small',desc));body(bd);
    if(reset){const r=btn('Återställ standard','',()=>{reset();ch();openInd(key)});r.style.marginTop='8px';bd.append(r)}w.append(h,bd);B.append(w);if(focus===key)setTimeout(()=>w.scrollIntoView({block:'nearest'}),30)};
  sect('ma','Glidande medel (EMA / SMA)',()=>I.ma.some(m=>m.on),v=>{if(v&&!I.ma.some(m=>m.on))I.ma[0].on=true;else if(!v)I.ma.forEach(m=>m.on=false)},'Bocka i de linjer du vill se. Ändra typ, längd, färg och tjocklek.',bd=>{
    I.ma.forEach((m,k)=>{const r=el('div','marow');const c=el('input');c.type='checkbox';c.checked=m.on;c.onchange=()=>{m.on=c.checked;ch()};
      const t=el('select','inp');for(const v of ['EMA','SMA']){const o=el('option','',v);o.value=v;t.append(o)}t.value=m.type;t.onchange=()=>{m.type=t.value;ch()};
      const n=el('input','inp');n.type='number';n.min=1;n.max=1000;n.value=m.len;n.oninput=()=>{const v=+n.value;if(v>=1&&v<=1000){m.len=Math.round(v);ch()}};
      const cl=cpick(()=>m.color,v=>{m.color=v;ch()});
      const wd=el('select','inp');for(const v of [1,1.3,2,3]){const o=el('option','',v+' px');o.value=v;wd.append(o)}wd.value=String(m.width);wd.onchange=()=>{m.width=+wd.value;ch()};
      const x=el('button','btn','✕');x.title='Ta bort linjen';x.onclick=()=>{I.ma.splice(k,1);ch();openInd('ma')};r.append(c,t,n,cl,wd,x);bd.append(r)});
    if(I.ma.length<8){const a=btn('+ Lägg till linje','',()=>{I.ma.push({on:true,type:'EMA',len:100,color:'#26c6da',width:1.3});ch();openInd('ma')});bd.append(a)}},()=>I.ma=Ind.clone(Ind.DEF.ma));
  sect('sessions','Sessioner',()=>!!S.sessions,v=>S.sessions=v,'Tiderna är i din egen tid (svensk tid). Visas på tidsramar upp till 1 timme.',bd=>{
    const ss=I.sessions;sel(bd,'Stil',ss,'style',[['band','Bakgrund över hela höjden'],['box','Ruta från sessionens high till low']]);chk(bd,'Visa namn',ss,'labels');chk(bd,'Linjer för sessionens high/low',ss,'hl');num(bd,'Genomskinlighet (%)',ss,'opacity',1,60);
    ss.list.forEach((x,k)=>{const r=el('div','marow');const c=el('input');c.type='checkbox';c.checked=x.on;c.onchange=()=>{x.on=c.checked;ch()};
      const n=el('input','inp');n.value=x.name;n.oninput=()=>{x.name=n.value.slice(0,20);ch()};
      const a=el('input','inp');a.type='time';a.value=x.start;a.onchange=()=>{if(a.value){x.start=a.value;ch()}};const b=el('input','inp');b.type='time';b.value=x.end;b.onchange=()=>{if(b.value){x.end=b.value;ch()}};
      const cl=cpick(()=>x.color,v=>{x.color=v;ch()});
      const del=el('button','btn','✕');del.onclick=()=>{ss.list.splice(k,1);ch();openInd('sessions')};r.append(c,n,a,el('span','small','–'),b,cl,del);bd.append(r)});
    if(ss.list.length<8)bd.append(btn('+ Lägg till session','',()=>{ss.list.push({on:true,name:'Egen',start:'08:00',end:'10:00',color:'#00bcd4'});ch();openInd('sessions')}))},()=>I.sessions=Ind.clone(Ind.DEF.sessions));
  sect('liq','Liquidity Channels',()=>I.liq.on,v=>I.liq.on=v,'Linjer vid stora toppar och bottnar som priset inte har nått igen (där stop-ordrar brukar ligga). Kanalen växer ju äldre nivån är. När priset går igenom en nivå räknas den som tagen.',bd=>{
    const c=I.liq;num(bd,'Styrka (candles åt varje håll)',c,'str',2,100);num(bd,'Kanalens tillväxt',c,'growth',0,50,.5);chk(bd,'Visa växande kanaler',c,'channels');num(bd,'Max antal nivåer per sida',c,'count',1,50);
    num(bd,'Dölj orörda nivåer äldre än (candles, 0 = aldrig)',c,'maxAge',0,100000);chk(bd,'Visa tagna nivåer (streckade)',c,'swept');col(bd,'Färg toppar (köparnas likviditet)',c,'cHigh');col(bd,'Färg bottnar (säljarnas likviditet)',c,'cLow');num(bd,'Linjetjocklek',c,'width',1,4)},()=>I.liq=Ind.clone(Ind.DEF.liq));
  sect('sd','Supply & Demand',()=>I.sd.on,v=>I.sd.on=v,'Zoner vid tydliga vändpunkter: supply (säljzon) vid toppar, demand (köpzon) vid bottnar. En zon är bruten när en candle stänger igenom den.',bd=>{
    const c=I.sd;num(bd,'Styrka (candles åt varje håll)',c,'str',2,100);num(bd,'Max antal zoner per sida',c,'count',1,30);num(bd,'Minsta zonhöjd (× ATR)',c,'minAtr',0,3,.05);
    chk(bd,'Visa brutna zoner',c,'broken');chk(bd,'Visa text i zonerna',c,'labels');col(bd,'Färg supply',c,'cSup');col(bd,'Färg demand',c,'cDem');num(bd,'Genomskinlighet (%)',c,'opacity',3,80)},()=>I.sd=Ind.clone(Ind.DEF.sd));
  sect('rsi','RSI',()=>I.rsi.on,v=>I.rsi.on=v,'Visas i ett eget fönster under charten. Över övre nivån = överköpt, under nedre = översålt.',bd=>{
    const c=I.rsi;num(bd,'Längd',c,'len',2,200);num(bd,'Övre nivå',c,'ob',50,100);num(bd,'Nedre nivå',c,'os',0,50);col(bd,'Färg',c,'color');chk(bd,'Färga överköpt/översålt',c,'fill');num(bd,'Fönsterhöjd (px)',c,'h',60,300,10)},()=>I.rsi=Ind.clone(Ind.DEF.rsi));
  sect('macd','MACD',()=>I.macd.on,v=>I.macd.on=v,'Visas i ett eget fönster under charten. Staplarna = skillnaden mellan MACD och signallinjen.',bd=>{
    const c=I.macd;num(bd,'Snabb längd',c,'fast',1,200);num(bd,'Långsam längd',c,'slow',2,400);num(bd,'Signallängd',c,'sig',1,100);col(bd,'MACD-linje',c,'cMacd');col(bd,'Signallinje',c,'cSig');
    col(bd,'Stapel upp (växer)',c,'cUp');col(bd,'Stapel upp (krymper)',c,'cUp2');col(bd,'Stapel ner (växer)',c,'cDn');col(bd,'Stapel ner (krymper)',c,'cDn2');num(bd,'Fönsterhöjd (px)',c,'h',60,300,10)},()=>I.macd=Ind.clone(Ind.DEF.macd));
  sect('vol','Volym',()=>!!S.volume,v=>S.volume=v,'Staplar längst ner i charten.',()=>{});
  M.hidden=false}

const UI_PRESETS={
  'TradingView mörk':{sep:'#0c0e15',bg:'#131722',bg2:'#1e222d',bg3:'#2a2e39',line:'#2a2e39',ink:'#d1d4dc',dim:'#787b86',blue:'#2962ff'},
  'Kolsvart':{sep:'#000000',bg:'#0a0a0a',bg2:'#151515',bg3:'#222222',line:'#262626',ink:'#e6e6e6',dim:'#8a8a8a',blue:'#2962ff'},
  'Blå natt':{sep:'#060b18',bg:'#0b1426',bg2:'#13203a',bg3:'#1d2d4f',line:'#1f3157',ink:'#dbe6ff',dim:'#7f93bd',blue:'#4c8dff'},
  'Grafit':{sep:'#1a1b1e',bg:'#25262b',bg2:'#2c2e33',bg3:'#373a40',line:'#3a3d44',ink:'#e9ecef',dim:'#909296',blue:'#4dabf7'},
  'Ljus':{sep:'#e0e3eb',bg:'#ffffff',bg2:'#f4f6fa',bg3:'#e9edf5',line:'#e0e3eb',ink:'#131722',dim:'#6a6d78',blue:'#2962ff'},
  'Lila':{sep:'#0d0817',bg:'#160f26',bg2:'#21173a',bg3:'#2e2150',line:'#33255a',ink:'#ece4ff',dim:'#9a8cc0',blue:'#9b5cff'},
};
function applyUi(){const u=Object.assign({},UI_PRESETS['TradingView mörk'],S.ui||{}),r=document.documentElement.style;for(const k of ['sep','bg','bg2','bg3','line','ink','dim','blue'])r.setProperty('--'+k,u[k]);
  {const h=String(u.blue||'#2962ff').replace('#',''),f=i=>{const c=parseInt(h.slice(i,i+2),16)/255;return c<=.03928?c/12.92:Math.pow((c+.055)/1.055,2.4)},L=.2126*f(0)+.7152*f(2)+.0722*f(4);r.setProperty('--onblue',L>.45?'#111418':'#ffffff')}
  const light=(parseInt(u.bg.slice(1,3),16)+parseInt(u.bg.slice(3,5),16)+parseInt(u.bg.slice(5,7),16))>384;document.documentElement.style.colorScheme=light?'light':'dark';r.setProperty('--rb',light?'#e8eefc':'#0f1a33');document.querySelector('meta[name=theme-color]').content=u.bg}
function applyColors(){chart.colors=Object.assign({},S.theme==='light'?KChart.lightColors:KChart.defaultColors,S.colors||{});$('legend').style.color=chart.colors.textStrong;$('lgSrc').style.color=chart.colors.text;chart.invalidate()}
function saveS(){saveState('installningar',S)}

/* ---------- data ---------- */
let loadSeq=0,pollTimer=null;
async function loadSeries(keepView){
  const seq=++loadSeq;chart.loadingText=`Laddar ${S.symbol} ${S.tf}…`;if(!keepView){chart.D=null;chart.N=0;chart.invalidate()}
  try{const D=await getCandles(S.symbol,S.tf);if(seq!==loadSeq)return;SERIES=D;
    chart.decimals=decFor(D.c[D.c.length-1]);chart.setData(D,keepView);
    paper.ensureSpec(S.symbol,D.c[D.c.length-1],symInfo(S.symbol).name);
    if(replay){const i=Math.max(60,Math.min(D.t.length-1,Math.round(chart.indexAt(replay.t))));replay.idx=i;chart.setLimit(i+1);chart.goToTime(D.t[i])}
    if(!replay)paper.setPrice(S.symbol,D.c[D.c.length-1],D.t[D.t.length-1]);
    updateLegend(null);note();
    const age=Date.now()-D.t[D.t.length-1];if(!DEMO&&age>Math.max(6*STEP[S.tf]*60000,8*3600000)&&new Date().getDay()%6!==0)if(S.symbol in SYMS)toast(`Obs: senaste candle för ${S.symbol} är från ${fDs(D.t[D.t.length-1])} ${fT(D.t[D.t.length-1])} – Yahoo kan vara försenad just nu.`,'err');
  }catch(e){chart.loadingText='Kunde inte hämta data: '+e.message;chart.invalidate();toast(e.message,'err')}
  if(FC&&(FC.symbol!==S.symbol||FC.interval!==S.tf))FC=null;
  if(BT&&(BT.symbol!==S.symbol||BT.interval!==S.tf)){BT=null;btSel=null}
  renderPanel();
}
async function poll(){
  if(!SERIES||DEMO)return;
  try{const since=SERIES.t[SERIES.t.length-1];const D=await getCandles(S.symbol,S.tf,since);
    if(D.symbol!==S.symbol||D.interval!==S.tf)return;const before=chart.N;chart.appendData(D);
    const n=chart.N,lp=chart.D.c[n-1];if(!replay){paper.processPrice(S.symbol,lp,Date.now())}
    if(n>before){onNewCandle()}updateLegend(null);
  }catch(e){}
}
function onNewCandle(){if(!replay&&paper.state.ai.on&&paper.state.mode==='live')aiTick();if(S.autoForecast&&!replay&&!running)runForecast()}
async function refreshQuotes(){try{const q=await getQuotes();for(const x of q){if(x.error)continue;QUOTES[x.symbol]=x;if(x.symbol!==S.symbol&&!replay)paper.processPrice(x.symbol,x.last,Date.now())}renderTicker();if(S.panel==='watch')renderPanel();renderAccount()}catch(e){}}
function setSymbol(s,meta){if(meta){S.symNames=S.symNames||{};S.symNames[s]={id:s,label:meta.label,name:meta.name}}if(s===S.symbol)return;if(replay){exitReplay();toast('Replay avslutades när du bytte marknad')}S.symbol=s;draw.setSymbol(s);saveS();renderTop();renderTicker();loadSeries(false);loadLive()}
function setTf(tf){if(tf===S.tf)return;S.tf=tf;saveS();renderTop();loadSeries(false);loadLive()}
const nowT=()=>replay&&SERIES?SERIES.t[replay.idx]:Date.now();

/* ---------- legend & ticker ---------- */
const LG_DEF={title:true,tf:true,src:true,ohlc:true,chg:true,ticker:true,fc:true,ind:true,posTags:true,fcTags:true,sess:true};
const LG_ITEMS=[['title','Symbol och namn (t.ex. XAUUSD · Guld)'],['tf','Tidsram (t.ex. 1h)'],['src','Källa / replay'],['ohlc','Öppning, high, low, stängning'],['chg','Förändring (+/- och %)'],['ticker','Rutorna med XAUUSD / NQ / ES'],['fc','Kronos-raden (upp/ner %, median, p10, p90)'],['ind','Indikatorernas namn'],['posTags','Etiketter för positioner (SL / TP / ingång)'],['fcTags','Prognosens prisetiketter (p90 / med / p10)']];
function lg(k){return !S.legend||S.legend[k]!==false}
function applyLegend(){const set=(id,k)=>{const e=$(id);if(e)e.style.display=lg(k)?'':'none'};set('lgSym','title');set('lgTf','tf');set('lgSrc','src');set('ticker','ticker');set('lgFc','fc');set('lgInd','ind');
  $('legend').classList.toggle('nochg',!lg('chg'));$('legend').classList.toggle('noohlc',!lg('ohlc'));chart.invalidate()}
function legendMenu(anchor){const items=[{head:'Text i charten (bocka ur det du inte vill se)'},...LG_ITEMS.map(([k,l])=>({label:l,on:lg(k),fn:()=>{S.legend=Object.assign({},LG_DEF,S.legend||{});S.legend[k]=!lg(k);applyLegend();saveS()},keep:true})),
  {label:'Visa allt igen',fn:()=>{S.legend=Object.assign({},LG_DEF);applyLegend();saveS()}}];menu(anchor,items)}
function updateLegend(i){
  const D=chart.D;if(!D||!chart.N)return;const L=chart.last(),k=i==null?L:i,o=D.o[k],h=D.h[k],l=D.l[k],c=D.c[k],ch=c-(k?D.c[k-1]:o),cl=ch>=0?'u':'d';
  chart.watermark=`${symInfo(S.symbol).name||S.symbol} · ${tfLabel(S.tf)}`;$('lgSym').textContent=symInfo(S.symbol).full;$('lgTf').textContent='· '+tfLabel(S.tf)+' ·';$('lgSrc').textContent=replay?'replay':srcOf(S.symbol);
  const f=v=>chart.fmtP(v);$('lgOhlc').innerHTML=`<i>Ö <span class="${cl}">${f(o)}</span></i><i>H <span class="${cl}">${f(h)}</span></i><i>L <span class="${cl}">${f(l)}</span></i><i>S <span class="${cl}">${f(c)}</span></i><i class="chg ${cl}">${ch>=0?'+':''}${f(ch)} (${(ch/(c-ch)*100).toFixed(2)}%)</i>`+(chart.fSet&&chart.fSet.has(k)?'<i style="color:#ffb74d">· ifylld från Binance (Yahoo saknade den här candlen)</i>':'');
}
function renderTicker(){
  const T=$('ticker');T.textContent='';
  for(const s of Object.keys(SYMS)){const q=QUOTES[s],b=el('div','tk'+(s===S.symbol?' cur':''));b.title=`Byt till ${SYMS[s].full}`;
    b.append(el('b','',s));if(q){b.append(el('span','',chart.fmtP(q.last)));const p=el('span','chg '+(q.pct>=0?'u':'d'),`${q.chg>=0?'+':''}${chart.fmtP(q.chg)} (${q.pct>=0?'+':''}${q.pct.toFixed(2)}%)`);b.append(p)}
    b.onclick=()=>setSymbol(s);T.append(b)}
  const q=QUOTES[S.symbol]||WLQ[S.symbol];const c=$('symChg');$('symName').textContent=symInfo(S.symbol).name;if(q){c.textContent=`${chart.fmtP(q.last)}  ${q.pct>=0?'+':''}${q.pct.toFixed(2)}%`;c.className='chg '+(q.pct>=0?'u':'d')}else c.textContent='';
}

/* ---------- overlays ---------- */
const visNews=()=>NEWS.filter(e=>(!S.news.usd||e.country==='USD')&&S.news[e.impact]);
function shortN(t){const m=[[/non-farm/i,'NFP'],[/core pce/i,'PCE'],[/cpi/i,'CPI'],[/ppi/i,'PPI'],[/fomc|federal funds/i,'FOMC'],[/unemployment claims/i,'Claims'],[/unemployment rate/i,'Arbetslöshet'],[/gdp/i,'BNP'],[/retail sales/i,'Detaljhandel'],[/ism/i,'ISM'],[/pmi/i,'PMI'],[/powell|speaks/i,'Tal'],[/crude/i,'Olja'],[/jolts/i,'JOLTS'],[/consumer confidence|sentiment/i,'Konsument']];
  for(const [r,s] of m)if(r.test(t))return s;return t.replace(/\(exempel\)/,'').trim().split(' ')[0]}
let newsMarks=[],selNews=null;
function makeNewsOverlay(){return{
  under(c,ch){newsMarks=[];if(!S.newsLines||!ch.D)return;const t0=ch.timeAt(ch.iOf(0)),t1=ch.timeAt(ch.iOf(ch.pw));const order={Holiday:0,Low:1,Medium:2,High:3};
    for(const e of visNews().slice().sort((a,b)=>(order[a.impact]||0)-(order[b.impact]||0))){if(e.t<t0||e.t>t1)continue;const x=ch.xOfTime(e.t),col=(IMP[e.impact]||IMP.Holiday).c,sel=e===selNews;
      c.save();c.strokeStyle=col;c.globalAlpha=sel?1:e.impact==='High'?.55:e.impact==='Medium'?.42:.32;c.lineWidth=sel?2:e.impact==='High'?1.4:1;if(e.impact==='Low'||e.impact==='Holiday')c.setLineDash([3,4]);c.beginPath();c.moveTo(x,22);c.lineTo(x,ch.ph);c.stroke();c.restore();newsMarks.push({x,e})}},
  top(c,ch){if(!S.newsLines)return;c.font='600 10px Inter,sans-serif';c.textBaseline='middle';const placed=[],y=ch.ph-12;
    for(const m of newsMarks.slice().reverse()){const e=m.e,col=(IMP[e.impact]||IMP.Holiday).c,txt=shortN(e.title),w=c.measureText(txt).width+10,l=m.x-w/2;
      if(m.x<0||m.x>ch.pw)continue;const free=!placed.some(p=>l<p[1]+3&&l+w>p[0]-3);
      if(free&&e.impact!=='Holiday'){c.fillStyle=col;c.beginPath();c.roundRect?c.roundRect(l,y-8,w,16,4):c.rect(l,y-8,w,16);c.fill();c.fillStyle=e.impact==='Low'?'#222':'#fff';c.textAlign='center';c.fillText(txt,m.x,y+.5);placed.push([l,l+w])}
      else{c.fillStyle=col;c.beginPath();c.moveTo(m.x,y-6);c.lineTo(m.x+4,y+2);c.lineTo(m.x-4,y+2);c.closePath();c.fill()}}
    c.textBaseline='alphabetic';
    if(selNews){const x=ch.xOfTime(selNews.t);if(x>=0&&x<=ch.pw){const col=(IMP[selNews.impact]||IMP.Holiday).c,txt=`${fT(selNews.t)} ${selNews.title}`;c.font='12px Inter,sans-serif';const w=c.measureText(txt).width+14,lx=Math.min(Math.max(4,x-w/2),ch.pw-w-4);c.fillStyle='#131722f0';c.fillRect(lx,ch.ph-48,w,22);c.strokeStyle=col;c.strokeRect(lx,ch.ph-48,w,22);c.fillStyle=col;c.textAlign='left';c.fillText(txt,lx+7,ch.ph-33)}}}
}}
function quant(paths,k,q){const s=paths.map(a=>a[k]).sort((a,b)=>a-b);return s[Math.min(s.length-1,Math.max(0,Math.round(q*(s.length-1))))]}
function makeForecastOverlay(){let anim=1,animStart=0;return{
  start(){anim=0;animStart=performance.now()},
  priceRange(ch){if(!FC||FC.symbol!==S.symbol||FC.interval!==S.tf)return null;const f=FC.paths.map(p=>p[H-1]).sort((a,b)=>a-b);const r=[f[Math.floor(f.length*.05)],f[Math.floor(f.length*.95)]];const x=ch.xOfTime(FC.times[H-1]);return x>0&&x<ch.pw+200?r:null},
  draw(c,ch){
    if(!FC||FC.symbol!==S.symbol||FC.interval!==S.tf)return;
    if(anim<1){anim=Math.min(1,(performance.now()-animStart)/1200);ch.invalidate()}
    const x0=ch.xOfTime(FC.t0),y0=ch.yOf(FC.p0),xs=FC.times.map(t=>ch.xOfTime(t)),kMax=Math.floor(anim*H);
    const g=c.createLinearGradient(0,0,0,ch.ph);g.addColorStop(0,'rgba(46,230,197,0)');g.addColorStop(.5,'rgba(46,230,197,.25)');g.addColorStop(1,'rgba(46,230,197,0)');c.fillStyle=g;c.fillRect(x0-5,0,10,ch.ph);
    const al=Math.min(.35,5/FC.paths.length+.05);c.lineWidth=1;
    for(const p of FC.paths){c.strokeStyle=p[H-1]>FC.p0?`rgba(46,230,197,${al})`:`rgba(239,83,80,${al*.85})`;c.beginPath();c.moveTo(x0,y0);for(let k=0;k<kMax;k++)c.lineTo(xs[k],ch.yOf(p[k]));c.stroke()}
    if(anim>=1){
      // p10–p90-band
      c.fillStyle='rgba(46,230,197,.07)';c.beginPath();c.moveTo(x0,y0);for(let k=0;k<H;k++)c.lineTo(xs[k],ch.yOf(quant(FC.paths,k,.9)));for(let k=H-1;k>=0;k--)c.lineTo(xs[k],ch.yOf(quant(FC.paths,k,.1)));c.closePath();c.fill();
      if(S.showBase&&FC.base){c.save();c.setLineDash([5,4]);c.strokeStyle='#9fb5b1';c.lineWidth=1.2;c.beginPath();c.moveTo(x0,y0);for(let k=0;k<H;k++)c.lineTo(xs[k],ch.yOf(quant(FC.base,k,.5)));c.stroke();c.restore()}
    }
    c.save();c.shadowColor='#ffd166';c.shadowBlur=10;c.lineWidth=2.2;const mg=c.createLinearGradient(x0,0,xs[H-1],0);mg.addColorStop(0,'#2ee6c5');mg.addColorStop(1,'#ffd166');c.strokeStyle=mg;
    c.beginPath();c.moveTo(x0,y0);for(let k=0;k<kMax;k++)c.lineTo(xs[k],ch.yOf(quant(FC.paths,k,.5)));c.stroke();c.restore();
    const pulse=1+.2*Math.sin(performance.now()/300);const rg=c.createRadialGradient(x0,y0,0,x0,y0,22*pulse);rg.addColorStop(0,'#bffff2');rg.addColorStop(.3,'rgba(46,230,197,.8)');rg.addColorStop(1,'rgba(46,230,197,0)');c.fillStyle=rg;c.beginPath();c.arc(x0,y0,22*pulse,0,7);c.fill();
    if(FC.real!=null&&anim>=1){const xr=xs[H-1],yr=ch.yOf(FC.real);c.fillStyle='#ffd166';c.beginPath();c.arc(xr,yr,5,0,7);c.fill()}
  },
  axis(c,ch){if(!FC||FC.symbol!==S.symbol||FC.interval!==S.tf||anim<1)return;const tag=(p,bg,t)=>{const y=ch.yOf(p);if(y<0||y>ch.ph)return;c.fillStyle=bg;c.fillRect(ch.pw,y-9,ch.axisW,18);c.fillStyle='#fff';c.font='600 10px Inter,sans-serif';c.textAlign='left';c.textBaseline='middle';c.fillText(t+' '+ch.fmtP(p),ch.pw+4,y);c.textBaseline='alphabetic'};
    if(lg('fcTags')){tag(FC.k.p90,'#1b7f74','p90');tag(FC.k.p10,'#a83a3a','p10');tag(FC.k.med,'#a8811f','med')}}
}}
const fcOverlay=chart.overlays.find(o=>o&&typeof o.start==="function");
let btMarks=[];
function makeBtOverlay(){return{
  draw(c,ch){btMarks=[];if(!BT||!S.btMarks||BT.symbol!==S.symbol||BT.interval!==S.tf)return;
    for(const r of BT.rows){const x=ch.xOfTime(r.t0);if(x<-10||x>ch.pw+10)continue;const ok=r.k.dir;c.fillStyle=ok?'#26a69a':'#ef5350';const y=ch.ph-30;c.beginPath();if((r.k.med>r.p0)){c.moveTo(x,y-7);c.lineTo(x+5,y+2);c.lineTo(x-5,y+2)}else{c.moveTo(x,y+2);c.lineTo(x+5,y-7);c.lineTo(x-5,y-7)}c.closePath();c.fill();btMarks.push({x,y,r})}
    if(btSel&&btSel.med){const xs=btSel.times.map(t=>ch.xOfTime(t)),x0=ch.xOfTime(btSel.t0),y0=ch.yOf(btSel.p0);c.save();c.lineWidth=2;c.strokeStyle='#ffd166';c.setLineDash([]);c.beginPath();c.moveTo(x0,y0);btSel.med.forEach((v,k)=>c.lineTo(xs[k],ch.yOf(v)));c.stroke();
      c.strokeStyle='rgba(255,255,255,.5)';c.setLineDash([3,3]);c.beginPath();c.moveTo(x0,y0);c.lineTo(xs[H-1],ch.yOf(btSel.real));c.stroke();c.fillStyle=btSel.k.dir?'#26a69a':'#ef5350';c.beginPath();c.arc(xs[H-1],ch.yOf(btSel.real),5,0,7);c.fill();
      c.fillStyle='rgba(41,98,255,.08)';c.fillRect(x0,0,xs[H-1]-x0,ch.ph);c.restore()}
  }}}
// handelslinjer: positioner, order, SL/TP (dragbara), in- och utgångar
function makeTradeOverlay(){
  let drag=null;const lines=()=>{const L=[];const a=paper.acc;
    for(const p of a.positions){if(Paper.SPECS[p.contract].sym!==S.symbol)continue;const pnl=paper.unreal(p);
      L.push({id:p.id,k:'entry',p:p.entry,col:'#2962ff',txt:`${p.side>0?'Lång':'Kort'} ${p.qty} ${dispC(p.contract)}  ${money(pnl,true)}`,pos:p});
      if(p.sl!=null)L.push({id:p.id,k:'sl',p:p.sl,col:'#ef5350',txt:`SL ${p.qty} ${dispC(p.contract)}  ${money((p.sl-p.entry)*p.side*p.qty*Paper.SPECS[p.contract].pv,true)}`,drag:true,pos:p});
      if(p.tp!=null)L.push({id:p.id,k:'tp',p:p.tp,col:'#26a69a',txt:`TP ${p.qty} ${dispC(p.contract)}  ${money((p.tp-p.entry)*p.side*p.qty*Paper.SPECS[p.contract].pv,true)}`,drag:true,pos:p})}
    for(const o of a.orders){if(Paper.SPECS[o.contract].sym!==S.symbol)continue;L.push({id:o.id,k:'price',p:o.price,col:'#ff9800',txt:`${o.type==='limit'?'Limit':'Stop'} ${o.side>0?'köp':'sälj'} ${o.qty} ${dispC(o.contract)}`,drag:true,ord:o})}
    return L};
  const ov={
    draw(c,ch){if(!ch.D)return;const a=paper.acc;
      for(const l of lines()){const y=Math.round(ch.yOf(l.p))+.5;if(y<0||y>ch.ph)continue;c.save();c.strokeStyle=l.col;c.lineWidth=1;c.setLineDash(l.k==='entry'?[]:[6,4]);c.beginPath();c.moveTo(0,y);c.lineTo(ch.pw,y);c.stroke();c.setLineDash([]);
        c.font='600 11px Inter,sans-serif';const w=c.measureText(l.txt).width+14,x=lg('posTags')?ch.pw-w-90:ch.pw-24;if(lg('posTags')){c.fillStyle=l.col;c.fillRect(x,y-10,w,20);c.fillStyle='#fff';c.textAlign='left';c.textBaseline='middle';c.fillText(l.txt,x+7,y);c.textBaseline='alphabetic'}
        if(l.drag){c.fillStyle='#131722';c.strokeStyle=l.col;c.beginPath();c.arc(x-10,y,5,0,7);c.fill();c.stroke()}c.restore()}
      // in-/utgångar
      const mk=(t,p,up,col)=>{const x=ch.xOfTime(t),y=ch.yOf(p);if(x<0||x>ch.pw)return;c.fillStyle=col;c.beginPath();if(up){c.moveTo(x,y+4);c.lineTo(x+6,y+13);c.lineTo(x-6,y+13)}else{c.moveTo(x,y-4);c.lineTo(x+6,y-13);c.lineTo(x-6,y-13)}c.closePath();c.fill()};
      for(const h of a.history.slice(-300)){if(Paper.SPECS[h.contract].sym!==S.symbol)continue;mk(h.tIn,h.entry,h.side>0,h.side>0?'#2962ff':'#e040fb');mk(h.tOut,h.exit,h.side<0,h.pnl>=0?'#26a69a':'#ef5350')}
      for(const p of a.positions){if(Paper.SPECS[p.contract].sym!==S.symbol)continue;mk(p.t,p.entry,p.side>0,p.side>0?'#2962ff':'#e040fb')}
    },
    axis(c,ch){for(const l of lines()){const y=ch.yOf(l.p);if(y<0||y>ch.ph)continue;c.fillStyle=l.col;c.fillRect(ch.pw,y-9,ch.axisW,18);c.fillStyle='#fff';c.font='600 11px Inter,sans-serif';c.textAlign='left';c.textBaseline='middle';c.fillText(ch.fmtP(l.p),ch.pw+8,y);c.textBaseline='alphabetic'}}
  };
  chart.overlays.push(ov);
  chart.on('down',a=>{if(a.x>chart.pw||!chart.D)return false;for(const l of lines()){if(!l.drag)continue;if(Math.abs(chart.yOf(l.p)-a.y)<6&&a.x>chart.pw-330){drag=l;return true}}return false});
  const mv=a=>{if(!drag)return false;const p=chart.pOf(a.y);drag.p=p;if(drag.ord)drag.ord.price=p;else drag.pos[drag.k]=p;chart.invalidate();return true};
  chart.on('move',mv);chart.on('tmove',mv);
  chart.on('up',()=>{if(!drag)return;const d=drag;drag=null;try{if(d.ord)paper.modify(d.id,{price:d.p});else{const pos=d.pos,cur=paper.price(S.symbol);
      if(d.k==='sl'&&(pos.side>0?d.p>=cur:d.p<=cur)){toast('Stop loss kan inte ligga på den sidan om priset','err');pos.sl=null}
      if(d.k==='tp'&&(pos.side>0?d.p<=cur:d.p>=cur)){toast('Take profit kan inte ligga på den sidan om priset','err');pos.tp=null}
      paper.modify(d.id,{[d.k]:pos[d.k]})}}catch(e){toast(e.message,'err')}});
  return ov;
}

/* ---------- tooltip för nyheter och backtest i charten ---------- */
chart.on('move',a=>{const T=$('tip');let hit=null;
  if(a.y>chart.ph-40&&a.y<chart.ph){for(const m of btMarks)if(Math.abs(m.x-a.x)<6&&Math.abs(m.y-a.y)<12){hit={bt:m.r};break}}
  if(!hit&&!draw.temp&&draw.tool==='cursor'){let bd=5;for(const m of newsMarks){const d=Math.abs(m.x-a.x);if(d<bd){bd=d;hit={news:m.e}}}}
  if(!hit){T.style.display='none';return}T.textContent='';
  if(hit.news){const e=hit.news,im=IMP[e.impact]||IMP.Holiday;const b=el('b','',e.title);b.style.color=im.c;T.append(b,el('div','m',`${fD(e.t)} ${fT(e.t)} · ${e.country} · ${im.n}`),el('div','m',[e.forecast&&'prognos '+e.forecast,e.previous&&'förra '+e.previous].filter(Boolean).join(' · ')))}
  else{const r=hit.bt;T.append(el('b','',`Backtest ${fDs(r.t0)} ${fT(r.t0)}`),el('div','m',`Kronos gissade ${r.k.med>r.p0?'upp':'ner'} – ${r.k.dir?'RÄTT':'FEL'} riktning`),el('div','m',`Pris då ${chart.fmtP(r.p0)} → efter 24 candles ${chart.fmtP(r.real)} (${(r.k.move||0)>=0?'+':''}${(r.k.move||0).toFixed(2)}%)`),el('div','m','Klicka för att visa prognosen'))}
  T.style.display='block';const W=$('chartwrap').clientWidth;T.style.left=Math.min(Math.max(4,a.x+12),W-290)+'px';T.style.top=Math.max(4,a.y-T.offsetHeight-12)+'px'});
chart.on('down',a=>{
  for(const m of btMarks)if(Math.abs(m.x-a.x)<7&&Math.abs(m.y-a.y)<12){btSel=btSel===m.r?null:m.r;chart.invalidate();if(S.panel==='bt')renderPanel();return true}
  if(draw.tool==='cursor'&&!a.touch){for(const m of newsMarks)if(Math.abs(m.x-a.x)<4&&a.y>chart.ph-22){selNews=selNews===m.e?null:m.e;chart.invalidate();return true}}
  return false});

/* ---------- prognos ---------- */
async function runForecast(opts={}){
  if(running)return null;running=true;$('btnForecast').disabled=true;const t0=Date.now();
  const lab=replay?'Replay-prognos':'Prognos';setBadge(`${lab}: Kronos räknar…`);const tick=setInterval(()=>setBadge(`${lab}: Kronos räknar… ${Math.round((Date.now()-t0)/1000)} s`),1000);
  try{let r;
    if(DEMO){await sleep(500);r=Demo.forecast(S.symbol,S.tf,replay?replay.idx+1:null,S.samples)}
    else{const q=new URLSearchParams({symbol:S.symbol,interval:S.tf,model:S.model,samples:S.samples,context:S.context});if(replay)q.set('end',SERIES.t[replay.idx]);
      const {job:id}=await api('/api/forecast?'+q);r=await job(id)}
    if(replay){r.real=null;for(const o of [r.k,r.b])if(o){delete o.hit;delete o.dir;delete o.move}} // i replay får facit inte synas
    FC=r;fcOverlay.start();
    const up=r.k.up/r.k.n*100;
    setBadge(`${replay?'Replay · ':''}Prognos ${r.interval}: ${up>=50?'↗ upp':'↘ ner'} ${Math.round(Math.max(up,100-up))}% av vägarna · median ${chart.fmtP(r.k.med)} · ${fmtSec((Date.now()-t0)/1000)}`,8000);
    $('lgFc').textContent=`✦ Kronos: ${up>=50?'upp':'ner'} ${Math.round(Math.max(up,100-up))}% · median ${chart.fmtP(r.k.med)} · p10 ${chart.fmtP(r.k.p10)} · p90 ${chart.fmtP(r.k.p90)}`;
    const t1=r.times[H-1];if(chart.xOfTime(t1)>chart.pw){chart.right=chart.indexAt(t1)+3;chart.clampView()}
    chart.invalidate();if(S.panel==='ai')renderPanel();if(!replay)loadLive();
    checkNewsInForecast(r);return r;
  }catch(e){setBadge('Fel: '+e.message,6000);toast(e.message,'err');return null}
  finally{clearInterval(tick);running=false;$('btnForecast').disabled=false}
}
let badgeTimer=null;
function setBadge(t,hide){const B=$('badge');B.hidden=false;B.textContent=t;clearTimeout(badgeTimer);if(hide)badgeTimer=setTimeout(()=>B.hidden=true,hide)}
function checkNewsInForecast(r){const t1=r.times[H-1];const reds=NEWS.filter(e=>e.impact==='High'&&e.country==='USD'&&e.t>r.t0&&e.t<=t1);if(reds.length)toast(`Röd nyhet inom prognosen: ${shortN(reds[0].title)} ${fDs(reds[0].t)} ${fT(reds[0].t)} – prognosen är mindre pålitlig.`,'err')}
$('btnForecast').onclick=()=>runForecast();

/* ---------- AI handlar ---------- */
async function aiTick(){
  const A=paper.state.ai;if(!A.on)return;
  if(paper.acc.positions.some(p=>p.by==='AI'&&Paper.SPECS[p.contract].sym===S.symbol))return;
  const r=await runForecast({auto:true});if(!r)return;
  const d=paper.aiDecision(r,S.symbol);
  if(d.action==='none'){addAiLog(`Avstår: ${d.why}`);return}
  try{paper.place({contract:d.contract,side:d.side,qty:d.qty,type:'market',sl:d.sl,tp:d.tp,by:'AI',note:`${Math.round(d.side>0?d.up:100-d.up)}% av vägarna, R:R 1:${d.rr}`},nowT());
    const pos=paper.acc.positions[paper.acc.positions.length-1];if(pos)pos.maxT=r.times[H-1];paper.changed();
    addAiLog(`${d.side>0?'KÖPER':'SÄLJER'} ${d.qty} ${dispC(d.contract)} @ ${chart.fmtP(r.p0)} · SL ${chart.fmtP(d.sl)} · TP ${chart.fmtP(d.tp)} · risk/reward 1:${d.rr} (TP först i ${Math.round(d.hit*100)}% av vägarna)`)}catch(e){addAiLog('Kunde inte handla: '+e.message)}
}
const aiLog=[];function addAiLog(t){aiLog.push({t:nowT(),txt:t});if(aiLog.length>60)aiLog.shift();if(S.panel==='demo'||S.panel==='ai')renderPanel()}

/* ---------- backtest ---------- */
function grade(n,k){if(!n)return null;const z=(k-n/2)/Math.sqrt(n/4),p=k/n*100;
  if(z>=2.33)return {g:'A',c:'#26a69a',t:`Mycket troligt bättre än slumpen (${p.toFixed(0)}% rätt på ${n} försök).`};
  if(z>=1.65)return {g:'B',c:'#66bb6a',t:`Troligen bättre än slumpen (${p.toFixed(0)}% rätt på ${n} försök).`};
  if(z>=.5)return {g:'C',c:'#ffb300',t:`Lite bättre än slumpen, men det kan vara tur (${p.toFixed(0)}% rätt). Kör fler backtest.`};
  if(z>-.5)return {g:'D',c:'#ff9800',t:`Ungefär som att singla slant (${p.toFixed(0)}% rätt).`};
  return {g:'F',c:'#ef5350',t:`Sämre än slumpen (${p.toFixed(0)}% rätt på ${n} försök) – lita inte på den här inställningen.`}}
function btStats(rows){const n=rows.length,c=f=>rows.filter(f).length;const strong=rows.filter(r=>Math.max(r.k.up,r.k.n-r.k.up)/r.k.n>=.65);
  const sig=rows.reduce((s,r)=>s+(r.k.med>r.p0?1:-1)*(r.k.move||0),0);
  return {n,kd:c(r=>r.k.dir),bd:c(r=>r.b.dir),kh:c(r=>r.k.hit),bh:c(r=>r.b.hit),kw:n?rows.reduce((s,r)=>s+r.k.width,0)/n:0,bw:n?rows.reduce((s,r)=>s+r.b.width,0)/n:0,
    sn:strong.length,sd:strong.filter(r=>r.k.dir).length,sig}}
async function startBacktest(){
  if(btJob)return;const n=S.btN,t0=Date.now();BT={symbol:S.symbol,interval:S.tf,rows:[],seconds:0,running:true,n,model:S.model,samples:S.samples,context:S.context,started:t0};btSel=null;renderPanel();
  try{
    if(DEMO){const D=Demo.series(S.symbol,S.tf),space=Math.max(H,Math.floor((D.t.length-H-64)/n));btJob={cancel:false};
      for(let i=0;i<n&&!btJob.cancel;i++){const end=D.t.length-H-(n-1-i)*space;if(end<64)continue;const r=Demo.forecast(S.symbol,S.tf,end,S.samples);
        BT.rows.push({t0:r.t0,p0:r.p0,real:r.real,times:r.times,med:Array.from({length:H},(_,k)=>quant(r.paths,k,.5)),k:r.k,b:r.b});BT.progress={k:i+1,n,elapsed:(Date.now()-t0)/1000,eta:(Date.now()-t0)/1000/(i+1)*(n-i-1)};renderPanel();chart.invalidate();await sleep(60)}}
    else{const q=new URLSearchParams({symbol:S.symbol,interval:S.tf,model:S.model,samples:S.samples,context:S.context,n});const {job:id}=await api('/api/backtest?'+q);btJob={id};
      const res=await job(id,j=>{if(j.partial)BT.rows=j.partial;BT.progress=j.progress;if(S.panel==='bt')renderPanel();chart.invalidate()});if(res&&res.rows)BT.rows=res.rows}
    BT.seconds=(Date.now()-t0)/1000;BT.running=false;const st=btStats(BT.rows);
    toast(`Backtest klart: ${st.n} rundor på ${fmtSec(BT.seconds)} · riktning rätt ${pct(st.kd,st.n)} (slump ${pct(st.bd,st.n)})`,'ok');loadNatt();
  }catch(e){toast('Backtest: '+e.message,'err');if(BT){BT.running=false;BT.error=e.message}}
  finally{btJob=null;if(BT)BT.running=false;renderPanel();chart.invalidate()}
}
async function cancelBacktest(){if(!btJob)return;if(DEMO)btJob.cancel=true;else try{await api('/api/cancel?id='+encodeURIComponent(btJob.id))}catch(e){}toast('Avbryter efter pågående runda…')}
let NATT=[];async function loadNatt(){if(DEMO){NATT=[];return}try{NATT=(await api('/api/natt')).runs||[]}catch(e){}if(S.panel==='bt')renderPanel()}
let LIVE=null;async function loadLive(){if(DEMO){LIVE=null;return}try{LIVE=await api(`/api/live?symbol=${S.symbol}&interval=${S.tf}`)}catch(e){LIVE=null}if(S.panel==='ai')renderPanel()}

/* ---------- nyheter ---------- */
async function loadNews(){
  try{const j=DEMO?{items:Demo.news()}:await (await fetch('/api/news',{cache:'no-store'})).json();NEWS=Array.isArray(j.items)?j.items:[];NEWS.error=j.error}catch(e){NEWS.error='kunde inte hämta nyheter'}
  chart.invalidate();if(S.panel==='news')renderPanel();checkAlerts();
}
function checkAlerts(){
  const now=Date.now(),soon=NEWS.filter(e=>e.impact==='High'&&(!S.news.usd||e.country==='USD')&&e.t>now&&e.t-now<=15*60000);
  $('newsDot').hidden=!soon.length;if(!soon.length){if(!$('alert').dataset.keep)$('alert').hidden=true;return}
  const e=soon[0],mins=Math.max(1,Math.round((e.t-now)/60000));$('alertT').textContent=(DEMO?'Exempel: ':'')+`Röd nyhet om ${mins} min`;$('alertM').textContent=`${e.title} kl. ${fT(e.t)}`;$('alert').hidden=false;$('alert').dataset.keep='1';
  const key=e.t+e.title;if(!warned.has(key)){warned.add(key);try{const a=new (window.AudioContext||window.webkitAudioContext)(),o=a.createOscillator(),g=a.createGain();o.frequency.value=880;g.gain.value=.05;o.connect(g);g.connect(a.destination);o.start();o.stop(a.currentTime+.25)}catch(x){}
    try{if('Notification' in window&&Notification.permission==='granted')new Notification('Röd nyhet om '+mins+' min',{body:e.title})}catch(x){}}
}
$('alertX').onclick=()=>{$('alert').hidden=true;delete $('alert').dataset.keep};

/* ---------- replay ---------- */
function toggleReplay(){if(replay)exitReplay();else enterReplay()}
function enterReplay(){
  if(!SERIES)return;replay={idx:SERIES.t.length-1,playing:false,timer:null,picking:true,t:SERIES.t[SERIES.t.length-1]};
  paper.setMode('replay');$('replayBar').hidden=false;$('chartwrap').style.cursor='crosshair';
  setBadge('REPLAY: klicka på charten där du vill börja, välj ett datum eller slumpa 🎲');renderTop();renderAccount();renderBottom();updateLegend(null);
}
function startReplayAt(i){
  if(!replay||!SERIES)return;i=Math.max(80,Math.min(SERIES.t.length-2,i));
  const ra=paper.state.accounts.replay;if(ra.positions.length||ra.orders.length){ra.orders=[];for(const p of [...ra.positions]){paper.setPrice(Paper.SPECS[p.contract].sym,p.entry);paper._close(p,p.qty,p.entry,SERIES.t[i],'Ny replay-start')}paper.changed();toast('Öppna replay-positioner stängdes till ingångspris eftersom du hoppade i tiden')}replay.idx=i;replay.t=SERIES.t[i];replay.picking=false;$('chartwrap').style.cursor='';
  chart.setLimit(i+1);chart.goToTime(SERIES.t[i]);FC=null;paper.setPrice(S.symbol,SERIES.c[i],SERIES.t[i]);
  setBadge(`REPLAY från ${fDs(SERIES.t[i])} ${fT(SERIES.t[i])} – tryck ▶ eller → för att spela upp`,5000);renderReplay();
}
function replayStep(dir=1){
  if(!replay||replay.picking||!SERIES)return false;const ni=replay.idx+dir;if(ni<80||ni>=SERIES.t.length){pauseReplay();if(ni>=SERIES.t.length)toast('Replay har nått nutid');return false}
  replay.idx=ni;replay.t=SERIES.t[ni];chart.setLimit(ni+1);
  const bar={t:SERIES.t[ni],o:SERIES.o[ni],h:SERIES.h[ni],l:SERIES.l[ni],c:SERIES.c[ni]};
  if(dir>0){paper.setPrice(S.symbol,bar.c,bar.t);paper.processBar(S.symbol,bar,ni)}else paper.setPrice(S.symbol,bar.c,bar.t);
  const vis=chart.pw/chart.bs;if(chart.right<ni+2||chart.right>ni+vis*.9){chart.right=ni+vis*.25;chart.clampView()}
  renderReplay();updateLegend(null);renderAccount();
  if(dir>0&&paper.state.ai.on){replay.since=(replay.since||0)+1;if(replay.since>=paper.state.ai.every&&!paper.acc.positions.some(p=>p.by==='AI')){replay.since=0;return 'ai'}}
  return true;
}
async function playLoop(){if(!replay||!replay.playing)return;const r=replayStep(1);
  if(r==='ai'){await aiTick()}
  if(r&&replay&&replay.playing)replay.timer=setTimeout(playLoop,+$('rbSpeed').value)}
function playReplay(){if(!replay||replay.picking)return;replay.playing=true;$('rbPlay').textContent='⏸';playLoop()}
function pauseReplay(){if(!replay)return;replay.playing=false;clearTimeout(replay.timer);$('rbPlay').textContent='▶'}
function exitReplay(){if(!replay)return;pauseReplay();replay=null;chart.setLimit(null);chart.goToEnd();paper.setMode('live');$('replayBar').hidden=true;$('chartwrap').style.cursor='';FC=null;
  if(SERIES)paper.setPrice(S.symbol,SERIES.c[SERIES.c.length-1]);renderTop();renderAccount();renderBottom();updateLegend(null);setBadge('Tillbaka i live',2500)}
function renderReplay(){if(!replay||!SERIES)return;const i=replay.idx;$('rbInfo').textContent=replay.picking?'Välj startpunkt…':`${fD(SERIES.t[i])} ${fT(SERIES.t[i])} · ${SERIES.t.length-1-i} candles kvar till nu`;try{$('rbDate').value=new Date(SERIES.t[i]).toISOString().slice(0,10)}catch(e){}}
$('btnReplay').onclick=toggleReplay;$('rbExit').onclick=exitReplay;
$('rbStart').onclick=()=>{if(!replay)return;pauseReplay();replay.picking=true;$('chartwrap').style.cursor='crosshair';setBadge('Klicka på charten där replay ska börja')};
$('rbRandom').onclick=()=>{if(!replay||!SERIES)return;pauseReplay();startReplayAt(Math.floor(200+Math.random()*(SERIES.t.length-400)))};
$('rbDate').onchange=e=>{if(!replay||!SERIES)return;const t=new Date(e.target.value+'T12:00:00').getTime();if(!isFinite(t))return;pauseReplay();startReplayAt(Math.round(chart.indexAt(t)))};
$('rbPlay').onclick=()=>replay&&(replay.playing?pauseReplay():playReplay());
$('rbStep').onclick=async()=>{pauseReplay();const r=replayStep(1);if(r==='ai')await aiTick()};$('rbBack').onclick=()=>{pauseReplay();replayStep(-1)};

/* ---------- konto i toppmenyn ---------- */
function renderAccount(){const a=paper.acc,eq=paper.equity(),d=eq-a.start;$('acctMode').textContent=paper.state.mode==='replay'?'Replay':'Live';$('acctEq').textContent=money(eq);const p=$('acctPnl');p.textContent=`${d>=0?'+':''}${(d/a.start*100).toFixed(2)}%`;p.className='chg '+(d>=0?'u':'d')}
$('acctMini').onclick=()=>openPanel('demo');

/* ---------- nedre handelspanel ---------- */
let btab='pos';
document.querySelectorAll('.btabs [data-bt]').forEach(b=>b.onclick=()=>{btab=b.dataset.bt;document.querySelectorAll('.btabs [data-bt]').forEach(x=>x.classList.toggle('on',x===b));if(!S.bottom){S.bottom=true;applyBottom()}renderBottom()});
$('bToggle').onclick=()=>{S.bottom=!S.bottom;applyBottom();saveS()};
function applyBottom(){const B=$('bottom');B.classList.toggle('min',!S.bottom);$('bToggle').textContent=S.bottom?'▾ Stäng':'▴ Öppna';B.style.height=S.bottom&&S.bottomH?S.bottomH+'px':'';
  const sd=$('side');sd.style.width=S.sideW&&innerWidth>760?S.sideW+'px':'';setTimeout(()=>chart.resize(),200)}
function makeResizer(h,axis,apply){let st=null;
  h.addEventListener('pointerdown',e=>{if(e.button>0)return;e.preventDefault();h.setPointerCapture(e.pointerId);st={x:e.clientX,y:e.clientY,v:axis==='y'?$('bottom').offsetHeight:$('side').offsetWidth};h.classList.add('drag');document.body.classList.add('resizing');$('bottom').classList.add('dragging')});
  h.addEventListener('pointermove',e=>{if(!st)return;const v=axis==='y'?st.v-(e.clientY-st.y):st.v-(e.clientX-st.x);apply(v,false)});
  const end=()=>{if(!st)return;st=null;h.classList.remove('drag');document.body.classList.remove('resizing');$('bottom').classList.remove('dragging');saveS();chart.resize()};
  h.addEventListener('pointerup',end);h.addEventListener('pointercancel',end);
  h.addEventListener('dblclick',()=>{apply(null,true);saveS();chart.resize()})}
makeResizer($('rszB'),'y',(v,reset)=>{if(reset){S.bottomH=null}else{const mx=Math.max(120,innerHeight*.75);S.bottomH=Math.round(Math.max(90,Math.min(mx,v)))}$('bottom').style.height=S.bottomH?S.bottomH+'px':'';chart.resize()});
makeResizer($('rszS'),'x',(v,reset)=>{if(reset){S.sideW=null}else{S.sideW=Math.round(Math.max(240,Math.min(innerWidth*.6,v)))}$('side').style.width=S.sideW?S.sideW+'px':'';chart.resize()});
const typingIn=box=>{const a=document.activeElement;return a&&box.contains(a)&&/INPUT|SELECT|TEXTAREA/.test(a.tagName)};
function renderBottom(){
  const a=paper.acc,B=$('bBody');if(typingIn(B)){B._pending=true;return}$('cntPos').textContent=a.positions.length?`(${a.positions.length})`:'';$('cntOrd').textContent=a.orders.length?`(${a.orders.length})`:'';
  const st=paper.stats();$('bSum').textContent=`${paper.state.mode==='replay'?'Replay':'Live'}-konto · Saldo ${money(a.balance)} · Eget kapital ${money(paper.equity())} · Orealiserat ${money(paper.equity()-a.balance,true)} · ${st.n} affärer`;
  if(!S.bottom)return;B.textContent='';
  if(btab==='pos'){if(!a.positions.length){B.append(el('div','empty','Inga öppna positioner. Handla från Demo-panelen till höger, eller rita en lång/kort position och tryck "Lägg som order".'));return}
    const t=el('table');t.innerHTML='<thead><tr><th>Kontrakt</th><th>Sida</th><th class="r">Antal</th><th class="r">Ingång</th><th class="r">Nu</th><th class="r">Stop loss</th><th class="r">Take profit</th><th class="r">Resultat</th><th>Av</th><th></th></tr></thead>';const tb=el('tbody');
    for(const p of a.positions){const tr=el('tr'),u=paper.unreal(p),cur=paper.price(Paper.SPECS[p.contract].sym);
      tr.innerHTML=`<td>${esc(dispC(p.contract))}</td><td class="${p.side>0?'u':'d'}">${p.side>0?'Lång':'Kort'}</td><td class="r">${p.qty}</td><td class="r">${chart.fmtP(p.entry)}</td><td class="r">${cur==null?'–':chart.fmtP(cur)}</td>`;
      for(const k of ['sl','tp']){const td=el('td','r'),inp=el('input');inp.type='number';inp.step=Paper.SPECS[p.contract].tick;inp.value=p[k]??'';inp.placeholder='–';inp.onchange=()=>{const v=inp.value===''?null:+inp.value;if(v!=null&&cur!=null&&(k==='sl'?(p.side>0?v>=cur:v<=cur):(p.side>0?v<=cur:v>=cur))){toast((k==='sl'?'Stop loss':'Take profit')+' ligger på fel sida om priset','err');inp.value=p[k]??'';return}paper.modify(p.id,{[k]:v})};td.append(inp);tr.append(td)}
      tr.append(el('td','r '+(u>=0?'u':'d'),money(u,true)),el('td','dim',p.by));const c=el('td');const b=el('button','','Stäng');b.onclick=()=>paper.closePos(p.id,nowT());c.append(b);tr.append(c);tb.append(tr)}
    t.append(tb);B.append(t);if(a.positions.length>1){const b=el('button','btn ghost','Stäng alla positioner');b.style.cssText='width:auto;margin-top:8px';b.onclick=()=>paper.closeAll(nowT());B.append(b)}}
  else if(btab==='ord'){if(!a.orders.length){B.append(el('div','empty','Inga väntande order.'));return}
    const t=el('table');t.innerHTML='<thead><tr><th>Kontrakt</th><th>Typ</th><th>Sida</th><th class="r">Antal</th><th class="r">Pris</th><th class="r">SL</th><th class="r">TP</th><th>Lagd</th><th></th></tr></thead>';const tb=el('tbody');
    for(const o of a.orders){const tr=el('tr');tr.innerHTML=`<td>${esc(dispC(o.contract))}</td><td>${o.type==='limit'?'Limit':'Stop'}</td><td class="${o.side>0?'u':'d'}">${o.side>0?'Köp':'Sälj'}</td><td class="r">${o.qty}</td><td class="r">${chart.fmtP(o.price)}</td><td class="r">${o.sl==null?'–':chart.fmtP(o.sl)}</td><td class="r">${o.tp==null?'–':chart.fmtP(o.tp)}</td><td class="dim">${fDs(o.t)} ${fT(o.t)}</td>`;
      const c=el('td');const b=el('button','','Avbryt');b.onclick=()=>paper.cancel(o.id);c.append(b);tr.append(c);tb.append(tr)}t.append(tb);B.append(t)}
  else if(btab==='hist'){if(!a.history.length){B.append(el('div','empty','Inga avslutade affärer än.'));return}
    const t=el('table');t.innerHTML='<thead><tr><th>Stängd</th><th>Kontrakt</th><th>Sida</th><th class="r">Antal</th><th class="r">Ingång</th><th class="r">Utgång</th><th class="r">Resultat</th><th>Orsak</th><th>Av</th></tr></thead>';const tb=el('tbody');
    for(const h of a.history.slice().reverse().slice(0,300)){const tr=el('tr');tr.innerHTML=`<td class="dim">${fDs(h.tOut)} ${fT(h.tOut)}</td><td>${esc(dispC(h.contract))}</td><td class="${h.side>0?'u':'d'}">${h.side>0?'Lång':'Kort'}</td><td class="r">${h.qty}</td><td class="r">${chart.fmtP(h.entry)}</td><td class="r">${chart.fmtP(h.exit)}</td><td class="r ${h.pnl>=0?'u':'d'}">${money(h.pnl,true)}</td><td>${esc(h.reason)}</td><td class="dim">${esc(h.by)}</td>`;tb.append(tr)}t.append(tb);B.append(t)}
  else{const s=st,g=el('div','statgrid');const row=(k,v,c)=>{const d=el('div','stat');d.append(el('span','dim',k));const b=el('b',c||'',v);d.append(b);g.append(d)};
    row('Nettoresultat',money(s.net,true),s.net>=0?'u':'d');row('Avkastning',(s.ret>=0?'+':'')+s.ret.toFixed(2)+'%',s.ret>=0?'u':'d');row('Antal affärer',String(s.n));row('Vinstprocent',s.n?s.winRate.toFixed(1)+'%':'–');
    row('Profit factor',s.n?(isFinite(s.pf)?s.pf.toFixed(2):'∞'):'–');row('Snittvinst',money(s.avgW),'u');row('Snittförlust',money(s.avgL),'d');row('Förväntat per affär',money(s.exp,true),s.exp>=0?'u':'d');
    row('Största nedgång',money(-s.dd)+` (${s.ddPct.toFixed(1)}%)`,'d');row('Bästa affär',money(s.best,true),'u');row('Sämsta affär',money(s.worst,true),'d');
    const ai=s.ai,aw=ai.filter(x=>x.pnl>0).length,an=ai.reduce((t,x)=>t+x.pnl,0);row('AI: affärer / vinst%',ai.length?`${ai.length} / ${(aw/ai.length*100).toFixed(0)}%`:'–');row('AI: resultat',money(an,true),an>=0?'u':'d');
    const yw=s.you.filter(x=>x.pnl>0).length,yn=s.you.reduce((t,x)=>t+x.pnl,0);row('Du: affärer / vinst%',s.you.length?`${s.you.length} / ${(yw/s.you.length*100).toFixed(0)}%`:'–');row('Du: resultat',money(yn,true),yn>=0?'u':'d');
    B.append(g);const cv=el('canvas','eqc');B.append(cv);requestAnimationFrame(()=>drawEquity(cv,a))}
}
function drawEquity(cv,a){const r=cv.getBoundingClientRect(),d=devicePixelRatio||1;cv.width=r.width*d;cv.height=r.height*d;const c=cv.getContext('2d');c.scale(d,d);const W=r.width,Hh=r.height;
  const pts=[[a.created,a.start],...a.equity.slice(1),[Date.now(),paper.equity()]];if(pts.length<2)return;const vs=pts.map(p=>p[1]),lo=Math.min(...vs,a.start),hi=Math.max(...vs,a.start),rg=hi-lo||1;
  const x=i=>8+i/(pts.length-1)*(W-70),y=v=>8+(1-(v-lo)/rg)*(Hh-24);
  c.strokeStyle='#2a2e39';c.beginPath();c.moveTo(8,y(a.start));c.lineTo(W-62,y(a.start));c.stroke();c.fillStyle='#787b86';c.font='11px Inter,sans-serif';c.fillText(money(a.start),W-58,y(a.start)+4);
  const g=c.createLinearGradient(0,0,0,Hh),up=vs[vs.length-1]>=a.start;g.addColorStop(0,up?'rgba(38,166,154,.35)':'rgba(239,83,80,.35)');g.addColorStop(1,'rgba(0,0,0,0)');
  c.beginPath();pts.forEach((p,i)=>i?c.lineTo(x(i),y(p[1])):c.moveTo(x(i),y(p[1])));c.strokeStyle=up?'#26a69a':'#ef5350';c.lineWidth=2;c.stroke();c.lineTo(x(pts.length-1),Hh);c.lineTo(x(0),Hh);c.closePath();c.fillStyle=g;c.fill();
  c.fillStyle=up?'#26a69a':'#ef5350';c.fillText(money(vs[vs.length-1]),W-58,y(vs[vs.length-1])+4)}

/* ---------- sidopaneler ---------- */
const PT={watch:'Bevakningslista',ai:'Kronos AI',bt:'Backtest',news:'Ekonomiska nyheter',demo:'Demokonto',set:'Inställningar'};
document.querySelectorAll('.rail [data-p]').forEach(b=>b.onclick=()=>{if(S.panel===b.dataset.p&&!$('side').classList.contains('closed')){closePanel()}else openPanel(b.dataset.p)});
$('pClose').onclick=closePanel;
function openPanel(p){S.panel=p;S.panelClosed=false;$('side').classList.remove('closed');if(p==='watch'&&Date.now()-(window.__wlT||0)>30000){window.__wlT=Date.now();setTimeout(refreshWl,50)}document.querySelectorAll('.rail [data-p]').forEach(x=>x.classList.toggle('on',x.dataset.p===p));renderPanel();saveS();setTimeout(()=>chart.resize(),30)}
function closePanel(){$('side').classList.add('closed');document.querySelectorAll('.rail [data-p]').forEach(x=>x.classList.remove('on'));S.panelClosed=true;saveS();setTimeout(()=>chart.resize(),30)}
function sec(title){const s=el('div','sec');if(title)s.append(el('h3','',title));return s}
function field(label,input){const f=el('div','field');f.append(el('label','',label),input);return f}
function sel(opts,val,fn){const s=el('select');for(const [v,t,dis] of opts){const o=new Option(t,v);if(dis)o.disabled=true;s.append(o)}s.value=String(val);s.onchange=()=>fn(s.value);return s}
function btn(txt,cls,fn){const b=el('button','btn '+(cls||''),txt);b.onclick=fn;return b}
function renderPanel(){
  if($('side').classList.contains('closed'))return;const P=$('pBody');if(typingIn(P)){P._pending=true;return}$('pTitle').textContent=PT[S.panel]||'';const keep=P.scrollTop;P.textContent='';
  ({watch:pWatch,ai:pAi,bt:pBt,news:pNews,demo:pDemo,set:pSet}[S.panel]||pWatch)(P);P.scrollTop=keep;
}
let WLQ={},wlTimer=null;
const fmtQ=(v,ref)=>v==null||!isFinite(v)?'–':Number(v).toLocaleString('en-US',{minimumFractionDigits:decFor(ref??v),maximumFractionDigits:decFor(ref??v)});
const fmtVol=v=>v==null||!isFinite(v)?'–':v>=1e9?(v/1e9).toFixed(2)+' md':v>=1e6?(v/1e6).toFixed(2)+' M':v>=1e3?(v/1e3).toFixed(1)+' k':String(Math.round(v));
function wlIds(){return [...new Set((S.wl||[]).flatMap(s=>s.items.map(i=>i.id)))]}
async function refreshWl(){
  const ids=wlIds();if(!ids.length)return;
  try{let q;if(DEMO){q=ids.map(id=>{const D=Demo.series(id,S.tf),n=D.c.length,last=D.c[n-1];let j=n-1;while(j>0&&D.t[j]>D.t[n-1]-86400000)j--;const prev=D.c[j];let hi=-Infinity,lo=Infinity,v=0;for(let k=j+1;k<n;k++){hi=Math.max(hi,D.h[k]);lo=Math.min(lo,D.l[k]);v+=D.v[k]||0}return {symbol:id,last,prev,chg:last-prev,pct:(last-prev)/prev*100,high:hi,low:lo,vol:v}})}
    else q=(await api('/api/quotes?symbols='+encodeURIComponent(ids.join(',')))).quotes;
    for(const x of q)if(!x.error)WLQ[x.symbol]=x;}catch(e){}
  if(S.panel==='watch')renderPanel();renderTicker();
  clearTimeout(wlTimer);wlTimer=setTimeout(refreshWl,S.panel==='watch'&&!$('side').classList.contains('closed')?60000:300000);
}
function iconLetters(id,label){const core={XAUUSD:'#e0a800',NQ:'#1e88e5',ES:'#d32f2f'};let h=0;for(const c of String(id))h=(h*31+c.charCodeAt(0))%360;
  const col=core[id]||(/^BF?:/.test(id)?'#f7931a':/=X$/.test(id)?'#3f51b5':/\.ST$/.test(id)?'#00897b':/=F$/.test(id)?'#8d6e63':`hsl(${h},55%,42%)`);
  const i=el('span','wli');i.style.background=col;i.textContent=String(label||id).replace(/[^A-Za-z0-9]/g,'').slice(0,label&&label.length<=3?3:2).toUpperCase();return i}
/* loggor: riktiga bilder från nätet med bokstäver som reserv */
const CUR_CC={USD:'us',EUR:'eu',GBP:'gb',JPY:'jp',AUD:'au',NZD:'nz',CAD:'ca',CHF:'ch',SEK:'se',NOK:'no',DKK:'dk',CNY:'cn',CNH:'cn',HKD:'hk',SGD:'sg',MXN:'mx',ZAR:'za',TRY:'tr',PLN:'pl',INR:'in',BRL:'br',KRW:'kr',CZK:'cz',HUF:'hu',ILS:'il',THB:'th'};
const SE_DOM={'ABB.ST':'abb.com','VOLV-B.ST':'volvogroup.com','VOLV-A.ST':'volvogroup.com','SAAB-B.ST':'saab.com','INVE-B.ST':'investorab.com','INVE-A.ST':'investorab.com','SECU-B.ST':'securitas.com','SEB-A.ST':'sebgroup.com','SEB-C.ST':'sebgroup.com','ERIC-B.ST':'ericsson.com','HM-B.ST':'hm.com','ATCO-A.ST':'atlascopcogroup.com','ATCO-B.ST':'atlascopcogroup.com','EVO.ST':'evolution.com','SWED-A.ST':'swedbank.com','SHB-A.ST':'handelsbanken.com','AZN.ST':'astrazeneca.com','ASSA-B.ST':'assaabloy.com','SAND.ST':'home.sandvik','ESSITY-B.ST':'essity.com','TELIA.ST':'teliacompany.com','NDA-SE.ST':'nordea.com','HEXA-B.ST':'hexagon.com','ALFA.ST':'alfalaval.com','SKF-B.ST':'skf.com','EPI-A.ST':'epiroc.com','BOL.ST':'boliden.com','SCA-B.ST':'sca.com','SINCH.ST':'sinch.com','SPOT':'spotify.com'};
const METAL_SVG=(c1,c2,t)=>`<svg viewBox="0 0 24 24" width="100%" height="100%"><defs><linearGradient id="g${t}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><circle cx="12" cy="12" r="12" fill="url(#g${t})"/><circle cx="12" cy="12" r="8.5" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="1"/><text x="12" y="15.5" text-anchor="middle" font-size="8.5" font-weight="700" font-family="Inter,sans-serif" fill="rgba(0,0,0,.55)">${t}</text></svg>`;
function logoFor(id){id=String(id);const T=id.replace(/^(Y|BF?):/,'');
  if(/^(XAUUSD|BF:XAUUSDT|B:XAUUSDT|B:PAXGUSDT)$/.test(id)||/^(GC|MGC)=F$/.test(T))return {svg:METAL_SVG('#ffe08a','#c9952b','Au')};
  if(/^(SI|SIL)=F$/.test(T))return {svg:METAL_SVG('#f4f6f8','#9aa3ad','Ag')};
  if(/^(HG)=F$/.test(T))return {svg:METAL_SVG('#f0a77a','#a3532c','Cu')};
  if(/^(PL)=F$/.test(T))return {svg:METAL_SVG('#e9edf2','#7f8a96','Pt')};
  if(id==='NQ'||id==='ES'||/^(M?NQ|M?ES|YM|MYM|RTY|M2K|ZN|ZB|ZF|CL|MCL|NG)=F$/.test(T)||/^\^(TNX|GSPC|NDX|IXIC|DJI|VIX|RUT|FVX|TYX)$/.test(T)||T==='DX-Y.NYB')return {flags:['us']};
  if(/^\^(OMX|OMXS30|OMXSPI)$/.test(T))return {flags:['se']};
  if(/^\^(GDAXI)$/.test(T))return {flags:['de']};if(/^\^(FTSE)$/.test(T))return {flags:['gb']};if(/^\^(N225)$/.test(T))return {flags:['jp']};
  let m=/^([A-Z]{3})([A-Z]{3})=X$/.exec(T);if(m&&CUR_CC[m[1]]&&CUR_CC[m[2]])return {flags:[CUR_CC[m[1]],CUR_CC[m[2]]]};
  m=/^([A-Z]{3})=X$/.exec(T);if(m&&CUR_CC[m[1]])return {flags:['us',CUR_CC[m[1]]]};
  if(/^BF?:/.test(id)){const base=T.replace(/(USDT|USDC|FDUSD|BUSD|TUSD|USD|BTC|ETH|BNB|EUR|TRY|BRL)$/,'').toLowerCase();if(base)return {imgs:[`https://cdn.jsdelivr.net/gh/spothq/cryptocurrency-icons@master/32/color/${base}.png`]}}
  if(/^Y:/.test(id)&&!/[=^]/.test(T)){const imgs=[`https://financialmodelingprep.com/image-stock/${encodeURIComponent(T)}.png`];if(SE_DOM[T])imgs.push(`https://www.google.com/s2/favicons?domain=${SE_DOM[T]}&sz=64`);return {imgs}}
  return null}
const LOGO_BAD=new Set();
function icon(id,label){const i=iconLetters(id,label);const L=logoFor(id);if(!L)return i;
  if(L.svg){i.classList.add('logo','svgl');i.innerHTML=L.svg;return i}
  if(DEMO)return i;
  const tryImgs=(urls,box,onFail)=>{const u=urls.find(x=>!LOGO_BAD.has(x));if(!u){onFail&&onFail();return}const im=new Image();im.alt='';im.referrerPolicy='no-referrer';im.decoding='async';
    im.onload=()=>{if(im.naturalWidth<8){LOGO_BAD.add(u);tryImgs(urls,box,onFail);return}box.classList.add('logo');box.textContent='';box.append(im)};im.onerror=()=>{LOGO_BAD.add(u);tryImgs(urls,box,onFail)};im.src=u};
  if(L.flags){const urls=L.flags.map(c=>`https://flagcdn.com/w40/${c}.png`);if(urls.some(u=>LOGO_BAD.has(u)))return i;
    const box=el('span','wli logo flags'+(L.flags.length>1?' two':''));let ok=0;const keep=i.cloneNode(true);
    L.flags.forEach(cc=>{const im=new Image();im.alt='';im.referrerPolicy='no-referrer';im.onload=()=>{ok++};im.onerror=()=>{LOGO_BAD.add(im.src);box.replaceWith(keep)};im.src=`https://flagcdn.com/w40/${cc}.png`;box.append(im)});return box}
  if(L.imgs){tryImgs(L.imgs,i,null);return i}
  return i}
function pWatch(P){
  const cols=WL_COLS.filter(([k])=>S.wlCols[k]);
  const bar=el('div','wlbar');bar.append(btn('+ Lägg till symbol','pri',()=>openSearch(true)),btn('⚙ Kolumner','ghost',e=>menu(e.currentTarget,WL_COLS.map(([k,l])=>({label:l,on:S.wlCols[k],keep:true,fn:()=>{S.wlCols[k]=!S.wlCols[k];saveS();renderPanel()}})))),btn('+ Sektion','ghost',()=>ask('Ny sektion','t.ex. Favoriter','',v=>{if(v){S.wl.push({name:v,open:true,items:[]});saveS();renderPanel()}})));P.append(bar);
  const t=el('table','wl wl2');const th=el('tr');th.append(el('th','','Symbol'));for(const [,l] of cols)th.append(el('th','r',l.replace('Förändring %','%').replace('Förändring','Förändr.').replace('Dagens ','')));const thead=el('thead');thead.append(th);t.append(thead);
  const tb=el('tbody');
  S.wl.forEach((sec,si)=>{
    const hr=el('tr','wlsec');const td=el('td');td.colSpan=cols.length+1;const cap=el('span','caret',sec.open?'▾':'▸');td.append(cap,el('span','',' '+sec.name.toUpperCase()));
    const del=el('button','wlx','🗑');del.title='Ta bort sektionen';del.onclick=e=>{e.stopPropagation();confirmBox(`Ta bort sektionen "${sec.name}"?`,`${sec.items.length} symboler tas bort ur listan.`,()=>{S.wl.splice(si,1);saveS();renderPanel()})};td.append(del);
    hr.append(td);hr.onclick=()=>{sec.open=!sec.open;saveS();renderPanel()};hr.ondblclick=e=>{e.stopPropagation();ask('Byt namn på sektionen','',sec.name,v=>{if(v){sec.name=v;saveS();renderPanel()}})};tb.append(hr);
    if(!sec.open)return;
    sec.items.forEach((it,ii)=>{const q=WLQ[it.id]||QUOTES[it.id],tr=el('tr',it.id===S.symbol?'cur':'');tr.title=`${it.label} · ${it.name||''} (${srcOf(it.id)})`;
      const nm=el('td','nm');const box=el('div','wln');box.append(icon(it.id,it.label),el('b','',it.label));nm.append(box);tr.append(nm);
      const up=q&&q.chg>=0;
      for(const [k] of cols){let v='–',cls='r';if(q){if(k==='last')v=fmtQ(q.last);if(k==='chg'){v=(q.chg>=0?'+':'')+fmtQ(q.chg,q.last);cls+=up?' u':' d'}if(k==='pct'){v=(q.pct>=0?'+':'')+q.pct.toFixed(2)+'%';cls+=up?' u':' d'}if(k==='high')v=fmtQ(q.high,q.last);if(k==='low')v=fmtQ(q.low,q.last);if(k==='vol')v=fmtVol(q.vol)}tr.append(el('td',cls,v))}
      const x=el('button','wlx','✕');x.title='Ta bort ur listan';x.onclick=e=>{e.stopPropagation();sec.items.splice(ii,1);saveS();renderPanel()};tr.lastChild.append(x);
      tr.onclick=()=>setSymbol(it.id,it);
      tr.oncontextmenu=e=>{e.preventDefault();menu(tr,[{label:'Öppna i charten',fn:()=>setSymbol(it.id,it)},{label:'Flytta upp',fn:()=>{if(ii>0){sec.items.splice(ii-1,0,sec.items.splice(ii,1)[0]);saveS();renderPanel()}}},{label:'Flytta ner',fn:()=>{if(ii<sec.items.length-1){sec.items.splice(ii+1,0,sec.items.splice(ii,1)[0]);saveS();renderPanel()}}},
        ...S.wl.filter(x=>x!==sec).map(x=>({label:'Flytta till '+x.name,fn:()=>{x.items.push(sec.items.splice(ii,1)[0]);saveS();renderPanel()}})),{label:'Ta bort ur listan',fn:()=>{sec.items.splice(ii,1);saveS();renderPanel()}}])};
      tb.append(tr)});
  });
  t.append(tb);const wrap=el('div','scroll');wrap.append(t);P.append(wrap);
  const q=WLQ[S.symbol]||QUOTES[S.symbol];const inf=symInfo(S.symbol);const s2=sec('');const head=el('div','wlhead');head.append(icon(S.symbol,inf.name));const hn=el('div');hn.append(el('b','',inf.name),el('div','small',`${inf.label} · ${srcOf(S.symbol)}`));head.append(hn);s2.append(head);
  if(q){const big=el('div','big',fmtQ(q.last));big.style.color='var(--ink)';const ch=el('div','chg '+(q.chg>=0?'u':'d'),`${q.chg>=0?'+':''}${fmtQ(q.chg,q.last)}  (${q.pct>=0?'+':''}${q.pct.toFixed(2)}%)`);s2.append(big,ch);
    if(q.high!=null&&q.low!=null)s2.append(rowKV('Dagens intervall',`${fmtQ(q.low,q.last)} – ${fmtQ(q.high,q.last)}`));if(q.vol)s2.append(rowKV('Volym',fmtVol(q.vol)))}
  if(chart.D)s2.append(rowKV('Candles att bläddra i',chart.D.t.length.toLocaleString('sv-SE')));
  s2.append(el('div','small','Aktier, index och valutor från Yahoo Finance (kan vara fördröjda), krypto och Binance-terminer från Binance. Förändring mot föregående stängning (krypto: senaste 24 h).'));P.append(s2);
}
/* ---------- symbolsök ---------- */
let searchSeq=0;
function openSearch(addMode){
  const M=$('modal'),B=$('mbox');B.textContent='';B.classList.add('wide');
  B.append(el('h3','',addMode?'Lägg till symbol':'Sök symbol'));
  const inp=el('input','inp');inp.placeholder='Sök aktie, index, valuta, termin eller krypto – t.ex. AAPL, Volvo, EURUSD, BTC, ^OMX';B.append(inp);
  const secSel=sel((S.wl||[]).map((x,i)=>[i,'Lägg till i: '+x.name]),0,()=>{});secSel.className='inp';secSel.style.marginTop='8px';B.append(secSel);
  const list=el('div','srch');B.append(list);
  const acts=el('div','acts');acts.append(btn('Stäng','',()=>{M.hidden=true;B.classList.remove('wide')}));B.append(acts);
  const row=r=>{const d=el('div','sr');d.append(icon(r.id,r.symbol));const tx=el('div','st2');tx.append(el('b','',r.symbol),el('span','',r.name));d.append(tx,el('span','sx',`${r.type||''} · ${r.exch||r.src}`));
    const add=el('button','chip','+');add.title='Lägg till i bevakningslistan';add.onclick=e=>{e.stopPropagation();const secI=+secSel.value||0;if(!S.wl[secI])S.wl.push({name:'Min lista',open:true,items:[]});
      if(!wlIds().includes(r.id)){S.wl[secI].items.push({id:r.id,label:r.symbol.replace(/=X$|=F$|^\^/,'').replace(/USDT$/,r.src==='Binance'&&r.type&&r.type.startsWith('Krypto')?'USD':'USDT'),name:r.name});saveS();refreshWl()}add.textContent='✓';toast(`${r.symbol} tillagd`,'ok')};
    d.append(add);d.onclick=()=>{M.hidden=true;B.classList.remove('wide');setSymbol(r.id,{label:r.symbol.replace(/=X$|^\^/,''),name:r.name})};return d};
  const showDefault=()=>{list.textContent='';list.append(el('div','small','Din bevakningslista:'));for(const it of (S.wl||[]).flatMap(s=>s.items))list.append(row({id:it.id,symbol:it.label,name:it.name,type:'',exch:srcOf(it.id)}))};
  let tmr=null;inp.oninput=()=>{clearTimeout(tmr);const q=inp.value.trim();if(!q){showDefault();return}tmr=setTimeout(async()=>{const my=++searchSeq;list.textContent='';list.append(el('div','small','Söker…'));
    let res=[];try{res=DEMO?[{id:'Y:'+q.toUpperCase(),symbol:q.toUpperCase(),name:q.toUpperCase()+' (exempel)',type:'Aktie',exch:'Exempel',src:'Yahoo'},{id:'B:'+q.toUpperCase()+'USDT',symbol:q.toUpperCase()+'USDT',name:'Krypto (exempel)',type:'Krypto (spot)',exch:'Binance',src:'Binance'}]:(await api('/api/search?q='+encodeURIComponent(q))).results}catch(e){res=[]}
    if(my!==searchSeq)return;list.textContent='';
    if(!res.length){list.append(el('div','small','Inga träffar. Tips: Yahoo-tickers som AAPL, VOLV-B.ST, EURUSD=X, GC=F, ^OMX – eller Binance-par som BTCUSDT.'));const raw=q.toUpperCase();list.append(row({id:'Y:'+raw,symbol:raw,name:'Öppna som Yahoo-ticker',type:'',exch:'Yahoo'}))}
    else for(const r of res)list.append(row(r));},300)};
  inp.onkeydown=e=>{if(e.key==='Enter'){const f=list.querySelector('.sr');if(f)f.click()}if(e.key==='Escape'){M.hidden=true;B.classList.remove('wide')}};
  showDefault();M.hidden=false;setTimeout(()=>inp.focus(),30);
}
const rowKV=(k,v,cls)=>{const r=el('div','row');r.append(el('span','dim',k));r.append(el('span','v '+(cls||''),v));return r};
function modelFields(P){
  const g=el('div','grid2');
  g.append(field('Modell',sel([['Kronos-mini','Mini · snabb'],['Kronos-small','Small · noggrannare']],S.model,v=>{S.model=v;if(v!=='Kronos-mini'&&S.context>512)S.context=512;saveS();renderPanel()})));
  g.append(field('Antal vägar',sel([[10,'10 vägar'],[20,'20 vägar'],[50,'50 vägar'],[100,'100 vägar']],S.samples,v=>{S.samples=+v;saveS()})));P.append(g);
  P.append(field('Hur många candles Kronos tittar på',sel([[256,'256 · snabbast'],[512,'512 · standard'],[1024,'1024 · mer historik (bara Mini)',S.model!=='Kronos-mini'],[2048,'2048 · max (bara Mini, långsammast)',S.model!=='Kronos-mini']],S.context,v=>{S.context=+v;saveS()})));
}
function pAi(P){
  const s=sec('Prognos');modelFields(s);
  const b=btn(running?'Kronos räknar…':'✦ Kör prognos nu','pri',()=>runForecast());b.disabled=running;s.append(b);
  const sw=el('label','switch');sw.append(el('span','','Ny prognos automatiskt vid varje ny candle'));const cb=el('input');cb.type='checkbox';cb.checked=S.autoForecast;cb.onchange=()=>{S.autoForecast=cb.checked;saveS()};sw.append(cb);s.append(sw);P.append(s);
  if(FC&&FC.symbol===S.symbol&&FC.interval===S.tf){const r=FC,up=r.k.up/r.k.n*100,s2=sec(`Senaste prognos · ${r.interval} · ${r.model}`);
    s2.append(el('div','small',`Från ${fDs(r.t0)} ${fT(r.t0)} · ${r.context} candles · ${r.samples} vägar · ${fmtSec(r.elapsed)}`));
    const big=el('div','big',chart.fmtP(r.k.med));s2.append(el('div','dim','Median om 24 candles'),big);
    s2.append(rowKV('Högt läge (p90)',chart.fmtP(r.k.p90),'u'),rowKV('Lågt läge (p10)',chart.fmtP(r.k.p10),'d'),rowKV('Vägar upp / ner',`${r.k.up} / ${r.k.n-r.k.up}`),rowKV('Riktning',`${up>=50?'↗ upp':'↘ ner'} (${Math.round(Math.max(up,100-up))}% av vägarna)`,up>=50?'u':'d'));
    const m=el('div','meter');const i=el('i');i.style.width=Math.abs(up-50)*2+'%';i.style.background=up>=50?'#26a69a':'#ef5350';m.append(i);s2.append(el('div','small','Säkerhet i riktningen'),m);
    if(r.real!=null)s2.append(rowKV('Facit',`${chart.fmtP(r.real)} · ${r.k.dir?'rätt':'fel'} riktning`,r.k.dir?'u':'d'));
    s2.append(rowKV('Slumpmodellens median',chart.fmtP(r.b.med),'dim'));P.append(s2)}
  else P.append(Object.assign(el('div','empty','Ingen prognos för den här marknaden och tidsramen än. Tryck på "Kör prognos".')));
  const s3=sec('Live-facit · dina sparade prognoser');
  if(LIVE&&LIVE.items&&LIVE.items.length){const L=LIVE;s3.append(rowKV('Rättade / väntar',`${L.done} / ${L.pending}`),rowKV('Riktning rätt: Kronos / slump',`${pct(L.k_dir,L.done)} / ${pct(L.b_dir,L.done)}`,L.k_dir>L.b_dir?'u':''),rowKV('Inom p10–p90: Kronos / slump',`${pct(L.k_hit,L.done)} / ${pct(L.b_hit,L.done)}`));
    const t=el('table');t.innerHTML='<thead><tr><th>Från</th><th class="r">Pris</th><th class="r">Median</th><th>Resultat</th></tr></thead>';const tb=el('tbody');for(const it of L.items.slice(-8).reverse()){const tr=el('tr');tr.innerHTML=`<td class="dim">${fDs(it.t0)} ${fT(it.t0)}</td><td class="r">${chart.fmtP(it.p0)}</td><td class="r">${chart.fmtP(it.k.med)}</td><td class="${it.real==null?'dim':it.k_dir?'u':'d'}">${it.real==null?'väntar':it.k_dir?'rätt':'fel'}</td>`;tb.append(tr)}t.append(tb);s3.append(t)}
  else s3.append(el('div','small','Varje live-prognos sparas och rättas automatiskt när 24 candles har passerat. Här ser du hur bra Kronos är på riktigt, inte bara i backtest.'));
  P.append(s3);
  if(aiLog.length){const s4=sec('AI-logg');for(const l of aiLog.slice(-10).reverse())s4.append(el('div','small',`${fDs(l.t)} ${fT(l.t)} · ${l.txt}`));P.append(s4)}
}
function pBt(P){
  const s=sec(`Backtest · ${S.symbol} ${S.tf}`);const chips=el('div','chips');
  for(const n of BT_N){const c=el('button','chip'+(S.btN===n?' on':''),String(n));c.onclick=()=>{S.btN=n;saveS();renderPanel()};chips.append(c)}
  s.append(el('div','small','Antal backtest (prognoser som jämförs med vad som faktiskt hände):'),chips,el('div','',''));modelFields(s);
  const est=estimate();s.append(el('div','small',`Uppskattad tid: ${est}. Tidpunkterna sprids jämnt över hela historiken.`));
  if(btJob||BT&&BT.running){const p=BT.progress||{k:0,n:S.btN};const pr=el('div','prog');const i=el('i');i.style.width=(p.n?p.k/p.n*100:0)+'%';pr.append(i);
    s.append(pr,rowKV('Klart',`${p.k} av ${p.n}`),rowKV('Tid hittills',fmtSec(p.elapsed??(Date.now()-BT.started)/1000)),rowKV('Kvar ungefär',fmtSec(p.eta)),btn('Avbryt','ghost',cancelBacktest))}
  else s.append(btn(`⟲ Starta ${S.btN} backtest`,'pri',startBacktest));
  P.append(s);
  if(BT&&BT.rows.length&&BT.symbol===S.symbol&&BT.interval===S.tf){const st=btStats(BT.rows),gr=grade(st.n,st.kd);const s2=sec(BT.running?'Resultat hittills':'Resultat');
    const head=el('div','row');head.style.justifyContent='flex-start';const G=el('div','grade',gr.g);G.style.background=gr.c+'22';G.style.color=gr.c;G.style.border='1px solid '+gr.c;head.append(G,el('div','',gr.t));s2.append(head);
    const bar=(lab,a,b)=>{s2.append(rowKV(lab,`Kronos ${pct(a,st.n)} · slump ${pct(b,st.n)}`,a>b?'u':a<b?'d':''));const m=el('div','meter');const i=el('i');i.style.width=(st.n?a/st.n*100:0)+'%';i.style.background='#2ee6c5';m.append(i);s2.append(m)};
    bar('Riktning rätt (viktigast)',st.kd,st.bd);bar('Inom p10–p90 (HIT)',st.kh,st.bh);
    s2.append(rowKV('Bandbredd p10–p90',`Kronos ${st.kw.toFixed(2)}% · slump ${st.bw.toFixed(2)}%`));
    if(st.sn)s2.append(rowKV('När ≥65% av vägarna är överens',`${pct(st.sd,st.sn)} rätt (${st.sn} st)`,st.sd/st.sn>.5?'u':'d'));
    s2.append(rowKV('Om du följt riktningen varje gång',`${st.sig>=0?'+':''}${st.sig.toFixed(2)}% totalt (före avgifter)`,st.sig>=0?'u':'d'));
    s2.append(rowKV('Total tid',fmtSec(BT.running?(Date.now()-BT.started)/1000:BT.seconds)));
    if(!BT.running&&st.n<BT.n)s2.append(el('div','small',`Du valde ${BT.n}, men historiken på ${BT.interval} räcker till ${st.n} backtest utan att prognoserna överlappar varandra (överlapp skulle ge missvisande siffror). Välj en kortare tidsram för fler.`));
    const t=el('table');t.innerHTML='<thead><tr><th>Från</th><th>Gissning</th><th class="r">Utfall</th><th>Resultat</th></tr></thead>';const tb=el('tbody');
    for(const r of BT.rows.slice().reverse().slice(0,60)){const tr=el('tr');tr.style.cursor='pointer';if(r===btSel)tr.style.background='rgba(41,98,255,.12)';tr.innerHTML=`<td class="dim">${fDs(r.t0)} ${fT(r.t0)}</td><td class="${r.k.med>r.p0?'u':'d'}">${r.k.med>r.p0?'↗ upp':'↘ ner'} ${Math.round(Math.max(r.k.up,r.k.n-r.k.up)/r.k.n*100)}%</td><td class="r ${(r.k.move||0)>=0?'u':'d'}">${(r.k.move||0)>=0?'+':''}${(r.k.move||0).toFixed(2)}%</td><td class="${r.k.dir?'u':'d'}">${r.k.dir?'rätt':'fel'}</td>`;
      tr.onclick=()=>{btSel=r;chart.goToTime(r.t0+chart.step*12);renderPanel()};tb.append(tr)}t.append(tb);s2.append(el('div','small','Klicka på en rad (eller en triangel längst ner i charten) för att se prognosen.'),t);P.append(s2)}
  const runs=NATT.filter(r=>r.rows&&r.rows.length).slice(-10).reverse();if(runs.length){const s3=sec('Tidigare körningar');const t=el('table');t.innerHTML='<thead><tr><th>Datum</th><th>Marknad</th><th class="r">Antal</th><th class="r">Riktning K/S</th><th class="r">Tid</th></tr></thead>';const tb=el('tbody');
    for(const r of runs){const st=btStats(r.rows);const tr=el('tr');tr.innerHTML=`<td class="dim">${fDs(r.date)}</td><td>${esc(r.symbol)} ${esc(r.interval)}</td><td class="r">${st.n}</td><td class="r ${st.kd>st.bd?'u':st.kd<st.bd?'d':''}">${pct(st.kd,st.n)} / ${pct(st.bd,st.n)}</td><td class="r dim">${r.seconds?fmtSec(r.seconds):'–'}</td>`;tb.append(tr)}t.append(tb);s3.append(t,el('div','small','K = Kronos, S = slumpmodellen. Nattkörningar (nattkorning.bat) visas också här.'));P.append(s3)}
}
let speedRef=null;
function estimate(){let per=S.model==='Kronos-mini'?20:300;if(FC&&FC.elapsed&&FC.model===S.model)per=FC.elapsed*(20/FC.samples)*(512/Math.max(64,FC.context));const f=S.samples/20*(S.context/512);const s=per*f*S.btN;return DEMO?'några sekunder (förhandsvisning)':'ca '+fmtSec(s)+(FC&&FC.elapsed?' (baserat på din senaste prognos)':' (gissning tills du kört en prognos)')}
function pNews(P){
  const f=el('div','chips');const ch=(label,key,col)=>{const c=el('button','chip'+(S.news[key]?' on':''));c.innerHTML=(col?`<span style="color:${col}">■</span> `:'')+esc(label);c.onclick=()=>{S.news[key]=!S.news[key];saveS();chart.invalidate();renderPanel()};f.append(c)};
  ch('Bara USD','usd');ch('Röd','High','#f23645');ch('Orange','Medium','#ff9800');ch('Gul','Low','#ffeb3b');P.append(f);
  P.append(el('div','small',(NEWS.error?'Kunde inte uppdatera just nu – visar sparade nyheter. ':'')+'Tider i din tidszon. Källa: Forex Factorys kalender. Klicka på en nyhet för att visa den i charten.'));
  const nb=el('button','btn ghost','🔔 Aktivera aviseringar 15 min före röda nyheter');nb.style.margin='8px 0';nb.onclick=async()=>{try{await Notification.requestPermission();toast('Aviseringar: '+Notification.permission)}catch(e){toast('Webbläsaren tillåter inte aviseringar här','err')}};if('Notification' in window&&Notification.permission==='default')P.append(nb);
  const list=visNews(),now=Date.now();if(!list.length){P.append(el('div','empty','Inga nyheter med valda filter.'));return}
  const nextT=(list.find(e=>e.t>now)||{}).t;let day='';const from=now-3*86400000;
  for(const e of list){if(e.t<from)continue;const dd=fD(e.t);if(dd!==day){day=dd;P.append(el('div','day',dd))}
    const b=el('button','ev'+(e.t<now?' past':'')+(e.t===nextT?' next':'')+(e===selNews?' sel':''));const dt=el('span','dt');dt.style.background=(IMP[e.impact]||IMP.Holiday).c;
    const ti=el('span','ti');ti.append(el('span','',e.title+(e.t===nextT?' · nästa':'')),el('span','fp',[e.forecast&&'prognos '+e.forecast,e.previous&&'förra '+e.previous].filter(Boolean).join(' · ')));
    b.append(dt,el('span','tm',fT(e.t)),el('span','cc',e.country),ti);b.onclick=()=>{selNews=selNews===e?null:e;if(selNews){const i=chart.indexAt(e.t);if(i<chart.iOf(0)||i>chart.iOf(chart.pw))chart.goToTime(e.t)}chart.invalidate();renderPanel()};P.append(b)}
}
function pDemo(P){
  const st=paper.state,a=paper.acc;
  const s0=sec('Konto');const g0=el('div','grid2');
  const mk=(m,l)=>{const b=btn(l,st.mode===m?'pri':'',()=>{if(m==='replay'&&!replay){enterReplay()}else if(m==='live'&&replay){exitReplay()}else paper.setMode(m);renderPanel()});return b};
  g0.append(mk('live','Live'),mk('replay','Replay'));s0.append(g0,el('div','small','Live = riktiga priser just nu. Replay = spela upp historiken candle för candle, som FX Replay. Kontona är separata.'));
  s0.append(rowKV('Eget kapital',money(paper.equity())),rowKV('Saldo',money(a.balance)),rowKV('Startkapital',money(a.start)),rowKV('Resultat',`${money(paper.equity()-a.start,true)} (${((paper.equity()-a.start)/a.start*100).toFixed(2)}%)`,paper.equity()>=a.start?'u':'d'),rowKV('Använd marginal (ungefär)',money(paper.marginUsed())));
  const g=el('div','grid3');for(const v of [25000,50000,100000]){g.append(btn(`$${v/1000}k`,'ghost',()=>confirmBox(`Nytt ${st.mode==='replay'?'replay':'live'}konto på $${v.toLocaleString('en-US')}?`,'Alla positioner, order och all historik på det här kontot nollställs.',()=>{paper.reset(v);toast('Nytt konto: '+money(v),'ok')})))}
  s0.append(el('div','small','Starta om med ny storlek:'),g,btn('Egen storlek…','ghost',()=>ask('Kontostorlek i USD','t.ex. 75000','',v=>{const n=Math.round(+String(v).replace(/[^\d.]/g,''));if(n>=1000&&n<=100000000){paper.reset(n);toast('Nytt konto: '+money(n),'ok')}else if(v)toast('Ange ett belopp mellan 1 000 och 100 000 000','err')})));P.append(s0);
  // orderbiljett
  const s=sec(`Handla · ${S.symbol}`);const cs=paper.contractsFor(S.symbol);
  if(!T.contract||!cs.includes(T.contract))T.contract=(cs.includes(st.ai.contract[S.symbol])?st.ai.contract[S.symbol]:null)||(cs[1]||cs[0]);
  if(!T.contract){s0.append(el('div','small','Laddar pris för den här marknaden…'));P.append(s0);return}
  const g1=el('div','grid2');g1.append(field('Kontrakt',sel(cs.map(c=>[c,Paper.SPECS[c].name]),T.contract,v=>{T.contract=v;renderPanel()})));
  const q=el('input','inp');q.type='number';q.min=1;q.value=T.qty;q.oninput=()=>T.qty=Math.max(1,Math.floor(+q.value||1));g1.append(field('Antal kontrakt',q));s.append(g1);
  const sp=Paper.SPECS[T.contract],cur=paper.price(S.symbol);
  s.append(el('div','small',`$${sp.pv} per 1,00 i pris · tick ${sp.tick} = $${(sp.pv*sp.tick).toFixed(2)} · avgift ca $${sp.comm} tur och retur · marginal ca $${sp.marg.toLocaleString('en-US')}/st`));
  const g2=el('div','grid2');g2.append(field('Ordertyp',sel([['market','Marknad'],['limit','Limit'],['stop','Stop']],T.type,v=>{T.type=v;renderPanel()})));
  const pr=el('input','inp');pr.type='number';pr.step=sp.tick;pr.placeholder=cur?chart.fmtP(cur).replace(/,/g,''):'';pr.value=T.price??'';pr.disabled=T.type==='market';pr.oninput=()=>T.price=pr.value===''?null:+pr.value;g2.append(field('Pris (limit/stop)',pr));s.append(g2);
  const g3=el('div','grid2');const sl=el('input','inp');sl.type='number';sl.min=0;sl.placeholder='t.ex. 20';sl.value=T.slPts??'';sl.oninput=()=>T.slPts=sl.value===''?null:+sl.value;
  const tp=el('input','inp');tp.type='number';tp.min=0;tp.placeholder='t.ex. 40';tp.value=T.tpPts??'';tp.oninput=()=>T.tpPts=tp.value===''?null:+tp.value;
  g3.append(field('Stop loss (punkter)',sl),field('Take profit (punkter)',tp));s.append(g3);
  const risk=T.slPts?T.slPts*sp.pv*T.qty:null;s.append(el('div','small',risk?`Risk om stop loss träffas: ca ${money(risk)} (${(risk/paper.equity()*100).toFixed(2)}% av kontot)`:'Tips: sätt alltid en stop loss.'));
  const g4=el('div','grid2');g4.append(btn(`Köp ${cur?'@ '+chart.fmtP(cur):''}`,'buy',()=>ticket(1)),btn(`Sälj ${cur?'@ '+chart.fmtP(cur):''}`,'sell',()=>ticket(-1)));s.append(g4);P.append(s);
  // AI
  const A=st.ai,s2=sec('AI handlar åt dig');
  const sw=el('label','switch');sw.append(el('span','',A.on?'AI är PÅ – handlar på Kronos-prognoser':'AI är av'));const cb=el('input');cb.type='checkbox';cb.checked=A.on;cb.onchange=()=>{A.on=cb.checked;paper.changed();toast(A.on?(replay?'AI handlar nu under replay':'AI handlar vid varje ny candle'):'AI avstängd');renderPanel();if(A.on&&!replay)aiTick()};sw.append(cb);s2.append(sw);
  const ga=el('div','grid2');const num=(label,key,min,max,stp)=>{const i=el('input','inp');i.type='number';i.min=min;i.max=max;i.step=stp||1;i.value=A[key];i.onchange=()=>{A[key]=Math.max(min,Math.min(max,+i.value||min));paper.changed()};return field(label,i)};
  ga.append(num('Krävd säkerhet (% av vägarna)','threshold',51,95),num('Risk per affär (% av kontot)','riskPct',.1,10,.1),num('Max antal kontrakt','maxQty',1,100),num('Replay: prognos var X:e candle','every',1,50));
  ga.append(num('Riktmål vid kvantil (%)','tpQ',55,95),num('Stop loss vid kvantil (%)','slQ',5,45));s2.append(ga);
  const rrOpts=[['auto','Auto: AI väljer 1:1 – 1:5'],...[1,1.5,2,2.5,3,4,5].map(k=>['f'+k,'Alltid 1:'+k])];
  s2.append(field('Risk/reward (stop loss : take profit)',sel(rrOpts,A.rrMode==='fixed'?'f'+(+A.rrFixed||2):'auto',v=>{if(v==='auto')A.rrMode='auto';else{A.rrMode='fixed';A.rrFixed=+v.slice(1)}paper.changed();renderPanel()})));
  if(A.rrMode!=='fixed'){const g=el('div','grid2');const rr=[1,1.5,2,2.5,3,3.5,4,4.5,5].map(k=>[String(k),'1:'+k]);
    g.append(field('Minst',sel(rr,String(A.rrMin||1),v=>{A.rrMin=+v;if(A.rrMax<A.rrMin)A.rrMax=A.rrMin;paper.changed();renderPanel()})),field('Högst',sel(rr,String(A.rrMax||5),v=>{A.rrMax=+v;if(A.rrMin>A.rrMax)A.rrMin=A.rrMax;paper.changed();renderPanel()})));s2.append(g)}
  s2.append(field('AI:ns kontrakt för '+S.symbol,sel(cs.map(c=>[c,c]),A.contract[S.symbol]||(cs[1]||cs[0]),v=>{A.contract[S.symbol]=v;paper.changed()})));
  s2.append(el('div','small','Så tänker AI:n: om minst så många procent av Kronos-vägarna pekar åt samma håll köper eller säljer den. Stop loss sätts bortom där de flesta vägarna går emot på vägen, men aldrig längre bort än målet. Take profit blir alltid 1:1 till 1:5 gånger stoppavståndet: AI:n spelar upp varje Kronos-väg och väljer det förhållande som ger bäst snittresultat (vad som träffas först, stop eller mål). Ger inget förhållande plus avstår den, storleken räknas från risken, och affären stängs efter 24 candles om inget träffats. En affär i taget per marknad.'));P.append(s2);
  if(aiLog.length){const s4=sec('AI-logg');for(const l of aiLog.slice(-12).reverse())s4.append(el('div','small',`${fDs(l.t)} ${fT(l.t)} · ${l.txt}`));P.append(s4)}
  const s5=sec('Övrigt');const sw2=el('label','switch');sw2.append(el('span','','Räkna med avgifter (kommission)'));const c2=el('input');c2.type='checkbox';c2.checked=st.commission;c2.onchange=()=>{st.commission=c2.checked;paper.changed()};sw2.append(c2);s5.append(sw2);
  s5.append(el('div','small','Live-kontot handlar på Yahoos senaste pris (kan vara fördröjt). Replay-kontot fylls candle för candle. Om både stop loss och take profit nås i samma candle räknas stop loss först (försiktigt).'));P.append(s5);
}
const T={qty:1,type:'market',price:null,slPts:null,tpPts:null,contract:null};
function ticket(side){
  const cur=paper.price(S.symbol);if(cur==null)return toast('Inget pris än','err');if(replay&&replay.picking)return toast('Välj först var replay ska börja','err');
  const base=T.type==='market'?cur:T.price;if(base==null)return toast('Ange pris för limit/stop','err');
  try{paper.place({contract:T.contract,side,qty:T.qty,type:T.type,price:T.type==='market'?null:T.price,sl:T.slPts?base-side*T.slPts:null,tp:T.tpPts?base+side*T.tpPts:null},nowT())}catch(e){toast(e.message,'err')}
}
function pSet(P){
  const s=sec('Tema och färger');const g=el('div','grid2');g.append(btn('Mörkt (TradingView)','ghost',()=>{S.theme='dark';S.colors=null;applyColors();saveS();renderPanel()}),btn('Ljust','ghost',()=>{S.theme='light';S.colors=null;applyColors();saveS();renderPanel()}));s.append(g);
  const presets={'Klassisk grön/röd':{up:'#26a69a',down:'#ef5350'},'Blå/röd':{up:'#2962ff',down:'#f23645'},'Vit/svart':{up:'#ffffff',down:'#000000'},'Ljusblå (som din TV)':{up:'#5b9cf6',down:'#1e3a8a'}};
  const pc=el('div','chips');pc.style.margin='8px 0';for(const [n,v] of Object.entries(presets)){const b=el('button','chip',n);b.onclick=()=>{S.colors=Object.assign({},S.colors,{up:v.up,down:v.down,wickUp:v.up,wickDown:v.down,borderUp:v.up,borderDown:v.down});applyColors();saveS();renderPanel()};pc.append(b)}s.append(pc);
  const C=chart.colors,box=el('div','colors');const pick=(label,key)=>{box.append(el('span','',label));box.append(cpick(()=>chart.colors[key],v=>{S.colors=Object.assign({},S.colors,{[key]:v});applyColors();saveS()}))};
  pick('Candle upp (kropp)','up');pick('Candle ner (kropp)','down');pick('Veke upp','wickUp');pick('Veke ner','wickDown');pick('Kant upp','borderUp');pick('Kant ner','borderDown');pick('Bakgrund','bg');pick('Rutnät','grid');pick('Text på axlar','text');pick('Linje (linje-/ytdiagram)','line');
  s.append(box);{const b=btn('⚙ Alla inställningar för charten…','',()=>openChartSettings());b.style.marginTop='8px';s.append(b)}P.append(s);
  const su=sec('Navigering och paneler');const pu=el('div','chips');pu.style.marginBottom='8px';
  for(const n of Object.keys(UI_PRESETS)){const b=el('button','chip',n);b.onclick=()=>{S.ui=Object.assign({},UI_PRESETS[n]);applyUi();saveS();renderPanel()};pu.append(b)}su.append(pu);
  const U=Object.assign({},UI_PRESETS['TradingView mörk'],S.ui||{}),ub=el('div','colors');
  for(const [k,l] of [['bg','Bakgrund (menyer och paneler)'],['bg2','Rutor och knappar'],['bg3','Markerat / hovring'],['sep','Avgränsare mellan delar'],['line','Linjer och kanter'],['ink','Text'],['dim','Svag text'],['blue','Accentfärg']]){
    ub.append(el('span','',l));const i=el('input');i.type='color';i.value=U[k];i.oninput=()=>{S.ui=Object.assign({},U,S.ui||{},{[k]:i.value});applyUi();saveS()};ub.append(i)}
  su.append(ub,el('div','small','Gäller toppmenyn, verktygsraden, sidopanelerna och handelspanelen. Chartens egna färger ställer du in ovanför.'));P.append(su);
  const s2=sec('Chart');const sw=(label,key,fn)=>{const w=el('label','switch');w.append(el('span','',label));const c=el('input');c.type='checkbox';c.checked=!!S[key];c.onchange=()=>{S[key]=c.checked;fn&&fn(c.checked);chart.invalidate();saveS()};w.append(c);s2.append(w)};
  sw('Volym','volume',()=>applyInd());sw('Sessioner','sessions',()=>applyInd());{const b=btn('⚙ Indikatorer och sessioner…','',()=>openInd());b.style.margin='6px 0';s2.append(b);const b2=btn('👁 Text i charten (bocka i/ur)…','',e=>legendMenu(e.currentTarget));b2.style.margin='0 0 6px';s2.append(b2)}sw('Rutnät','grid',v=>chart.showGrid=v);sw('Nyhetslinjer i charten','newsLines');sw('Slumpmodell i prognosen','showBase');sw('Backtest-markörer','btMarks');P.append(s2);
  const s3=sec('Mobil');if(INFO.mobile_url){s3.append(el('div','',`Öppna på telefonen (samma wifi):`));const u=el('div','big',INFO.mobile_url);u.style.fontSize='18px';u.style.color='#6d9bff';s3.append(u)}
  else s3.append(el('div','small','Vill du använda appen på telefonen? Starta med start-mobil.bat på datorn (samma wifi). Då visas adressen här. Första gången frågar Windows om brandväggen – välj Tillåt.'));P.append(s3);
  const s4=sec('Kortkommandon');for(const [k,v] of [['Scrollhjul','zooma'],['Dra i charten','bläddra i tiden'],['Dra på prisaxeln','ändra skala (dubbelklick = auto)'],['Dubbelklick på tidsaxeln','till senaste candle'],['P','kör prognos'],['R','replay på/av'],['Mellanslag / →','replay: spela / ett steg'],['Alt+T / H / J / V / F','trendlinje / horisontell / stråle / vertikal / fib'],['Alt+Shift+R','rektangel'],['Delete','ta bort vald ritning'],['Ctrl+Z / Ctrl+Y','ångra / gör om'],['Esc','avbryt ritning']])s4.append(rowKV(k,v));P.append(s4);
  const s5=sec('Om');s5.append(el('div','small',`Kronos Forecast ${INFO.version||'3.0'}${DEMO?' · förhandsvisning med påhittad data':INFO.mock?' · testläge':''}. Priser: Yahoo Finance. Nyheter: Forex Factory. AI: Kronos (öppen källkod, MIT). Allt körs gratis på din dator. Detta är ett lärprojekt och ingen finansiell rådgivning – ingen modell kan garantera vinster.`));P.append(s5);
}

document.addEventListener('focusout',()=>setTimeout(()=>{if($('bBody')._pending&&!typingIn($('bBody'))){$('bBody')._pending=false;renderBottom()}if($('pBody')._pending&&!typingIn($('pBody'))){$('pBody')._pending=false;renderPanel()}},50));
/* ---------- små dialoger ---------- */
function toast(t,kind){const T=$('toast');T.textContent=t;T.className='toast'+(kind?' '+kind:'');T.hidden=false;clearTimeout(T._t);T._t=setTimeout(()=>T.hidden=true,4200)}
function ask(title,ph,val,cb){const M=$('modal'),B=$('mbox');B.textContent='';B.append(el('h3','',title));const i=el('input','inp');i.placeholder=ph||'';i.value=val||'';B.append(i);
  const acts=el('div','acts');const ok=btn('OK','pri',()=>{M.hidden=true;cb(i.value)}),no=btn('Avbryt','',()=>{M.hidden=true;cb(null)});acts.append(no,ok);B.append(acts);M.hidden=false;setTimeout(()=>i.focus(),30);i.onkeydown=e=>{if(e.key==='Enter')ok.click();if(e.key==='Escape')no.click()}}
function confirmBox(title,text,fn){const M=$('modal'),B=$('mbox');B.textContent='';B.append(el('h3','',title),el('div','small',text));const acts=el('div','acts');acts.append(btn('Avbryt','',()=>M.hidden=true),btn('Ja','pri',()=>{M.hidden=true;fn()}));B.append(acts);M.hidden=false}
function note(){}

/* ---------- tangenter ---------- */
document.addEventListener('keydown',e=>{if(e.key==='Escape'){if(!$('modal').hidden&&!/INPUT/.test((e.target||{}).tagName||'')){$('modal').hidden=true}hideMenu();closeFly()}});
document.addEventListener('keydown',e=>{const tag=(e.target&&e.target.tagName)||'';if(/INPUT|TEXTAREA|SELECT/.test(tag)||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='p'||e.key==='P'){runForecast();e.preventDefault()}
  else if(e.key==='r'||e.key==='R'){toggleReplay();e.preventDefault()}
  else if(replay&&e.key===' '){e.preventDefault();replay.playing?pauseReplay():playReplay()}
  else if(replay&&e.key==='ArrowRight'){e.preventDefault();pauseReplay();const r=replayStep(1);if(r==='ai')aiTick()}
  else if(replay&&e.key==='ArrowLeft'){e.preventDefault();pauseReplay();replayStep(-1)}
  else if(!replay&&e.key==='ArrowLeft'){chart.pan(80)}else if(!replay&&e.key==='ArrowRight'){chart.pan(-80)}
  else if(e.key==='+'||e.key==='='){chart.zoom(1.2)}else if(e.key==='-'){chart.zoom(1/1.2)}});
$('btnUndo').onclick=()=>draw.undo();$('btnRedo').onclick=()=>draw.redo();
$('goEnd').onclick=()=>replay&&!replay.picking?chart.goToTime(SERIES.t[replay.idx]):chart.goToEnd();
$('btnFull').onclick=()=>{try{document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen()}catch(e){}};
// mobil: knapp för ritverktyg
const mDraw=el('button','tbtn');mDraw.id='mDraw';mDraw.innerHTML='✎';mDraw.title='Ritverktyg';mDraw.onclick=()=>$('tools').classList.toggle('open');$('btnForecast').before(mDraw);

/* ---------- start ---------- */
(async()=>{
  try{const r=await fetch('/api/info',{cache:'no-store'});if(!r.ok)throw 0;INFO=await r.json()}catch(e){DEMO=true}
  if(DEMO||INFO.mock){const n=el('div','demo-note',DEMO?'Förhandsvisning: ALLT här är påhittat – priser, prognoser och nyheter (märkta ”exempel”). På din dator visar samma app riktiga priser från Yahoo och riktiga nyheter.':'Testläge med påhittad data (start-testlage.bat).');$('app').insertBefore(n,$('app').children[1])}
  const st=await loadState('installningar');if(st)S=Object.assign(JSON.parse(JSON.stringify(DEF)),st,{news:Object.assign({},DEF.news,st.news||{}),emas:Object.assign({},DEF.emas,st.emas||{})});
  if(!S.wl)S.wl=JSON.parse(JSON.stringify(DEF_WL));if(!S.wlCols)S.wlCols=Object.assign({},DEF.wlCols);if(typeof S.symbol!=='string'||!S.symbol)S.symbol='NQ';if(!parseTf(S.tf))S.tf='1h';
  applyUi();applyColors();chart.setType(S.type);chart.showVolume=S.volume;chart.showGrid=S.grid;chart.tz=S.tz||null;applyChartOpt();applyInd();applyLegend();
  draw.load(await loadState('ritningar'));draw.setSymbol(S.symbol);
  const ps=await loadState('konto');if(ps)paper.load(ps);paper.state.mode='live';
  renderTop();renderTools();applyBottom();renderAccount();renderBottom();
  if(innerWidth<=760){S.bottom=false;applyBottom();closePanel()}else if(S.panelClosed)closePanel();else openPanel(S.panel||'watch');
  $('top')&&0;document.querySelector('.top').scrollLeft=0;
  await loadSeries(false);refreshQuotes();refreshWl();loadNews();loadNatt();loadLive();
  setInterval(poll,15000);setInterval(refreshQuotes,60000);setInterval(loadNews,30*60000);setInterval(checkAlerts,20000);
  setInterval(()=>{if(paper.acc.positions.length){renderBottom();renderAccount()}},5000);
})();
window.__kf={aiTick,chart,draw,paper,get S(){return S},get FC(){return FC},get BT(){return BT},runForecast,startBacktest,enterReplay,startReplayAt,replayStep,exitReplay,setSymbol,setTf,openPanel};
})();
