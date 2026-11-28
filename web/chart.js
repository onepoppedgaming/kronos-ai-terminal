/* Kronos Forecast – chartmotor (canvas), byggd för att kännas som TradingView.
   Dra = bläddra i tiden, scrollhjul = zooma, dra på prisaxeln = skala, dubbelklick på axeln = auto.
   Touch: en finger = bläddra, två fingrar = zooma, håll kvar = hårkors. */
(function(){
'use strict';
const DAY=86400000;
const MON=['jan','feb','mar','apr','maj','jun','jul','aug','sep','okt','nov','dec'];
const WD=['sön','mån','tis','ons','tor','fre','lör'];
const pad=n=>String(n).padStart(2,'0');

// tidszon: null = datorns egen tid, annars t.ex. 'America/New_York'
const _tzF={},_tzC=new Map();
function tzOff(tz,tm){if(!tz)return -new Date(tm).getTimezoneOffset()*60000;const k=tz+'|'+Math.floor(tm/1800000);const c=_tzC.get(k);if(c!=null)return c;let v=0;
  try{const f=_tzF[tz]||(_tzF[tz]=new Intl.DateTimeFormat('en-US',{timeZone:tz,hourCycle:'h23',year:'numeric',month:'numeric',day:'numeric',hour:'numeric',minute:'numeric',second:'numeric'}));const p={};for(const x of f.formatToParts(new Date(tm)))p[x.type]=x.value;
    v=Date.UTC(+p.year,+p.month-1,+p.day,(+p.hour)%24,+p.minute,+p.second)-Math.floor(tm/1000)*1000}catch(e){v=-new Date(tm).getTimezoneOffset()*60000}
  if(_tzC.size>50000)_tzC.clear();_tzC.set(k,v);return v}
function zDate(tz,tm){return new Date(tm+tzOff(tz,tm))} // läs med getUTC*
function zWall(tz,wall){return wall-tzOff(tz,wall-tzOff(tz,wall))} // väggtid (som UTC-ms) -> riktig tid
window.KTZ={tzOff,zDate,zWall};
function cA(col,a){col=String(col||'#888');if(col[0]!=='#')return col;let h=col.slice(1);if(h.length===3)h=h.split('').map(x=>x+x).join('');const al=(h.length===8?parseInt(h.slice(6,8),16)/255:1)*(a==null?1:a);return `rgba(${parseInt(h.slice(0,2),16)},${parseInt(h.slice(2,4),16)},${parseInt(h.slice(4,6),16)},${+al.toFixed(3)})`}
window.cA=cA;
function niceStep(range,target){
  const raw=range/Math.max(1,target),mag=Math.pow(10,Math.floor(Math.log10(raw))),n=raw/mag;
  return (n<1.5?1:n<3?2:n<7?5:10)*mag;
}
function sma(src,len){const out=new Array(src.length).fill(null);let s=0;for(let i=0;i<src.length;i++){s+=src[i];if(i>=len)s-=src[i-len];if(i>=len-1)out[i]=s/len}return out}
function ema(src,len){const out=new Array(src.length),k=2/(len+1);let e=null;for(let i=0;i<src.length;i++){e=e==null?src[i]:src[i]*k+e*(1-k);out[i]=i>=len-1?e:null}return out}

class KChart{
  constructor(host,opts={}){
    this.host=host;this.opts=opts;
    this.cv=document.createElement('canvas');this.cv.className='kc-canvas';host.appendChild(this.cv);
    this.ctx=this.cv.getContext('2d');
    this.D=null;this.N=0;this.limit=null;           // limit = replay: visa bara candles < limit
    this.bs=8;this.right=0;                          // px per candle, index (flyttal) vid högerkanten
    this.rightPad=12;                                // tomma candles till höger om senaste
    this.auto=true;this.pmin=0;this.pmax=1;this.pScale=1;this.pShift=0;
    this.mouse=null;this.overlays=[];this.decimals=2;
    this.colors=Object.assign({},KChart.defaultColors);
    this.opt={};this.watermark='';this.tz=null;this.type='candles';this.showVolume=true;this.showGrid=true;this.showSessions=false;this.emas=[];
    this.axisW=78;this.axisH=26;
    this.dirty=true;this.listeners={};
    this._bind();
    new ResizeObserver(()=>{this.resize()}).observe(host);
    this.resize();
    const loop=()=>{if(this.dirty){this.dirty=false;this.render()}requestAnimationFrame(loop)};requestAnimationFrame(loop);
    setInterval(()=>{if(this.D)this.invalidate()},1000); // nedräkning till candle-stängning
  }
  on(ev,fn){(this.listeners[ev]=this.listeners[ev]||[]).push(fn)}
  emit(ev,a){(this.listeners[ev]||[]).forEach(f=>f(a))}
  invalidate(){this.dirty=true}
  resize(){const r=this.host.getBoundingClientRect(),d=window.devicePixelRatio||1;this.W=Math.max(50,r.width);this.H=Math.max(50,r.height);
    this.cv.width=Math.round(this.W*d);this.cv.height=Math.round(this.H*d);this.cv.style.width=this.W+'px';this.cv.style.height=this.H+'px';this.ctx.setTransform(d,0,0,d,0,0);
    this.axisW=this.W<600?60:78;this.invalidate()}
  get pw(){return this.W-this.axisW}
  get panesH(){return (this.panes||[]).filter(p=>p.on()).reduce((a,p)=>a+p.h,0)}
  get ph(){return Math.max(80,this.H-this.axisH-this.panesH)}
  get ty(){return this.H-this.axisH} // tidsaxelns överkant

  /* ---------- data ---------- */
  setData(D,keepView){
    const prevT=this.D&&this.N?this.timeAt(this.right):null,prevBs=this.bs;
    this.D=D;this.N=D.t.length;this.step=D.step_ms||60000;this.fSet=new Set(D.f||[]);this._derive();
    if(keepView&&prevT!=null){this.bs=prevBs;this.right=this.indexAt(prevT)}
    else{this.bs=this.W<600?6:8;this.right=this.last()+this.rightPad*.6;this.auto=true}
    this.clampView();this.invalidate();
  }
  appendData(D){ // nya/ändrade candles på slutet (live)
    if(!this.D)return this.setData(D);
    const atEnd=this.right>=this.last()-1;
    const t=this.D.t;let changed=false;
    for(let k=0;k<D.t.length;k++){
      const ti=D.t[k];let i=t.length-1;while(i>=0&&t[i]>ti)i--;
      if(i>=0&&t[i]===ti){for(const f of ['o','h','l','c','v'])this.D[f][i]=D[f][k];changed=true}
      else if(i===t.length-1){for(const f of ['t','o','h','l','c','v'])this.D[f].push(D[f][k]);changed=true}
    }
    if(changed){const add=this.D.t.length-this.N;this.N=this.D.t.length;this._derive();if(atEnd&&add>0)this.right+=add;this.invalidate()}
  }
  setLimit(n){this.limit=n==null?null:Math.max(1,Math.min(this.N,n));this.invalidate()}
  last(){return (this.limit??this.N)-1}
  _derive(){
    const D=this.D,n=this.N;
    if(this.type==='heikin'){const o=[],h=[],l=[],c=[];for(let i=0;i<n;i++){const cc=(D.o[i]+D.h[i]+D.l[i]+D.c[i])/4,oo=i?(o[i-1]+c[i-1])/2:(D.o[i]+D.c[i])/2;o.push(oo);c.push(cc);h.push(Math.max(D.h[i],oo,cc));l.push(Math.min(D.l[i],oo,cc))}this.P={o,h,l,c}}
    else this.P={o:D.o,h:D.h,l:D.l,c:D.c};
    this.emaData=this.emas.map(e=>({len:e.len,color:e.color,width:e.width||1.3,v:(e.type==='SMA'?sma:ema)(D.c,Math.max(1,e.len|0))}));
  }
  setType(t){this.type=t;if(this.D)this._derive();this.invalidate()}
  setEmas(list){this.emas=list;if(this.D)this._derive();this.invalidate()}

  /* ---------- koordinater ---------- */
  xOf(i){return this.pw-(this.right-i)*this.bs-this.bs/2}
  iOf(x){return this.right-(this.pw-x-this.bs/2)/this.bs}
  yOf(p){return this.ph-((p-this.lo)/(this.hi-this.lo))*this.ph}
  pOf(y){return this.lo+(this.ph-y)/this.ph*(this.hi-this.lo)}
  timeAt(i){ // index (kan vara flyttal och utanför datan) -> tid
    const t=this.D.t,n=this.N;if(!n)return 0;
    if(i<=0)return t[0]+i*this.step;if(i>=n-1)return t[n-1]+(i-(n-1))*this.step;
    const a=Math.floor(i),f=i-a;return t[a]+(t[a+1]-t[a])*f;
  }
  indexAt(tm){ // tid -> index (flyttal)
    const t=this.D.t,n=this.N;if(!n)return 0;
    if(tm<=t[0])return (tm-t[0])/this.step;if(tm>=t[n-1])return n-1+(tm-t[n-1])/this.step;
    let lo=0,hi=n-1;while(hi-lo>1){const m=(lo+hi)>>1;if(t[m]<=tm)lo=m;else hi=m}
    return lo+(tm-t[lo])/Math.max(1,t[hi]-t[lo]);
  }
  xOfTime(tm){return this.xOf(this.indexAt(tm))}
  clampView(){
    this.bs=Math.max(1.2,Math.min(60,this.bs));
    const vis=this.pw/this.bs,L=this.last();
    this.right=Math.min(L+vis*.85,Math.max(Math.min(vis*.15,L),this.right));
  }
  visibleRange(){const a=Math.max(0,Math.floor(this.iOf(0))),b=Math.min(this.last(),Math.ceil(this.iOf(this.pw)));return [a,b]}
  fitPrices(){
    const [a,b]=this.visibleRange();let lo=Infinity,hi=-Infinity;
    for(let i=a;i<=b;i++){if(this.P.l[i]<lo)lo=this.P.l[i];if(this.P.h[i]>hi)hi=this.P.h[i]}
    for(const o of this.overlays)if(o.priceRange){const r=o.priceRange(this);if(r){lo=Math.min(lo,r[0]);hi=Math.max(hi,r[1])}}
    if(!isFinite(lo)){lo=0;hi=1}if(hi-lo<1e-9){hi+=1;lo-=1}
    const m=(hi-lo)*.08;this.pmin=lo-m;this.pmax=hi+m;
  }
  _prices(){
    if(this.auto)this.fitPrices();
    const mid=(this.pmin+this.pmax)/2+this.pShift,half=(this.pmax-this.pmin)/2*this.pScale;
    this.lo=mid-half;this.hi=mid+half;
  }
  goToEnd(){this.right=this.last()+this.rightPad*.6;this.auto=true;this.pScale=1;this.pShift=0;this.clampView();this.invalidate()}
  goToTime(tm){this.right=this.indexAt(tm)+this.pw/this.bs*.35;this.auto=true;this.pScale=1;this.pShift=0;this.clampView();this.invalidate()}
  zoom(f,x){const i=this.iOf(x??this.pw*.85);this.bs*=f;this.bs=Math.max(1.2,Math.min(60,this.bs));this.right=i+(this.pw-(x??this.pw*.85)-this.bs/2)/this.bs;this.clampView();this.invalidate()}
  pan(px){this.right-=px/this.bs;this.clampView();this.invalidate()}

  /* ---------- format ---------- */
  fmtP(p){const d=this.opt&&this.opt.precision!=null&&this.opt.precision!=='auto'?+this.opt.precision:this.decimals;return p==null||!isFinite(p)?'–':Number(p).toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})}
  fmtTimeFull(tm){const d=zDate(this.tz,tm);const s=`${WD[d.getUTCDay()]} ${d.getUTCDate()} ${MON[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`;return this.step>=DAY?s:`${s}  ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`}

  /* ---------- rendering ---------- */
  render(){
    const c=this.ctx,C=this.colors,W=this.W,H=this.H,pw=this.pw,ph=this.ph;
    const O=this.opt||{};c.clearRect(0,0,W,H);if(O.bgType==='gradient'){const g=c.createLinearGradient(0,0,0,H);g.addColorStop(0,C.bg);g.addColorStop(1,C.bg2||C.bg);c.fillStyle=g}else c.fillStyle=C.bg;c.fillRect(0,0,W,H);
    const FS=O.fontSize||11;
    if(!this.D||!this.N){c.fillStyle=C.text;c.font='13px Inter,sans-serif';c.textAlign='center';c.fillText(this.loadingText||'Laddar…',pw/2,ph/2);return}
    this._prices();
    const [a,b]=this.visibleRange();
    // rutnät + tidsaxel-steg
    const pStep=niceStep(this.hi-this.lo,Math.max(3,ph/60));
    const tTicks=this._timeTicks(a,b);
    if(this.showGrid){c.lineWidth=1;
      if(O.gridH!==false){c.strokeStyle=C.gridH||C.grid;c.beginPath();for(let p=Math.ceil(this.lo/pStep)*pStep;p<=this.hi;p+=pStep){const y=Math.round(this.yOf(p))+.5;c.moveTo(0,y);c.lineTo(pw,y)}c.stroke()}
      if(O.gridV!==false){c.strokeStyle=C.gridV||C.grid;c.beginPath();for(const tk of tTicks){const x=Math.round(tk.x)+.5;c.moveTo(x,0);c.lineTo(x,this.ty)}c.stroke()}}
    if(O.watermark&&O.watermark!=='hidden'&&this.watermark){const t=O.watermark==='full'?this.watermark:this.watermark.split(' · ')[0];c.save();c.fillStyle=C.wm||'rgba(128,128,128,.12)';c.font=`700 ${Math.max(28,Math.min(96,pw/10))}px Inter,sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(t,pw/2,ph/2);c.restore()}
    c.save();c.beginPath();c.rect(0,0,pw,ph);c.clip();
    if(this.showSessions&&this.step<=3600000)this._sessions(a,b);
    for(const o of this.overlays)if(o.under)o.under(c,this);
    if(this.showVolume&&this.D.v)this._volume(a,b);
    this._series(a,b);
    for(const e of this.emaData){c.strokeStyle=e.color;c.lineWidth=e.width;c.beginPath();let st=false;for(let i=a;i<=b;i++){const v=e.v[i];if(v==null)continue;const x=this.xOf(i),y=this.yOf(v);st?c.lineTo(x,y):c.moveTo(x,y);st=true}c.stroke()}
    for(const o of this.overlays)if(o.draw)o.draw(c,this);
    // senaste pris-linje
    const L=this.last(),lp=this.D.c[L],up=lp>=this.D.o[L],ly=Math.round(this.yOf(lp))+.5;
    if(O.lastLine!==false){c.strokeStyle=up?C.up:C.down;c.setLineDash([2,3]);c.beginPath();c.moveTo(0,ly);c.lineTo(pw,ly);c.stroke();c.setLineDash([])}
    // hårkors
    const m=this.mouse;
    if(m&&m.x<pw&&m.y<this.ty&&!m.hide){c.strokeStyle=C.cross;c.setLineDash(O.crossStyle==='solid'?[]:O.crossStyle==='dot'?[1,3]:[4,4]);c.lineWidth=O.crossWidth||1;c.beginPath();
      const sx=Math.round(m.snapX??m.x)+.5,sy=Math.round(m.y)+.5;c.moveTo(sx,0);c.lineTo(sx,ph);if(m.y<ph){c.moveTo(0,sy);c.lineTo(pw,sy)}c.stroke();c.setLineDash([])}
    c.restore();
    for(const o of this.overlays)if(o.top)o.top(c,this);
    // prisaxel
    this._panes(a,b);
    c.fillStyle=C.bg;c.fillRect(pw,0,this.axisW,ph);c.fillRect(0,this.ty,W,this.axisH);
    c.strokeStyle=C.axisLine;c.lineWidth=1;c.beginPath();c.moveTo(pw+.5,0);c.lineTo(pw+.5,this.ty);c.moveTo(0,this.ty+.5);c.lineTo(W,this.ty+.5);c.stroke();
    c.fillStyle=C.text;c.font=FS+'px Inter,system-ui,sans-serif';c.textAlign='left';c.textBaseline='middle';
    for(let p=Math.ceil(this.lo/pStep)*pStep;p<=this.hi;p+=pStep){const y=this.yOf(p);if(y>8&&y<ph-8)c.fillText(this.fmtP(p),pw+6,y)}
    // tidsaxel
    c.textAlign='center';
    for(const tk of tTicks){if(tk.x<20||tk.x>pw-20)continue;c.font=(tk.major?'600 ':'')+FS+'px Inter,system-ui,sans-serif';c.fillStyle=tk.major?C.textStrong:C.text;c.fillText(tk.label,tk.x,this.ty+this.axisH/2)}
    // axel-etiketter: overlays (positioner, ritningar), senaste pris, hårkors
    for(const o of this.overlays)if(o.axis)o.axis(c,this);
    const cd=this._countdown();
    this._priceTag(ly,this.fmtP(lp),up?C.up:C.down,'#fff',cd);
    if(m&&m.y<this.ty&&m.x<pw&&!m.hide){if(m.y<ph)this._priceTag(m.y,this.fmtP(this.pOf(m.y)),C.tagBg,C.tagText);
      const ii=Math.round(this.iOf(m.x)),tm=this.timeAt(ii),lab=this.fmtTimeFull(tm);c.font='11px Inter,system-ui,sans-serif';const w=c.measureText(lab).width+14,x=Math.min(Math.max(w/2,m.snapX??m.x),pw-w/2);
      c.fillStyle=C.tagBg;c.fillRect(x-w/2,this.ty+2,w,this.axisH-4);c.fillStyle=C.tagText;c.textAlign='center';c.fillText(lab,x,this.ty+this.axisH/2)}
    c.textBaseline='alphabetic';
    if(this.limit!=null){c.fillStyle='rgba(41,98,255,.12)';c.fillRect(this.xOf(L)+this.bs/2,0,pw,ph)}
  }
  _panes(a,b){
    const c=this.ctx,C=this.colors,pw=this.pw;let top=this.ph;
    for(const p of (this.panes||[])){if(!p.on())continue;const h=p.h;
      c.save();c.fillStyle=C.bg;c.fillRect(0,top,this.W,h);c.strokeStyle=C.axisLine;c.beginPath();c.moveTo(0,top+.5);c.lineTo(this.W,top+.5);c.stroke();
      let [lo,hi]=p.range(this,a,b);if(!isFinite(lo)||!isFinite(hi)||hi-lo<1e-12){lo=0;hi=1}const pad=(hi-lo)*.1;lo-=pad;hi+=pad;
      const y=v=>top+4+(1-(v-lo)/(hi-lo))*(h-8);
      c.beginPath();c.rect(0,top+1,pw,h-1);c.clip();
      const m=this.mouse;if(m&&m.x<pw){c.strokeStyle=C.cross;c.setLineDash([4,4]);c.beginPath();c.moveTo(Math.round(m.snapX??m.x)+.5,top);c.lineTo(Math.round(m.snapX??m.x)+.5,top+h);c.stroke();c.setLineDash([])}
      p.draw(c,this,a,b,y,top,h);c.restore();
      // axel
      c.fillStyle=C.text;c.font='10px Inter,system-ui,sans-serif';c.textAlign='left';c.textBaseline='middle';
      for(const v of (p.ticks?p.ticks(lo,hi):[hi-pad,(lo+hi)/2,lo+pad])){const yy=y(v);if(yy>top+6&&yy<top+h-4)c.fillText(p.fmt?p.fmt(v):v.toFixed(2),pw+6,yy)}
      // titel med värde under musen
      const i=m&&m.i!=null&&m.i>=0&&m.i<=this.last()?m.i:this.last();c.font='11px Inter,system-ui,sans-serif';c.fillStyle=C.textStrong;c.fillText(p.title(i),8,top+11);
      if(m&&m.y>top&&m.y<top+h&&m.x<pw){const v=lo+(1-(m.y-top-4)/(h-8))*(hi-lo);c.strokeStyle=C.cross;c.setLineDash([4,4]);c.beginPath();c.moveTo(0,m.y+.5);c.lineTo(pw,m.y+.5);c.stroke();c.setLineDash([]);
        c.fillStyle=C.tagBg;c.fillRect(pw,m.y-9,this.axisW,18);c.fillStyle=C.tagText;c.fillText(p.fmt?p.fmt(v):v.toFixed(2),pw+6,m.y)}
      c.textBaseline='alphabetic';top+=h}
  }
  _priceTag(y,text,bg,fg,sub){
    const c=this.ctx,pw=this.pw;if(y<-10||y>this.ph+10)return;
    const h=sub?32:18,yy=Math.max(0,Math.min(this.ph-h,y-9));
    c.fillStyle=bg;c.beginPath();c.moveTo(pw,y);c.lineTo(pw+5,yy);c.lineTo(pw+this.axisW,yy);c.lineTo(pw+this.axisW,yy+h);c.lineTo(pw+5,yy+h);c.closePath();c.fill();
    c.fillStyle=fg;c.font='600 11px Inter,system-ui,sans-serif';c.textAlign='left';c.textBaseline='middle';c.fillText(text,pw+8,yy+9);
    if(sub){c.font='10px Inter,system-ui,sans-serif';c.fillText(sub,pw+8,yy+24)}
  }
  _countdown(){
    if(this.limit!=null||!this.D)return null;const L=this.last(),end=this.D.t[L]+this.step,ms=end-Date.now();
    if(ms<=0||ms>this.step)return null;const s=Math.floor(ms/1000),h=Math.floor(s/3600),mm=Math.floor(s%3600/60),ss=s%60;
    return this.step>=DAY?null:(h?`${h}:${pad(mm)}:${pad(ss)}`:`${pad(mm)}:${pad(ss)}`);
  }
  _series(a,b){
    const c=this.ctx,C=this.colors,P=this.P,bs=this.bs,bw=Math.max(1,Math.round(bs*.72)),half=bw/2;
    if(this.type==='line'||this.type==='area'){
      c.beginPath();for(let i=a;i<=b;i++){const x=this.xOf(i),y=this.yOf(P.c[i]);i===a?c.moveTo(x,y):c.lineTo(x,y)}
      if(this.type==='area'){const g=c.createLinearGradient(0,0,0,this.ph);g.addColorStop(0,cA(C.line,.33));g.addColorStop(1,cA(C.line,0));c.save();c.lineTo(this.xOf(b),this.ph);c.lineTo(this.xOf(a),this.ph);c.closePath();c.fillStyle=g;c.fill();c.restore();
        c.beginPath();for(let i=a;i<=b;i++){const x=this.xOf(i),y=this.yOf(P.c[i]);i===a?c.moveTo(x,y):c.lineTo(x,y)}}
      c.strokeStyle=C.line;c.lineWidth=2;c.stroke();return}
    const fs=this.fSet,O=this.opt||{};
    for(let i=a;i<=b;i++){
      c.globalAlpha=fs&&fs.has(i)?.45:1;
      const o=P.o[i],cl=P.c[i],up=O.prevClose&&i>0?cl>=P.c[i-1]:cl>=o,x=Math.round(this.xOf(i));
      const yo=this.yOf(o),yc=this.yOf(cl),yh=this.yOf(P.h[i]),yl=this.yOf(P.l[i]);
      if(this.type==='bars'){c.strokeStyle=up?C.up:C.down;c.lineWidth=Math.max(1,bs/6);c.beginPath();c.moveTo(x+.5,yh);c.lineTo(x+.5,yl);c.moveTo(x-half,yo);c.lineTo(x,yo);c.moveTo(x+1,yc);c.lineTo(x+half+1,yc);c.stroke();continue}
      if(O.wick!==false){c.strokeStyle=up?C.wickUp:C.wickDown;c.lineWidth=1;c.beginPath();c.moveTo(x+.5,yh);c.lineTo(x+.5,yl);c.stroke()}
      const top=Math.min(yo,yc),h=Math.max(1,Math.abs(yc-yo));
      if(bw<=2){if(O.body!==false){c.fillStyle=up?C.up:C.down;c.fillRect(x,top,1,h)}continue}
      if(this.type==='hollow'&&up){c.strokeStyle=C.borderUp;c.strokeRect(x-half+.5,top+.5,bw-1,h-1);continue}
      if(O.body!==false){c.fillStyle=up?C.up:C.down;c.fillRect(x-half+.5,top,bw,h)}
      if(O.border!==false&&(O.body===false||C.borderUp!==C.up||C.borderDown!==C.down)){c.strokeStyle=up?C.borderUp:C.borderDown;c.strokeRect(x-half+.5,top+.5,bw-1,h-1)}
    }
    c.globalAlpha=1;
  }
  _volume(a,b){
    const c=this.ctx,v=this.D.v;let mx=0;for(let i=a;i<=b;i++)if(v[i]>mx)mx=v[i];if(!mx)return;
    const hmax=this.ph*.16,bw=Math.max(1,this.bs*.72);
    for(let i=a;i<=b;i++){const h=v[i]/mx*hmax;c.fillStyle=this.P.c[i]>=this.P.o[i]?this.colors.volUp:this.colors.volDown;c.fillRect(this.xOf(i)-bw/2,this.ph-h,bw,h)}
  }
  _sessions(a,b){
    const c=this.ctx,cfg=this.sessionCfg||{list:[{on:true,name:'Asien',start:'00:00',end:'09:00',color:'#9c27b0'},{on:true,name:'London',start:'09:00',end:'17:30',color:'#2196f3'},{on:true,name:'New York',start:'15:30',end:'22:00',color:'#ff9800'}],style:'band',labels:true,opacity:8};
    const hexA=(h,al)=>cA(h,al);
    const hm=v=>{const m=/^(\d{1,2}):(\d{2})$/.exec(String(v||''));return m?[Math.min(24,+m[1]),Math.min(59,+m[2])]:null};
    const t0=this.timeAt(a),t1=this.timeAt(b),D=this.D,last=this.last(),op=Math.max(1,Math.min(60,+cfg.opacity||8))/100;
    const idx=tm=>{let lo=0,hi=last;while(lo<hi){const m=(lo+hi)>>1;if(D.t[m]<tm)lo=m+1;else hi=m}return lo};
    c.font='10px Inter,sans-serif';c.textAlign='left';c.textBaseline='alphabetic';
    const d0=new Date(t0-2*DAY);d0.setHours(0,0,0,0);
    for(let d=new Date(d0);d.getTime()<=t1+DAY;d.setDate(d.getDate()+1)){
      for(const s of (cfg.list||[])){if(!s.on)continue;const A=hm(s.start),B=hm(s.end);if(!A||!B)continue;
        const en=new Date(d.getFullYear(),d.getMonth(),d.getDate(),B[0],B[1]).getTime();let st=new Date(d.getFullYear(),d.getMonth(),d.getDate(),A[0],A[1]).getTime();
        if(st>=en)st=new Date(d.getFullYear(),d.getMonth(),d.getDate()-1,A[0],A[1]).getTime();
        const wd=new Date(en-1).getDay();if(wd===0||wd===6)continue;if(en<t0||st>t1)continue;
        const x1=this.xOfTime(st),x2=this.xOfTime(en);if(x2-x1<1)continue;
        if(cfg.style==='box'||cfg.hl){const i0=idx(st),i1=Math.min(last,idx(en)-1);if(i1<i0)continue;let h=-Infinity,l=Infinity;for(let i=i0;i<=i1;i++){if(D.h[i]>h)h=D.h[i];if(D.l[i]<l)l=D.l[i]}
          const yh=this.yOf(h),yl=this.yOf(l);
          if(cfg.style==='box'){c.fillStyle=hexA(s.color,op*1.6);c.fillRect(x1,yh,x2-x1,yl-yh);c.strokeStyle=hexA(s.color,.7);c.lineWidth=1;c.strokeRect(Math.round(x1)+.5,Math.round(yh)+.5,Math.round(x2-x1),Math.round(yl-yh));
            if(cfg.labels&&x2-x1>40){c.fillStyle=hexA(s.color,.95);c.fillText(s.name,x1+3,yh-4)}}
          if(cfg.hl){c.strokeStyle=hexA(s.color,.9);c.setLineDash([4,3]);c.beginPath();c.moveTo(x1,Math.round(yh)+.5);c.lineTo(x2,Math.round(yh)+.5);c.moveTo(x1,Math.round(yl)+.5);c.lineTo(x2,Math.round(yl)+.5);c.stroke();c.setLineDash([])}}
        if(cfg.style!=='box'){c.fillStyle=hexA(s.color,op);c.fillRect(x1,0,x2-x1,this.ph);if(cfg.labels&&x2-x1>50){c.fillStyle=hexA(s.color,.8);c.fillText(s.name,x1+4,this.ph-6)}}}}
  }
  _timeTicks(a,b){
    const steps=[5,15,30,60,120,240,360,720,1440,2880,10080,43200,129600,525600].map(m=>m*60000);
    const pxPer=this.bs/this.step,target=95;let st=steps.find(s=>s*pxPer>=target)||steps[steps.length-1];
    if(st<this.step)st=this.step;
    const out=[],t0=this.timeAt(a-2),t1=this.timeAt(b+2);
    const Z=this.tz,off=tzOff(Z,t0);
    let lastDay=null,lastX=-1e9;
    const isMonthly=st>=43200*60000;
    if(isMonthly){const z0=zDate(Z,t0);let y=z0.getUTCFullYear(),mo=z0.getUTCMonth();const months=st>=525600*60000?12:st>=129600*60000?3:1;
      for(let g=0;g<2000;g++){const tm=zWall(Z,Date.UTC(y,mo,1));if(tm>t1)break;const x=this.xOfTime(tm);if(x-lastX>60){out.push({x,label:mo===0?String(y):MON[mo],major:mo===0});lastX=x}mo+=months;while(mo>11){mo-=12;y++}}return out}
    for(let tm=Math.ceil((t0+off)/st)*st-off;tm<=t1;tm+=st){
      const i=this.indexAt(tm);if(i<a-1||i>b+1)continue;
      const x=this.xOf(i);if(x-lastX<60)continue;
      const d=zDate(Z,tm),day=d.toISOString().slice(0,10),major=day!==lastDay&&(d.getUTCHours()===0&&d.getUTCMinutes()===0||st>=DAY);
      let label;if(st>=DAY)label=d.getUTCDate()===1?MON[d.getUTCMonth()]:String(d.getUTCDate());else label=major?`${d.getUTCDate()} ${MON[d.getUTCMonth()]}`:`${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
      out.push({x,label,major});lastDay=day;lastX=x;
    }
    return out;
  }

  /* ---------- interaktion ---------- */
  _bind(){
    const cv=this.cv;let drag=null;
    const pos=e=>{const r=cv.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top}};
    cv.addEventListener('wheel',e=>{e.preventDefault();const p=pos(e);
      if(p.x>this.pw){this.auto=false;this.pScale*=e.deltaY>0?1.08:1/1.08;this.invalidate();return}
      if(Math.abs(e.deltaX)>Math.abs(e.deltaY))this.pan(-e.deltaX);else this.zoom(e.deltaY>0?1/1.12:1.12,p.x)},{passive:false});
    cv.addEventListener('pointerdown',e=>{if(e.button===2)return;
      if(e.pointerType==='touch')return;const p=pos(e);
      if(this.emitCancelable('down',{...p,e}))return;
      cv.setPointerCapture(e.pointerId);
      drag={x:p.x,y:p.y,area:p.x>this.pw?(p.y<this.ph?'price':'plot'):p.y>this.ty?'time':'plot',right:this.right,bs:this.bs,scale:this.pScale,shift:this.pShift,lo:this.lo,hi:this.hi};
      if(drag.area==='plot')cv.style.cursor='grabbing';
    });
    cv.addEventListener('pointermove',e=>{
      if(e.pointerType==='touch')return;const p=pos(e);
      if(drag){
        if(drag.area==='plot'){this.right=drag.right-(p.x-drag.x)/drag.bs;
          if(!this.auto){const dp=(p.y-drag.y)/this.ph*(drag.hi-drag.lo);this.pShift=drag.shift+dp}this.clampView()}
        else if(drag.area==='price'){this.auto=false;this.pScale=Math.max(.05,Math.min(20,drag.scale*Math.exp((p.y-drag.y)/150)))}
        else if(drag.area==='time'){const f=Math.exp((p.x-drag.x)/200);this.bs=drag.bs*f;this.clampView()}
        this.invalidate();
      }
      this._moveMouse(p);this.emit('move',{...p,e});
    });
    const up=e=>{if(e.pointerType==='touch')return;if(drag){drag=null;cv.style.cursor=''}this.emit('up',{...pos(e),e})};
    cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);
    cv.addEventListener('pointerleave',e=>{if(e.pointerType==='touch')return;this.mouse=null;this.emit('cross',null);this.invalidate()});
    cv.addEventListener('contextmenu',e=>{e.preventDefault();if(this.onContext){const r=cv.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;this.onContext({x,y,clientX:e.clientX,clientY:e.clientY,area:x>this.pw?'price':y>this.ty?'time':y>this.ph?'pane':'plot',price:y<this.ph?this.pOf(y):null,time:this.timeAt(Math.round(this.iOf(x)))})}});
    cv.addEventListener('dblclick',e=>{const p=pos(e);if(p.x>this.pw){this.auto=true;this.pScale=1;this.pShift=0;this.invalidate()}else if(p.y>this.ph)this.goToEnd();else this.emit('dbl',{...p,e})});
    // touch
    const T={};let lastTap=0,press=null,press2=null,tStart=null;
    const ctxAt=p=>{if(!this.onContext||p.x>=this.pw||(this.canContext&&!this.canContext()))return false;const r2=cv.getBoundingClientRect();this.onContext({x:p.x,y:p.y,clientX:p.x+r2.left,clientY:p.y+r2.top,area:p.y>this.ty?'time':p.y>this.ph?'pane':'plot',price:p.y<this.ph?this.pOf(p.y):null,time:this.timeAt(Math.round(this.iOf(p.x))),touch:true});return true};
    cv.addEventListener('touchstart',e=>{e.preventDefault();const r=cv.getBoundingClientRect();
      for(const t of e.changedTouches)T[t.identifier]={x:t.clientX-r.left,y:t.clientY-r.top};
      const ids=Object.keys(T);
      if(ids.length===1){const p=T[ids[0]];tStart={...p};clearTimeout(press2);
        if(this.emitCancelable('down',{...p,touch:true})){press2=setTimeout(()=>{if(tStart)ctxAt(p)},800);return}
        drag={x:p.x,y:p.y,area:p.x>this.pw?'price':'plot',right:this.right,bs:this.bs,scale:this.pScale,moved:false};
        clearTimeout(press);press=setTimeout(()=>{if(drag&&!drag.moved){drag.cross=true;this._moveMouse(p)}},380);
        press2=setTimeout(()=>{if(drag&&!drag.moved&&tStart){const d0=drag;drag=null;this.mouse=null;this.invalidate();if(!ctxAt(p))drag=d0}},800)}
      else if(ids.length===2){clearTimeout(press2);const [p1,p2]=ids.map(i=>T[i]);drag={pinch:Math.hypot(p1.x-p2.x,p1.y-p2.y),bs:this.bs,mid:(p1.x+p2.x)/2}}
    },{passive:false});
    cv.addEventListener('touchmove',e=>{e.preventDefault();const r=cv.getBoundingClientRect();
      for(const t of e.changedTouches)if(T[t.identifier])T[t.identifier]={x:t.clientX-r.left,y:t.clientY-r.top};
      const ids=Object.keys(T);{const q=T[ids[0]];if(tStart&&q&&Math.hypot(q.x-tStart.x,q.y-tStart.y)>6){tStart=null;clearTimeout(press2)}}if(!drag)return;
      if(drag.pinch&&ids.length>=2){const [p1,p2]=ids.slice(0,2).map(i=>T[i]);const d=Math.hypot(p1.x-p2.x,p1.y-p2.y);const i=this.iOf(drag.mid);this.bs=drag.bs*d/drag.pinch;this.clampView();this.right=i+(this.pw-drag.mid-this.bs/2)/this.bs;this.clampView();this.invalidate();return}
      const p=T[ids[0]];if(!p)return;
      if(Math.hypot(p.x-drag.x,p.y-drag.y)>6){drag.moved=true;clearTimeout(press2)}
      if(this.emitCancelable('tmove',{...p,touch:true}))return;
      if(drag.cross){this._moveMouse(p);return}
      if(drag.area==='price'){this.auto=false;this.pScale=Math.max(.05,Math.min(20,drag.scale*Math.exp((p.y-drag.y)/150)))}
      else if(drag.moved){this.right=drag.right-(p.x-drag.x)/drag.bs;this.clampView();this.mouse=null}
      this.invalidate();
    },{passive:false});
    const tend=e=>{e.preventDefault();clearTimeout(press);clearTimeout(press2);tStart=null;const r=cv.getBoundingClientRect();let pt=null;
      for(const t of e.changedTouches){pt={x:t.clientX-r.left,y:t.clientY-r.top};delete T[t.identifier]}
      if(drag&&!drag.moved&&!drag.pinch&&pt){const now=Date.now();
        if(now-lastTap<300&&pt.x>this.pw){this.auto=true;this.pScale=1;this.pShift=0}
        lastTap=now;this.emit('tap',{...pt,touch:true});if(!drag.cross){this._moveMouse(pt)}}
      this.emit('up',{...(pt||{x:0,y:0}),touch:true});
      if(!Object.keys(T).length)drag=null;this.invalidate()};
    cv.addEventListener('touchend',tend,{passive:false});cv.addEventListener('touchcancel',tend,{passive:false});
  }
  emitCancelable(ev,a){for(const f of (this.listeners[ev]||[]))if(f(a)===true)return true;return false}
  _moveMouse(p){
    if(!this.D){this.mouse=p;return}
    const i=Math.round(this.iOf(p.x));let snapX=this.xOf(i);
    this.mouse={x:p.x,y:p.y,snapX,i};
    const L=this.last();this.emit('cross',i>=0&&i<=L?i:null);this.invalidate();
  }
}
KChart.defaultColors={bg:'#131722',grid:'#1e2330',text:'#8b93a6',textStrong:'#d1d4dc',axisLine:'#2a2e39',cross:'#9598a1',tagBg:'#363a45',tagText:'#e6e8ee',
  up:'#26a69a',down:'#ef5350',wickUp:'#26a69a',wickDown:'#ef5350',borderUp:'#26a69a',borderDown:'#ef5350',volUp:'rgba(38,166,154,.35)',volDown:'rgba(239,83,80,.35)',line:'#2962ff'};
KChart.lightColors={bg:'#ffffff',grid:'#f0f3fa',text:'#5d6473',textStrong:'#131722',axisLine:'#e0e3eb',cross:'#9598a1',tagBg:'#131722',tagText:'#ffffff',
  up:'#089981',down:'#f23645',wickUp:'#089981',wickDown:'#f23645',borderUp:'#089981',borderDown:'#f23645',volUp:'rgba(8,153,129,.3)',volDown:'rgba(242,54,69,.3)',line:'#2962ff'};
window.KChart=KChart;
})();
