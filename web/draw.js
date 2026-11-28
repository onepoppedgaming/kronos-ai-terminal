/* Kronos Forecast – ritverktyg (som i TradingView). Ritningar sparas med tid+pris,
   så de hamnar rätt på alla tidsramar. */
(function(){
'use strict';
const I=p=>`<svg viewBox="0 0 28 28" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
const ICONS={
  cursor:I('<path d="M9 6l11 9-5 .8 3 6-2 1-3-6-4 3z" fill="currentColor" stroke="none"/>'),
  cross:I('<path d="M14 5v18M5 14h18"/>'),
  trend:I('<path d="M6 22L22 6"/><circle cx="6" cy="22" r="2"/><circle cx="22" cy="6" r="2"/>'),
  ray:I('<path d="M6 22L24 4"/><circle cx="6" cy="22" r="2"/><circle cx="14" cy="14" r="2"/>'),
  extended:I('<path d="M3 25L25 3"/><circle cx="10" cy="18" r="2"/><circle cx="18" cy="10" r="2"/>'),
  arrow:I('<path d="M6 22L21 7"/><path d="M14 7h7v7"/>'),
  path:I('<path d="M4 21l6-8 6 5 7-11"/><path d="M18 6.5l5 .5-.6 5"/><circle cx="4" cy="21" r="1.8"/><circle cx="10" cy="13" r="1.8"/><circle cx="16" cy="18" r="1.8"/>'),
  polyline:I('<path d="M4 21l6-8 6 5 7-11"/><circle cx="4" cy="21" r="1.8"/><circle cx="10" cy="13" r="1.8"/><circle cx="16" cy="18" r="1.8"/><circle cx="23" cy="7" r="1.8"/>'),
  hline:I('<path d="M3 14h22"/><circle cx="14" cy="14" r="2"/>'),
  hray:I('<path d="M8 14h17"/><circle cx="8" cy="14" r="2"/>'),
  vline:I('<path d="M14 3v22"/><circle cx="14" cy="14" r="2"/>'),
  crossline:I('<path d="M14 3v22M3 14h22"/><circle cx="14" cy="14" r="2"/>'),
  channel:I('<path d="M4 18L18 6M10 24L24 12"/><circle cx="4" cy="18" r="1.8"/><circle cx="18" cy="6" r="1.8"/><circle cx="24" cy="12" r="1.8"/>'),
  fib:I('<path d="M4 6h20M4 11h20M4 16h20M4 22h20" opacity=".8"/><path d="M6 22L22 6" stroke-dasharray="2 2"/>'),
  fibext:I('<path d="M4 8h20M4 14h20M4 20h20" opacity=".8"/><path d="M5 22l7-12 6 8" stroke-dasharray="2 2"/>'),
  rect:I('<rect x="5" y="7" width="18" height="14" rx="1"/>'),
  ellipse:I('<ellipse cx="14" cy="14" rx="10" ry="7"/>'),
  triangle:I('<path d="M5 22L14 6l9 16z"/>'),
  brush:I('<path d="M5 20c3-6 6 2 9-4s5-6 9-8"/>'),
  highlighter:I('<path d="M5 20c3-6 6 2 9-4s5-6 9-8" stroke-width="5" opacity=".45"/>'),
  text:I('<path d="M7 7h14M14 7v15"/>'),
  callout:I('<path d="M5 6h18v11H13l-5 5v-5H5z"/>'),
  arrowup:I('<path d="M14 5l7 8h-4v9h-6v-9H7z"/>'),
  arrowdown:I('<path d="M14 23l7-8h-4V6h-6v9H7z"/>'),
  long:I('<rect x="5" y="5" width="18" height="9" fill="rgba(38,166,154,.35)" stroke="none"/><rect x="5" y="14" width="18" height="8" fill="rgba(239,83,80,.35)" stroke="none"/><path d="M5 14h18"/>'),
  short:I('<rect x="5" y="5" width="18" height="9" fill="rgba(239,83,80,.35)" stroke="none"/><rect x="5" y="14" width="18" height="8" fill="rgba(38,166,154,.35)" stroke="none"/><path d="M5 14h18"/>'),
  pricerange:I('<path d="M14 5v18M10 9l4-4 4 4M10 19l4 4 4-4M6 5h16M6 23h16"/>'),
  daterange:I('<path d="M5 14h18M9 10l-4 4 4 4M19 10l4 4-4 4M5 6v16M23 6v16"/>'),
  measure:I('<rect x="5" y="7" width="18" height="14" rx="1" stroke-dasharray="3 2"/><path d="M8 18l12-8"/>'),
  magnet:I('<path d="M8 5v9a6 6 0 0012 0V5M8 9h4M16 9h4"/>'),
  lock:I('<rect x="7" y="13" width="14" height="10" rx="2"/><path d="M10 13V9a4 4 0 018 0v4"/>'),
  eye:I('<path d="M3 14s4-7 11-7 11 7 11 7-4 7-11 7S3 14 3 14z"/><circle cx="14" cy="14" r="3"/>'),
  trash:I('<path d="M6 8h16M11 8V5h6v3M8 8l1 15h10l1-15"/>'),
  star:I('<path d="M14 4l3 6.5 7 .8-5.2 4.8 1.4 7L14 19.6 7.8 23l1.4-7L4 11.3l7-.8z"/>'),
  stay:I('<path d="M6 22L22 6"/><path d="M17 22h6v-6" /><circle cx="6" cy="22" r="2"/>'),
};
const TOOLS={
  cursor:{n:'Markör',pts:0},cross:{n:'Hårkors',pts:0},
  trend:{n:'Trendlinje',pts:2,key:'Alt+T'},ray:{n:'Stråle',pts:2},extended:{n:'Förlängd linje',pts:2},arrow:{n:'Pil',pts:2},path:{n:'Pil med flera led',pts:-2},polyline:{n:'Linje med flera led',pts:-2},
  hline:{n:'Horisontell linje',pts:1,key:'Alt+H'},hray:{n:'Horisontell stråle',pts:1,key:'Alt+J'},vline:{n:'Vertikal linje',pts:1,key:'Alt+V'},crossline:{n:'Korslinje',pts:1},
  channel:{n:'Parallell kanal',pts:3},
  fib:{n:'Fib-retracement',pts:2,key:'Alt+F'},fibext:{n:'Trendbaserad fib-förlängning',pts:3},
  rect:{n:'Rektangel',pts:2,key:'Alt+Shift+R'},ellipse:{n:'Ellips',pts:2},triangle:{n:'Triangel',pts:3},
  brush:{n:'Pensel',pts:-1},highlighter:{n:'Överstrykningspenna',pts:-1},
  text:{n:'Text',pts:1},callout:{n:'Pratbubbla',pts:2},arrowup:{n:'Pil upp',pts:1},arrowdown:{n:'Pil ner',pts:1},
  long:{n:'Lång position',pts:1},short:{n:'Kort position',pts:1},
  pricerange:{n:'Prisintervall',pts:2},daterange:{n:'Datumintervall',pts:2},measure:{n:'Datum- och prisintervall',pts:2},
};
const GROUPS=[
  {id:'cursor',tools:['cursor','cross']},
  {id:'lines',tools:['trend','ray','extended','arrow','path','polyline','hline','hray','vline','crossline','channel']},
  {id:'fibs',tools:['fib','fibext']},
  {id:'shapes',tools:['rect','ellipse','triangle','brush','highlighter']},
  {id:'notes',tools:['text','callout','arrowup','arrowdown']},
  {id:'proj',tools:['long','short','pricerange','daterange','measure']},
];
const FIBS=[0,.236,.382,.5,.618,.786,1,1.618,2.618];
const FIBCOL=['#787b86','#f23645','#ff9800','#4caf50','#089981','#00bcd4','#787b86','#2962ff','#9c27b0'];
const uid=()=>Math.random().toString(36).slice(2,10);

class Drawings{
  constructor(chart,ui){
    this.c=chart;this.ui=ui||{};this.all={};this.symbol='';this.tool='cursor';this.temp=null;this.sel=null;this.hover=null;
    this.magnet=false;this.stay=false;this.hidden=false;this.locked=false;this.undoStack=[];this.redoStack=[];
    this.defaults={color:'#2962ff',width:2,dash:0};this.favs=['trend','hline','rect','fib','long','short','text'];this.onChange=()=>{};
    chart.overlays.push({draw:(c,ch)=>this.draw(c,ch),axis:(c,ch)=>this.axis(c,ch)});
    chart.on('down',a=>this.down(a));chart.on('move',a=>this.move(a));chart.on('up',a=>this.up(a));
    chart.on('tmove',a=>this.tmove(a));chart.on('tap',a=>this.tap(a));chart.on('dbl',a=>this.dbl(a));
    document.addEventListener('keydown',e=>this.key(e));
  }
  get list(){return this.all[this.symbol]||(this.all[this.symbol]=[])}
  setSymbol(s){this.symbol=s;this.sel=null;this.temp=null;this.c.invalidate()}
  load(obj){this.all=obj&&typeof obj==='object'?obj:{};this.c.invalidate()}
  snapshot(){this.undoStack.push(JSON.stringify(this.list));if(this.undoStack.length>80)this.undoStack.shift();this.redoStack=[]}
  undo(){if(!this.undoStack.length)return;this.redoStack.push(JSON.stringify(this.list));this.all[this.symbol]=JSON.parse(this.undoStack.pop());this.sel=null;this.changed()}
  redo(){if(!this.redoStack.length)return;this.undoStack.push(JSON.stringify(this.list));this.all[this.symbol]=JSON.parse(this.redoStack.pop());this.sel=null;this.changed()}
  changed(){this.c.invalidate();this.onChange(this.all);this.ui.onSelect&&this.ui.onSelect(this.sel)}
  setTool(t){if(this.multi&&this.temp&&this.temp.pts.length>2){this.temp.pts.pop();this.endMulti()}this.multi=false;this.tool=t;this.temp=null;if(t!=='cursor'&&t!=='cross')this.select(null);this.c.cv.style.cursor=t==='cursor'?'':'crosshair';this.ui.onTool&&this.ui.onTool(t);this.c.invalidate()}
  select(d){this.sel=d;this.ui.onSelect&&this.ui.onSelect(d);this.c.invalidate()}
  remove(d){if(!d)return;this.snapshot();this.all[this.symbol]=this.list.filter(x=>x!==d);if(this.sel===d)this.sel=null;this.changed()}
  clearAll(){if(!this.list.length)return;this.snapshot();this.all[this.symbol]=[];this.sel=null;this.changed()}
  // koordinater
  pt(a){const c=this.c;let t=c.timeAt(Math.round(c.iOf(a.x))),p=c.pOf(a.y);
    if(this.magnet&&c.D){const i=Math.round(c.iOf(a.x));if(i>=0&&i<=c.last()){const P=c.P;let best=null,bd=1e9;for(const v of [P.o[i],P.h[i],P.l[i],P.c[i]]){const d=Math.abs(c.yOf(v)-a.y);if(d<bd){bd=d;best=v}}if(bd<28)p=best}}
    return {t,p}}
  xy(q){return {x:this.c.xOfTime(q.t),y:this.c.yOf(q.p)}}
  // händelser
  down(a){
    if(this.hidden)return false;const T=TOOLS[this.tool];
    if(this.tool==='cursor'||this.tool==='cross'){
      if(a.x>this.c.pw||a.y>this.c.ph)return false;
      const h=this.hit(a);if(!h){if(this.sel){this.select(null)}return false}
      this.select(h.d);if(h.d.locked||this.locked)return true;
      this.snapshot();this.drag={d:h.d,h:h.h,start:this.pt(a),orig:JSON.parse(JSON.stringify(h.d))};return true;
    }
    if(a.x>this.c.pw||a.y>this.c.ph)return false;
    const q=this.pt(a);
    if(T.pts===-1){this.temp={id:uid(),type:this.tool,pts:[q],style:this.style(this.tool)};this.drawing=true;return true}
    if(T.pts===-2){
      if(!this.temp){this.temp={id:uid(),type:this.tool,pts:[q,{...q}],style:this.style(this.tool)};this.multi=true;this.c.invalidate();return true}
      const P=this.temp.pts,prev=P[P.length-2],pp=this.xy(prev);
      if(Math.hypot(pp.x-a.x,pp.y-a.y)<8){P.pop();this.endMulti();return true} // klick på sista punkten = klar
      P[P.length-1]=q;P.push({...q});if(P.length>=60)this.endMulti();this.c.invalidate();return true}
    if(!this.temp){this.temp={id:uid(),type:this.tool,pts:[q,{...q}],style:this.style(this.tool)};this.downAt={x:a.x,y:a.y};
      if(this.tool==='long'||this.tool==='short')this.initPosition(this.temp);
      if(T.pts===1||this.tool==='long'||this.tool==='short'){this.finish();return true}
      return true}
    this.temp.pts[this.temp.pts.length-1]=q;
    if(this.temp.pts.length>=T.pts)this.finish();else this.temp.pts.push({...q});
    return true;
  }
  move(a){
    if(this.drawing&&this.temp){this.temp.pts.push(this.pt(a));this.c.invalidate();return}
    if(this.drag){this.dragTo(a);return}
    if(this.temp){this.temp.pts[this.temp.pts.length-1]=this.pt(a);if(this.temp.type==='channel'&&this.temp.pts.length===3)this.temp.pts[2]=this.pt(a);this.c.invalidate();return}
    if(this.tool==='cursor'&&a.x<this.c.pw&&a.y<this.c.ph){const h=this.hit(a);const hv=h?h.d:null;if(hv!==this.hover){this.hover=hv;this.c.invalidate()}this.c.cv.style.cursor=h?(h.h>=0?'pointer':'move'):''}
  }
  tmove(a){if(this.drag){this.dragTo(a);return true}if(this.drawing&&this.temp){this.temp.pts.push(this.pt(a));this.c.invalidate();return true}if(this.temp){this.temp.pts[this.temp.pts.length-1]=this.pt(a);this.c.invalidate();return true}return false}
  up(a){
    if(this.drawing&&this.temp){this.drawing=false;if(this.temp.pts.length>2)this.finish();else this.temp=null;return}
    if(this.temp&&this.downAt&&this.temp.pts.length===2&&TOOLS[this.temp.type].pts===2&&Math.hypot(a.x-this.downAt.x,a.y-this.downAt.y)>12){this.downAt=null;this.temp.pts[1]=this.pt(a);this.finish();return}
    if(this.temp)this.downAt=null;
    if(this.drag){const moved=JSON.stringify(this.drag.orig)!==JSON.stringify(this.drag.d);this.drag=null;if(moved)this.changed();else this.undoStack.pop()}
  }
  endMulti(){const d=this.temp;this.multi=false;this._ended=Date.now();if(!d){return}if(d.pts.length>1){const L=d.pts.length;const a=this.xy(d.pts[L-1]),b=this.xy(d.pts[L-2]);if(Math.hypot(a.x-b.x,a.y-b.y)<3)d.pts.pop()}
    if(d.pts.length<2){this.temp=null;this.c.invalidate();return}this.finish()}
  tap(a){}
  dbl(a){if(this.multi&&this.temp){const P=this.temp.pts;P.pop();if(P.length>2){const x=this.xy(P[P.length-1]),y=this.xy(P[P.length-2]);if(Math.hypot(x.x-y.x,x.y-y.y)<4)P.pop()}this.endMulti();return}
    if(Date.now()-(this._ended||0)<500)return;const h=this.hit(a);if(!h)return;if(h.d.type==='text'||h.d.type==='callout')this.editText(h.d);else if(this.ui.editLabel)this.ui.editLabel(h.d)}
  finish(){const d=this.temp;this.temp=null;
    if(d.type==='text'||d.type==='callout'){d.style.text='';this.snapshot();this.list.push(d);this.select(d);this.editText(d,true)}
    else{this.snapshot();this.list.push(d);this.select(d);this.changed()}
    if(!this.stay)this.setTool('cursor');}
  editText(d,isNew){this.ui.askText?this.ui.askText(d.style.text||'',v=>{if(v==null||v===''){if(isNew){this.all[this.symbol]=this.list.filter(x=>x!==d);this.sel=null}}else d.style.text=v;this.changed()}):null}
  style(type){const s={...this.defaults};
    if(type==='highlighter'){s.color='#ffeb3b';s.width=12;s.alpha=.35}
    if(type==='rect'||type==='ellipse'||type==='triangle'){s.fill=true}
    if(type==='arrowup'){s.color='#26a69a'}if(type==='arrowdown'){s.color='#ef5350'}
    if(type==='text'){s.color='#d1d4dc';s.size=14}if(type==='callout'){s.color='#2962ff';s.size=13}
    if(type==='hline'||type==='hray'){s.width=1}
    return s}
  initPosition(d){const p=d.pts[0].p,c=this.c,dist=Math.max((c.hi-c.lo)*.06,p*.002),dir=d.type==='long'?1:-1;
    d.pts[1]={t:c.timeAt(c.indexAt(d.pts[0].t)+24),p};d.style.tp=p+dir*dist*2;d.style.sl=p-dir*dist;d.style.contracts=1}
  dragTo(a){
    const D=this.drag,d=D.d,q=this.pt(a),o=D.orig;
    if(d.type==='long'||d.type==='short'){
      if(D.h===10){d.style.tp=q.p;}else if(D.h===11){d.style.sl=q.p}else if(D.h===1){d.pts[1].t=q.t}
      else if(D.h===0){d.pts[0]={t:q.t,p:q.p}}
      else{const dt=q.t-D.start.t,dp=q.p-D.start.p;d.pts=o.pts.map(x=>({t:x.t+dt,p:x.p+dp}));d.style.tp=o.style.tp+dp;d.style.sl=o.style.sl+dp}
      this.c.invalidate();return}
    if(D.h>=0){d.pts[D.h]={t:q.t,p:q.p}}
    else{const dt=q.t-D.start.t,dp=q.p-D.start.p;d.pts=o.pts.map(x=>({t:x.t+dt,p:x.p+dp}))}
    this.c.invalidate();
  }
  key(e){
    const tag=(e.target&&e.target.tagName)||'';if(/INPUT|TEXTAREA|SELECT/.test(tag))return;
    if((e.key==='Delete'||e.key==='Backspace')&&this.sel){e.preventDefault();this.remove(this.sel);return}
    if(e.key==='Enter'&&this.multi&&this.temp){e.preventDefault();this.temp.pts.pop();this.endMulti();return}
    if(e.key==='Escape'){if(this.multi&&this.temp&&this.temp.pts.length>2){this.temp.pts.pop();this.endMulti();return}this.temp=null;this.multi=false;this.drawing=false;this.setTool('cursor');this.select(null);return}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?this.redo():this.undo();return}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='y'){e.preventDefault();this.redo();return}
    if(e.altKey&&!e.ctrlKey){const k=e.key.toLowerCase(),map={t:'trend',h:'hline',j:'hray',v:'vline',f:'fib'};if(e.shiftKey&&k==='r'){e.preventDefault();this.setTool('rect');return}if(map[k]){e.preventDefault();this.setTool(map[k])}}
  }
  // träff
  hit(a){
    const L=this.list;for(let k=L.length-1;k>=0;k--){const d=L[k],h=this.hitOne(d,a);if(h!=null)return {d,h}}return null}
  hitOne(d,a){
    const c=this.c,P=d.pts.map(q=>this.xy(q)),near=(p,r=7)=>Math.hypot(p.x-a.x,p.y-a.y)<=r;
    if(d.type==='long'||d.type==='short'){const x1=P[0].x,x2=P[1].x,yt=c.yOf(d.style.tp),ys=c.yOf(d.style.sl),ye=P[0].y;
      if(near({x:x1,y:ye}))return 0;if(near({x:x2,y:ye}))return 1;if(near({x:x1,y:yt}))return 10;if(near({x:x1,y:ys}))return 11;
      if(a.x>=Math.min(x1,x2)&&a.x<=Math.max(x1,x2)&&a.y>=Math.min(yt,ys)&&a.y<=Math.max(yt,ys))return -1;return null}
    for(let i=0;i<P.length;i++)if(near(P[i]))return i;
    const seg=(p,q,ext1,ext2)=>{let dx=q.x-p.x,dy=q.y-p.y,l=dx*dx+dy*dy;if(!l)return Math.hypot(a.x-p.x,a.y-p.y);let t=((a.x-p.x)*dx+(a.y-p.y)*dy)/l;if(!ext1)t=Math.max(0,t);if(!ext2)t=Math.min(1,t);return Math.hypot(a.x-(p.x+t*dx),a.y-(p.y+t*dy))};
    const T=d.type,tol=6;
    switch(T){
      case 'trend':case 'arrow':return seg(P[0],P[1])<tol?-1:null;
      case 'path':case 'polyline':{for(let i=1;i<P.length;i++)if(seg(P[i-1],P[i])<tol)return -1;return null}
      case 'ray':return seg(P[0],P[1],false,true)<tol?-1:null;
      case 'extended':return seg(P[0],P[1],true,true)<tol?-1:null;
      case 'hline':return Math.abs(a.y-P[0].y)<tol?-1:null;
      case 'hray':return Math.abs(a.y-P[0].y)<tol&&a.x>=P[0].x-tol?-1:null;
      case 'vline':return Math.abs(a.x-P[0].x)<tol?-1:null;
      case 'crossline':return Math.abs(a.x-P[0].x)<tol||Math.abs(a.y-P[0].y)<tol?-1:null;
      case 'channel':{if(P.length<3)return seg(P[0],P[1])<tol?-1:null;const off=P[2].y-(P[0].y+(P[1].y-P[0].y)*((P[2].x-P[0].x)/((P[1].x-P[0].x)||1)));
        const q0={x:P[0].x,y:P[0].y+off},q1={x:P[1].x,y:P[1].y+off};if(seg(P[0],P[1])<tol||seg(q0,q1)<tol)return -1;
        const yl=y=>{const f=(a.x-P[0].x)/((P[1].x-P[0].x)||1);return P[0].y+(P[1].y-P[0].y)*f};if(a.x>=Math.min(P[0].x,P[1].x)&&a.x<=Math.max(P[0].x,P[1].x)){const y1=yl(),y2=y1+off;if(a.y>=Math.min(y1,y2)&&a.y<=Math.max(y1,y2))return -1}return null}
      case 'fib':case 'fibext':{const x1=Math.min(...P.map(p=>p.x)),x2=Math.max(...P.map(p=>p.x))+200;const lv=this.fibLevels(d);for(const l of lv){if(Math.abs(a.y-c.yOf(l.p))<tol&&a.x>=x1-tol&&a.x<=x2)return -1}return seg(P[0],P[1])<tol?-1:null}
      case 'rect':case 'measure':case 'pricerange':case 'daterange':{const x1=Math.min(P[0].x,P[1].x),x2=Math.max(P[0].x,P[1].x),y1=Math.min(P[0].y,P[1].y),y2=Math.max(P[0].y,P[1].y);return a.x>=x1-tol&&a.x<=x2+tol&&a.y>=y1-tol&&a.y<=y2+tol?-1:null}
      case 'ellipse':{const cx=(P[0].x+P[1].x)/2,cy=(P[0].y+P[1].y)/2,rx=Math.abs(P[1].x-P[0].x)/2||1,ry=Math.abs(P[1].y-P[0].y)/2||1;const v=((a.x-cx)/rx)**2+((a.y-cy)/ry)**2;return v<=1.15?-1:null}
      case 'triangle':{if(P.length<3)return null;for(let i=0;i<3;i++)if(seg(P[i],P[(i+1)%3])<tol)return -1;return null}
      case 'brush':case 'highlighter':{for(let i=1;i<P.length;i++)if(seg(P[i-1],P[i])<tol+(d.style.width||2)/2)return -1;return null}
      case 'text':{const w=Math.max(30,(d.style.text||'').length*(d.style.size||14)*.6);return a.x>=P[0].x-4&&a.x<=P[0].x+w&&a.y>=P[0].y-(d.style.size||14)-4&&a.y<=P[0].y+6?-1:null}
      case 'callout':{const w=Math.max(40,(d.style.text||'').length*7.5+16);return a.x>=P[1].x&&a.x<=P[1].x+w&&a.y>=P[1].y-26&&a.y<=P[1].y?-1:(seg(P[0],P[1])<tol?-1:null)}
      case 'arrowup':case 'arrowdown':return near(P[0],14)?-1:null;
    }
    return null;
  }
  fibLevels(d){
    if(d.type==='fib'){const a=d.pts[0].p,b=d.pts[1].p;return FIBS.map((f,i)=>({f,p:b+(a-b)*f,col:FIBCOL[i]}))}
    if(d.pts.length<3)return [];const a=d.pts[0].p,b=d.pts[1].p,c=d.pts[2].p;return FIBS.map((f,i)=>({f,p:c+(b-a)*f,col:FIBCOL[i]}));
  }
  // ritning
  draw(c,ch){
    if(this.hidden)return;
    for(const d of this.list)this.drawOne(c,d,d===this.sel||d===this.hover);
    if(this.temp)this.drawOne(c,this.temp,true);
  }
  drawOne(c,d,hl){
    const ch=this.c,P=d.pts.map(q=>this.xy(q)),s=d.style,col=s.color,W=ch.pw;
    c.save();c.strokeStyle=col;c.fillStyle=col;c.lineWidth=s.width||1;c.setLineDash(s.dash?[s.dash*3,s.dash*2]:[]);
    if(s.alpha)c.globalAlpha=s.alpha;
    const line=(p,q)=>{c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.stroke()};
    const extend=(p,q,b1,b2)=>{const dx=q.x-p.x,dy=q.y-p.y;if(!dx&&!dy)return line(p,q);const k=4000/Math.max(1e-6,Math.hypot(dx,dy));line(b1?{x:p.x-dx*k,y:p.y-dy*k}:p,b2?{x:q.x+dx*k,y:q.y+dy*k}:q)};
    const fillA=a=>{const g=c.globalAlpha;c.globalAlpha=a;c.fill();c.globalAlpha=g};
    const label=(txt,x,y,bg,fg='#fff',align='left')=>{c.setLineDash([]);c.font='600 11px Inter,sans-serif';const w=c.measureText(txt).width+10;const xx=align==='center'?x-w/2:align==='right'?x-w:x;c.fillStyle=bg;c.fillRect(xx,y-9,w,18);c.fillStyle=fg;c.textAlign='left';c.textBaseline='middle';c.fillText(txt,xx+5,y);c.textBaseline='alphabetic'};
    switch(d.type){
      case 'trend':line(P[0],P[1]);break;
      case 'ray':extend(P[0],P[1],false,true);break;
      case 'extended':extend(P[0],P[1],true,true);break;
      case 'arrow':{line(P[0],P[1]);const an=Math.atan2(P[1].y-P[0].y,P[1].x-P[0].x),L=12;c.setLineDash([]);c.beginPath();c.moveTo(P[1].x,P[1].y);c.lineTo(P[1].x-L*Math.cos(an-.45),P[1].y-L*Math.sin(an-.45));c.lineTo(P[1].x-L*Math.cos(an+.45),P[1].y-L*Math.sin(an+.45));c.closePath();c.fill();break}
      case 'path':case 'polyline':{c.lineJoin='round';c.beginPath();P.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.stroke();
        if(d.type==='path'&&P.length>1){const A=P[P.length-1];let B=P[P.length-2];for(let k=P.length-2;k>=0&&Math.hypot(A.x-P[k].x,A.y-P[k].y)<2;k--)B=P[k];const an=Math.atan2(A.y-B.y,A.x-B.x),L=10+2*(s.width||1);c.setLineDash([]);c.beginPath();c.moveTo(A.x,A.y);c.lineTo(A.x-L*Math.cos(an-.45),A.y-L*Math.sin(an-.45));c.lineTo(A.x-L*Math.cos(an+.45),A.y-L*Math.sin(an+.45));c.closePath();c.fill()}break}
      case 'hline':line({x:0,y:P[0].y},{x:W,y:P[0].y});break;
      case 'hray':line(P[0],{x:W,y:P[0].y});break;
      case 'vline':line({x:P[0].x,y:0},{x:P[0].x,y:ch.ph});break;
      case 'crossline':line({x:0,y:P[0].y},{x:W,y:P[0].y});line({x:P[0].x,y:0},{x:P[0].x,y:ch.ph});break;
      case 'channel':{line(P[0],P[1]);if(P.length>2){const f=(P[2].x-P[0].x)/((P[1].x-P[0].x)||1),off=P[2].y-(P[0].y+(P[1].y-P[0].y)*f);const q0={x:P[0].x,y:P[0].y+off},q1={x:P[1].x,y:P[1].y+off};line(q0,q1);
        c.setLineDash([4,4]);c.globalAlpha=.6;line({x:P[0].x,y:P[0].y+off/2},{x:P[1].x,y:P[1].y+off/2});c.globalAlpha=1;c.beginPath();c.moveTo(P[0].x,P[0].y);c.lineTo(P[1].x,P[1].y);c.lineTo(q1.x,q1.y);c.lineTo(q0.x,q0.y);c.closePath();fillA(.08)}break}
      case 'fib':case 'fibext':{if(d.type==='fibext'&&P.length<3){line(P[0],P[1]);break}
        const xs=P.map(p=>p.x),x1=Math.min(...xs),x2=Math.max(...xs)+(d.type==='fibext'?120:0),lv=this.fibLevels(d);
        c.setLineDash([3,3]);c.globalAlpha=.5;line(P[0],P[1]);if(P[2])line(P[1],P[2]);c.globalAlpha=1;c.setLineDash([]);
        for(let k=0;k<lv.length;k++){const l=lv[k],y=ch.yOf(l.p);c.strokeStyle=l.col;c.lineWidth=1;line({x:x1,y},{x:x2,y});
          if(k<lv.length-1){const y2=ch.yOf(lv[k+1].p);c.fillStyle=l.col;c.globalAlpha=.06;c.fillRect(x1,Math.min(y,y2),x2-x1,Math.abs(y2-y));c.globalAlpha=1}
          c.fillStyle=l.col;c.font='11px Inter,sans-serif';c.textAlign='right';c.fillText(`${l.f} (${ch.fmtP(l.p)})`,x1-4,y+4)}
        break}
      case 'rect':{const x=Math.min(P[0].x,P[1].x),y=Math.min(P[0].y,P[1].y),w=Math.abs(P[1].x-P[0].x),h=Math.abs(P[1].y-P[0].y);c.beginPath();c.rect(x,y,w,h);if(s.fill){if(s.fillColor)c.fillStyle=s.fillColor;fillA(s.fillA??.15);c.fillStyle=col}c.stroke();break}
      case 'ellipse':{c.beginPath();c.ellipse((P[0].x+P[1].x)/2,(P[0].y+P[1].y)/2,Math.abs(P[1].x-P[0].x)/2,Math.abs(P[1].y-P[0].y)/2,0,0,Math.PI*2);if(s.fill){if(s.fillColor)c.fillStyle=s.fillColor;fillA(s.fillA??.15);c.fillStyle=col}c.stroke();break}
      case 'triangle':{c.beginPath();c.moveTo(P[0].x,P[0].y);for(let i=1;i<P.length;i++)c.lineTo(P[i].x,P[i].y);c.closePath();if(s.fill&&P.length>2){if(s.fillColor)c.fillStyle=s.fillColor;fillA(s.fillA??.15);c.fillStyle=col}c.stroke();break}
      case 'brush':case 'highlighter':{c.lineJoin='round';c.lineCap='round';c.beginPath();P.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.stroke();break}
      case 'text':{c.font=`${s.bold===false?'':'600 '}${s.size||14}px Inter,sans-serif`;c.textAlign='left';const lines=String(s.text||'Text').split('\n');lines.forEach((t,i)=>c.fillText(t,P[0].x,P[0].y+i*(s.size||14)*1.25));break}
      case 'callout':{line(P[0],P[1]);c.setLineDash([]);c.font=`600 ${s.size||13}px Inter,sans-serif`;const w=c.measureText(s.text||'Text').width+16;c.fillRect(P[1].x,P[1].y-26,w,26);c.fillStyle='#fff';c.textAlign='left';c.fillText(s.text||'Text',P[1].x+8,P[1].y-8);break}
      case 'arrowup':case 'arrowdown':{const up=d.type==='arrowup',x=P[0].x,y=P[0].y,k=up?1:-1;c.setLineDash([]);c.beginPath();c.moveTo(x,y);c.lineTo(x+9,y+12*k);c.lineTo(x+4,y+12*k);c.lineTo(x+4,y+24*k);c.lineTo(x-4,y+24*k);c.lineTo(x-4,y+12*k);c.lineTo(x-9,y+12*k);c.closePath();c.fill();break}
      case 'long':case 'short':{const x1=Math.min(P[0].x,P[1].x),x2=Math.max(P[0].x,P[1].x),ye=P[0].y,yt=ch.yOf(s.tp),ys=ch.yOf(s.sl),w=Math.max(8,x2-x1);
        c.setLineDash([]);c.fillStyle='rgba(8,153,129,.22)';c.fillRect(x1,Math.min(ye,yt),w,Math.abs(yt-ye));c.fillStyle='rgba(242,54,69,.22)';c.fillRect(x1,Math.min(ye,ys),w,Math.abs(ys-ye));
        c.strokeStyle='#787b86';c.lineWidth=1;line({x:x1,y:ye},{x:x1+w,y:ye});
        const e=d.pts[0].p,rew=Math.abs(s.tp-e),risk=Math.abs(e-s.sl),rr=risk?rew/risk:0,pv=this.ui.pointValue?this.ui.pointValue():1,n=s.contracts||1;
        const pct=v=>(v/e*100).toFixed(2)+'%';
        label(`Mål: ${ch.fmtP(s.tp)}  (${ch.fmtP(rew)}, ${pct(rew)})  +$${Math.round(rew*pv*n).toLocaleString('en-US')}`,x1+w/2,yt+(yt<ye?-12:12),'#089981','#fff','center');
        label(`Stopp: ${ch.fmtP(s.sl)}  (${ch.fmtP(risk)}, ${pct(risk)})  -$${Math.round(risk*pv*n).toLocaleString('en-US')}`,x1+w/2,ys+(ys>ye?12:-12),'#f23645','#fff','center');
        label(`${d.type==='long'?'Lång':'Kort'} · ${n} kontrakt · R:R ${rr.toFixed(2)}`,x1+w/2,ye,'#2a2e39','#fff','center');
        if(hl){c.fillStyle='#fff';c.strokeStyle='#2962ff';c.lineWidth=1.5;for(const [x,y] of [[x1,ye],[x1+w,ye],[x1,yt],[x1,ys]]){c.beginPath();c.arc(x,y,4.5,0,7);c.fill();c.stroke()}}
        c.restore();return}
      case 'pricerange':case 'daterange':case 'measure':{const x1=Math.min(P[0].x,P[1].x),x2=Math.max(P[0].x,P[1].x),y1=Math.min(P[0].y,P[1].y),y2=Math.max(P[0].y,P[1].y);
        const dp=d.pts[1].p-d.pts[0].p,i1=ch.indexAt(d.pts[0].t),i2=ch.indexAt(d.pts[1].t),bars=Math.round(i2-i1),dt=Math.abs(d.pts[1].t-d.pts[0].t);
        const upc=dp>=0?'rgba(41,98,255,':'rgba(242,54,69,';c.setLineDash([]);
        if(d.type!=='daterange'){c.fillStyle=upc+'.15)';c.fillRect(x1,y1,x2-x1||2,y2-y1)}else{c.fillStyle=upc+'.15)';c.fillRect(x1,0,x2-x1,ch.ph)}
        c.strokeStyle=upc+'1)';c.lineWidth=1;
        const days=dt/86400000,durTxt=days>=1?`${days.toFixed(1)} d`:`${Math.round(dt/60000)} min`;
        const txt=d.type==='pricerange'?`${dp>=0?'+':''}${ch.fmtP(dp)} (${(dp/d.pts[0].p*100).toFixed(2)}%)`:d.type==='daterange'?`${bars} candles, ${durTxt}`:`${dp>=0?'+':''}${ch.fmtP(dp)} (${(dp/d.pts[0].p*100).toFixed(2)}%) · ${bars} candles, ${durTxt}`;
        line({x:(x1+x2)/2,y:P[0].y},{x:(x1+x2)/2,y:P[1].y});
        label(txt,(x1+x2)/2,(dp>=0?y1-14:y2+14),dp>=0?'#2962ff':'#f23645','#fff','center');break}
    }
    if(s.label&&P.length&&d.type!=='text'&&d.type!=='callout')this.drawLabel(c,d,P);
    if(hl&&P.length){c.setLineDash([]);c.globalAlpha=1;c.fillStyle='#fff';c.strokeStyle='#2962ff';c.lineWidth=1.5;for(const p of (d.type==='brush'||d.type==='highlighter')?[P[0],P[P.length-1]]:P){c.beginPath();c.arc(p.x,p.y,4.5,0,7);c.fill();c.stroke()}}
    c.restore();
  }
  drawLabel(c,d,P){const s=d.style,ch=this.c,fs=s.lsize||12,txt=String(s.label);c.save();c.setLineDash([]);c.globalAlpha=1;c.font=`${s.lbold===false?'':'600 '}${fs}px Inter,sans-serif`;c.fillStyle=s.lcolor||s.color;c.textBaseline='bottom';
    const lines=txt.split('\n'),lh=fs*1.25,tw=Math.max(...lines.map(t=>c.measureText(t).width));let x,y,al='left',ang=0;
    const xs=P.map(p=>p.x),ys=P.map(p=>p.y),x1=Math.min(...xs),x2=Math.max(...xs),y1=Math.min(...ys),y2=Math.max(...ys);const pos=s.lpos||'auto';
    switch(d.type){
      case 'hline':case 'hray':x=pos==='left'?(d.type==='hray'?P[0].x+6:6):pos==='center'?ch.pw/2:ch.pw-8;al=pos==='left'?'left':pos==='center'?'center':'right';y=P[0].y-4;break;
      case 'vline':case 'crossline':x=P[0].x+6;y=fs+10;break;
      case 'rect':case 'ellipse':case 'measure':case 'pricerange':case 'daterange':case 'triangle':case 'channel':x=pos==='center'?(x1+x2)/2:pos==='right'?x2-6:x1+6;al=pos==='center'?'center':pos==='right'?'right':'left';y=pos==='bottom'?y2-6:y1+lh+4;if(d.type==='channel'){x=(x1+x2)/2;al='center';y=y1-4}break;
      case 'trend':case 'ray':case 'extended':case 'arrow':{const a=P[0],b=P[1]||P[0];x=(a.x+b.x)/2;y=(a.y+b.y)/2-5;al='center';ang=Math.atan2(b.y-a.y,b.x-a.x);if(ang>Math.PI/2)ang-=Math.PI;if(ang<-Math.PI/2)ang+=Math.PI;if(pos==='flat')ang=0;break}
      case 'path':case 'polyline':{const b=P[P.length-1];x=b.x+8;y=b.y+fs/2;break}
      default:x=P[0].x+8;y=P[0].y-6}
    if(s.lbg){c.save();c.translate(x,y);c.rotate(ang);const w=tw+10,h=lines.length*lh+4,ox=al==='center'?-w/2:al==='right'?-w+5:-5;c.fillStyle=s.lbg;c.globalAlpha=.85;c.fillRect(ox,-lines.length*lh-2,w,h);c.restore();c.fillStyle=s.lcolor||s.color}
    c.translate(x,y);c.rotate(ang);c.textAlign=al;lines.slice().reverse().forEach((t,i)=>c.fillText(t,0,-i*lh));c.restore()}
  axis(c,ch){
    const d=this.sel;if(!d||this.hidden)return;const prices=d.type==='long'||d.type==='short'?[d.pts[0].p,d.style.tp,d.style.sl]:d.pts.map(q=>q.p);
    if(d.type==='vline')return;
    for(const p of prices){const y=ch.yOf(p);if(y<0||y>ch.ph)continue;c.fillStyle='#2962ff';c.fillRect(ch.pw,y-9,ch.axisW,18);c.fillStyle='#fff';c.font='600 11px Inter,sans-serif';c.textAlign='left';c.textBaseline='middle';c.fillText(ch.fmtP(p),ch.pw+8,y);c.textBaseline='alphabetic'}
  }
}
Drawings.TOOLS=TOOLS;Drawings.GROUPS=GROUPS;Drawings.ICONS=ICONS;
window.Drawings=Drawings;
})();
