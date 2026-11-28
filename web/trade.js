/* Kronos Forecast – demokonto (paper trading) med futureskontrakt, för live och replay. */
(function(){
'use strict';
// Kontraktsspecifikationer (CME). pv = dollar per 1,0 i pris. marg = ungefärlig dagsmarginal hos rabattmäklare.
const SPECS={
  NQ:{sym:'NQ',name:'NQ · E-mini Nasdaq 100',pv:20,tick:.25,comm:4.5,marg:1000},
  MNQ:{sym:'NQ',name:'MNQ · Micro Nasdaq 100',pv:2,tick:.25,comm:1.24,marg:100},
  ES:{sym:'ES',name:'ES · E-mini S&P 500',pv:50,tick:.25,comm:4.5,marg:500},
  MES:{sym:'ES',name:'MES · Micro S&P 500',pv:5,tick:.25,comm:1.24,marg:50},
  GC:{sym:'XAUUSD',name:'GC · Guld (100 oz)',pv:100,tick:.1,comm:4.5,marg:1000},
  MGC:{sym:'XAUUSD',name:'MGC · Micro guld (10 oz)',pv:10,tick:.1,comm:1.24,marg:100},
};
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const roundTick=(p,t)=>Math.round(p/t)*t;

function newAccount(size){return {start:size,balance:size,positions:[],orders:[],history:[],equity:[[Date.now(),size]],created:Date.now()}}

class Paper{
  constructor(){
    this.state={mode:'live',accounts:{live:newAccount(50000),replay:newAccount(50000)},
      ai:{on:false,threshold:65,riskPct:1,maxQty:5,tpQ:75,slQ:20,rrMode:'auto',rrMin:1,rrMax:5,rrFixed:2,every:4,contract:{NQ:'MNQ',ES:'MES',XAUUSD:'MGC'}},commission:true};
    this.onChange=()=>{};this.onFill=()=>{};this.prices={};
  }
  load(s){if(s&&s.specs)for(const [k,v] of Object.entries(s.specs))if(!SPECS[k])SPECS[k]=v;
    if(s&&s.accounts){this.state=Object.assign(this.state,s);this.state.ai=Object.assign({on:false,threshold:65,riskPct:1,maxQty:5,tpQ:75,slQ:20,rrMode:'auto',rrMin:1,rrMax:5,rrFixed:2,every:4,contract:{NQ:'MNQ',ES:'MES',XAUUSD:'MGC'}},s.ai||{})}}
  get acc(){return this.state.accounts[this.state.mode]}
  setMode(m){this.state.mode=m;this.changed()}
  reset(size,mode){this.state.accounts[mode||this.state.mode]=newAccount(size);this.changed()}
  changed(){this.onChange(this.state)}
  spec(c){return SPECS[c]}
  contractsFor(sym){return Object.keys(SPECS).filter(k=>SPECS[k].sym===sym)}
  // aktier, krypto, valutor m.m.: handlas i hela enheter (1 st = 1 aktie/mynt), marginal ca 20 %
  ensureSpec(sym,price,name){if(this.contractsFor(sym).length||!price)return;
    const tick=price>=100?.01:price>=1?.001:price>=.01?.00001:1e-8;
    SPECS[sym]={sym,name:(name||sym.split(':').pop())+' · 1 st',pv:1,tick,comm:0,marg:price*.2,generic:true};
    (this.state.specs=this.state.specs||{})[sym]=SPECS[sym]}
  setPrice(sym,p,t){this.prices[sym]={p,t:t||Date.now()}}
  price(sym){return this.prices[sym]?this.prices[sym].p:null}
  unreal(pos){const p=this.price(SPECS[pos.contract].sym);return p==null?0:(p-pos.entry)*pos.side*pos.qty*SPECS[pos.contract].pv}
  equity(){const a=this.acc;return a.balance+a.positions.reduce((s,p)=>s+this.unreal(p),0)}
  marginUsed(){return this.acc.positions.reduce((s,p)=>s+SPECS[p.contract].marg*p.qty,0)}
  comm(c,qty){return this.state.commission?SPECS[c].comm/2*qty:0}
  // order
  place(o,t){
    const a=this.acc,sp=SPECS[o.contract];if(!sp)throw new Error('okänt kontrakt');
    const qty=Math.max(1,Math.floor(o.qty||1)),p=this.price(sp.sym);
    if(p==null)throw new Error('inget pris än');
    if(this.marginUsed()+sp.marg*qty>this.equity())throw new Error(`för lite kapital – ${qty} st ${o.contract} kräver ca $${(sp.marg*qty).toLocaleString('en-US')} i marginal`);
    const ord={id:uid(),contract:o.contract,side:o.side,qty,type:o.type||'market',price:o.price!=null?roundTick(o.price,sp.tick):null,
      sl:o.sl!=null&&o.sl!==''?roundTick(+o.sl,sp.tick):null,tp:o.tp!=null&&o.tp!==''?roundTick(+o.tp,sp.tick):null,by:o.by||'Du',t:t||Date.now(),note:o.note||''};
    if(ord.sl!=null&&(ord.side>0?ord.sl>=(ord.price??p):ord.sl<=(ord.price??p)))throw new Error('stop loss ligger på fel sida om priset');
    if(ord.tp!=null&&(ord.side>0?ord.tp<=(ord.price??p):ord.tp>=(ord.price??p)))throw new Error('take profit ligger på fel sida om priset');
    if(ord.type==='market'){this.fill(ord,p,t);}
    else{if(ord.price==null)throw new Error('ange ett pris för limit/stop');a.orders.push(ord);this.changed()}
    return ord;
  }
  cancel(id){const a=this.acc;a.orders=a.orders.filter(o=>o.id!==id);this.changed()}
  fill(ord,price,t){
    const a=this.acc,sp=SPECS[ord.contract];price=roundTick(price,sp.tick);
    // nettning: motsatt position i samma kontrakt stängs först
    let qty=ord.qty;
    for(const pos of a.positions.filter(p=>p.contract===ord.contract&&p.side!==ord.side)){
      if(qty<=0)break;const q=Math.min(qty,pos.qty);this._close(pos,q,price,t,'Motorder');qty-=q;}
    if(qty>0){a.balance-=this.comm(ord.contract,qty);
      a.positions.push({id:uid(),contract:ord.contract,side:ord.side,qty,entry:price,t:t||Date.now(),sl:ord.sl,tp:ord.tp,by:ord.by,maxT:ord.maxT||null,note:ord.note});}
    this.onFill({type:'in',ord,price,t});this.changed();
  }
  closePos(id,t,reason){const a=this.acc,pos=a.positions.find(p=>p.id===id);if(!pos)return;const p=this.price(SPECS[pos.contract].sym);if(p==null)return;this._close(pos,pos.qty,p,t,reason||'Manuell');this.changed()}
  closeAll(t){for(const pos of [...this.acc.positions])this.closePos(pos.id,t,'Stäng alla')}
  _close(pos,qty,price,t,reason){
    const a=this.acc,sp=SPECS[pos.contract];const pnl=(price-pos.entry)*pos.side*qty*sp.pv,c=this.comm(pos.contract,qty);
    a.balance+=pnl-c;
    a.history.push({id:uid(),contract:pos.contract,side:pos.side,qty,entry:pos.entry,exit:price,tIn:pos.t,tOut:t||Date.now(),pnl:pnl-c-this.comm(pos.contract,qty),comm:c*2,reason,by:pos.by});
    pos.qty-=qty;if(pos.qty<=0)a.positions=a.positions.filter(p=>p!==pos);
    a.equity.push([t||Date.now(),a.balance]);if(a.equity.length>5000)a.equity.splice(0,a.equity.length-5000);
    this.onFill({type:'out',pos,price,t,reason,pnl});
  }
  modify(id,f){const a=this.acc,x=a.positions.find(p=>p.id===id)||a.orders.find(o=>o.id===id);if(!x)return;const sp=SPECS[x.contract];
    for(const k of ['sl','tp','price'])if(k in f)x[k]=f[k]==null||f[k]===''?null:roundTick(+f[k],sp.tick);this.changed()}
  // kör en candle (replay) eller ett nytt pris (live)
  processBar(sym,bar,idx){
    const a=this.acc;let ch=false;
    for(const o of [...a.orders]){if(SPECS[o.contract].sym!==sym||bar.t<=o.t-1)continue;
      const hitP=o.type==='limit'?(o.side>0?bar.l<=o.price:bar.h>=o.price):(o.side>0?bar.h>=o.price:bar.l<=o.price);
      if(hitP){a.orders=a.orders.filter(x=>x!==o);const fp=o.type==='limit'?o.price:(o.side>0?Math.max(o.price,bar.o):Math.min(o.price,bar.o));this.fill(o,fp,bar.t);ch=true}}
    for(const pos of [...a.positions]){if(SPECS[pos.contract].sym!==sym||bar.t<=pos.t)continue;
      const slHit=pos.sl!=null&&(pos.side>0?bar.l<=pos.sl:bar.h>=pos.sl),tpHit=pos.tp!=null&&(pos.side>0?bar.h>=pos.tp:bar.l<=pos.tp);
      if(slHit){this._close(pos,pos.qty,pos.side>0?Math.min(pos.sl,bar.o):Math.max(pos.sl,bar.o),bar.t,'Stop loss');ch=true;continue}
      if(tpHit){this._close(pos,pos.qty,pos.side>0?(bar.o>=pos.tp?bar.o:pos.tp):(bar.o<=pos.tp?bar.o:pos.tp),bar.t,'Take profit');ch=true;continue}
      if(pos.maxT&&bar.t>=pos.maxT){this._close(pos,pos.qty,bar.c,bar.t,'Tidsgräns');ch=true}}
    if(ch)this.changed();
  }
  processPrice(sym,p,t){ // live: kolla bara korsningar mot senaste pris
    this.setPrice(sym,p,t);const a=this.acc;let ch=false;
    for(const o of [...a.orders]){if(SPECS[o.contract].sym!==sym)continue;
      const hit=o.type==='limit'?(o.side>0?p<=o.price:p>=o.price):(o.side>0?p>=o.price:p<=o.price);
      if(hit){a.orders=a.orders.filter(x=>x!==o);this.fill(o,o.type==='limit'?o.price:p,t);ch=true}}
    for(const pos of [...a.positions]){if(SPECS[pos.contract].sym!==sym)continue;
      if(pos.sl!=null&&(pos.side>0?p<=pos.sl:p>=pos.sl)){this._close(pos,pos.qty,pos.sl,t,'Stop loss');ch=true;continue}
      if(pos.tp!=null&&(pos.side>0?p>=pos.tp:p<=pos.tp)){this._close(pos,pos.qty,pos.tp,t,'Take profit');ch=true;continue}
      if(pos.maxT&&t>=pos.maxT){this._close(pos,pos.qty,p,t,'Tidsgräns');ch=true}}
    if(ch)this.changed();
  }
  // AI-beslut utifrån en Kronos-prognos
  aiDecision(fc,sym){
    const A=this.state.ai,paths=fc.paths;if(!paths||!paths.length)return {action:'none',why:'ingen prognos'};
    const p0=fc.p0,fin=paths.map(p=>p[p.length-1]).sort((a,b)=>a-b),n=fin.length,q=f=>fin[Math.min(n-1,Math.max(0,Math.round(f*(n-1))))];
    const up=fin.filter(x=>x>p0).length/n*100,th=A.threshold;
    let side=0;if(up>=th)side=1;else if(100-up>=th)side=-1;
    if(!side)return {action:'none',why:`osäker: ${up.toFixed(0)}% av vägarna upp (kräver ${th}%)`};
    // Stopp: bortom där de flesta vägarna går emot under vägen. Mål: ett jämnt R-tal (1:1 ... 1:5) som räknas fram
    // genom att spela upp varje Kronos-väg och se vilket mål som ger bäst förväntat utfall (vad som träffas först).
    const ext=paths.map(p=>side>0?Math.min(...p):Math.max(...p)).sort((a,b)=>a-b),m=ext.length;
    const qe=f=>ext[Math.min(m-1,Math.max(0,Math.round(f*(m-1))))];
    const raw=side>0?q(A.tpQ/100):q(1-A.tpQ/100),T=Math.abs(raw-p0);
    if(side>0&&raw<=p0||side<0&&raw>=p0)return {action:'none',why:'målet hamnade på fel sida om priset'};
    let d=Math.abs(p0-qe(side>0?A.slQ/100:1-A.slQ/100));
    const adv=side>0?qe(A.slQ/100)>=p0:qe(1-A.slQ/100)<=p0; // vägarna gick aldrig emot
    if(adv||!(d>0))d=T/2;
    d=Math.max(Math.min(d,T),T*.2); // stoppet får aldrig vara längre än det vägarna pekar mot
    const rrMin=Math.max(1,Math.min(5,+A.rrMin||1)),rrMax=Math.max(rrMin,Math.min(5,+A.rrMax||5));
    const evOf=k=>{let ev=0,hit=0;const tp=p0+side*k*d,sl=p0-side*d;
      for(const p of paths){let r=null;for(const x of p){if(side>0?x<=sl:x>=sl){r=-1;break}if(side>0?x>=tp:x<=tp){r=k;hit++;break}}
        if(r==null)r=Math.max(-1,Math.min(k,(p[p.length-1]-p0)*side/d));ev+=r}
      return {k,ev:ev/paths.length,hit:hit/paths.length}};
    let best=null;const tried=[];
    if(A.rrMode==='fixed'){best=evOf(Math.max(1,Math.min(5,+A.rrFixed||2)));tried.push(best)}
    else for(let k=rrMin;k<=rrMax+1e-9;k+=.5){const e=evOf(k);tried.push(e);if(e.hit<1/(k+1)&&k>rrMin)continue; // målet måste nås tillräckligt ofta för att förhållandet ska löna sig
      if(!best||e.ev>best.ev+1e-9)best=e}
    if(!best||best.ev<=.05)return {action:'none',why:`inget bra risk/reward: bästa ${best?'1:'+best.k:'-'} gav ${best?best.ev.toFixed(2):'?'}R i snitt`};
    const tp=p0+side*best.k*d,sl=p0-side*d;
    const list=this.contractsFor(sym),c=A.contract[sym]&&SPECS[A.contract[sym]]?A.contract[sym]:(list[1]||list[0]),sp=SPECS[c];if(!sp)return {action:'none',why:'inget kontrakt för den här marknaden'};
    const risk=Math.abs(p0-sl)*sp.pv,cap=sp.generic?Math.floor(this.equity()*.5/p0):A.maxQty;
    let qty=Math.floor(this.equity()*A.riskPct/100/Math.max(risk,1e-9));qty=Math.max(0,Math.min(cap,qty));
    if(!qty)return {action:'none',why:`risken per kontrakt ($${Math.round(risk)}) är större än ${A.riskPct}% av kontot`};
    return {action:side>0?'buy':'sell',side,contract:c,qty,tp,sl,up,rr:best.k,ev:best.ev,hit:best.hit};
  }
  stats(acc){
    const a=acc||this.acc,h=a.history,n=h.length,w=h.filter(x=>x.pnl>0),l=h.filter(x=>x.pnl<=0);
    const gw=w.reduce((s,x)=>s+x.pnl,0),gl=-l.reduce((s,x)=>s+x.pnl,0);
    let peak=a.start,dd=0;for(const [,e] of a.equity){peak=Math.max(peak,e);dd=Math.max(dd,peak-e)}
    const net=h.reduce((s,x)=>s+x.pnl,0);
    return {n,wins:w.length,losses:l.length,winRate:n?w.length/n*100:0,pf:gl?gw/gl:(gw?Infinity:0),avgW:w.length?gw/w.length:0,avgL:l.length?-gl/l.length:0,
      exp:n?net/n:0,net,ret:net/a.start*100,dd,ddPct:peak?dd/peak*100:0,best:n?Math.max(...h.map(x=>x.pnl)):0,worst:n?Math.min(...h.map(x=>x.pnl)):0,
      ai:h.filter(x=>x.by==='AI'),you:h.filter(x=>x.by!=='AI')};
  }
}
Paper.SPECS=SPECS;
window.Paper=Paper;
})();
