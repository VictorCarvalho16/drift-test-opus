import RAPIER from '@dimforge/rapier3d-compat';
import { Car, BASE, DT, KeyboardFilter, mf } from './car.ts';
await RAPIER.init();
const D=180/Math.PI, off={throttle:0,brake:0,steer:0,handbrake:0,clutch:0};
if(process.argv[2]!=='tune')console.log('mf pico',mf(1).toFixed(3),'s=3',mf(3).toFixed(3),'s=10',mf(10).toFixed(3));
{ const c=new Car(RAPIER,BASE); for(let i=0;i<240*4;i++)c.step(off); const L=c.wheels.map(w=>w.load); const s=c.state(); console.log('repouso cargas',L.map(x=>x|0),'soma/peso',(L.reduce((a,b)=>a+b)/(BASE.mass*9.81)).toFixed(4),'v',s.speed.toExponential(1),'y',s.y.toFixed(3)); }
{ const c=new Car(RAPIER,BASE); c.gear=1; c.autoGear=true; let t100=0; for(let i=0;i<240*12;i++){c.step({...off,throttle:1}); if(!t100&&c.state().speed>27.78)t100=c.time;} const s=c.state(); console.log('0-100',t100.toFixed(2),'v@12s',(s.speed*3.6).toFixed(0),'beta',(s.beta*D).toFixed(2)); const x0=s.z; let n=0; while(c.state().speed>.3&&n++<3000)c.step({...off,brake:.5,clutch:1}); console.log('freada dist',(c.state().z-x0).toFixed(1),'t',(n*DT).toFixed(1)); }
// Piloto de TECLADO: só liga/desliga, decide a 10 Hz e reage com atraso de 150 ms. Sentido: esquerda.
export function pilot(setup,assist,opt={}){ const c=new Car(RAPIER,setup), kf=new KeyboardFilter(assist);Object.assign(kf,opt.kf??{}); c.gear=1;c.autoGear=true; const log=[]; const buf=[]; let keys={},phase=0,tDrift=0,tEnd=0; const tgt=(opt.tgt??33)/D, vt=opt.v??11; let res={init:null,hold:[],speeds:[],rec:null,spun:false};
 for(let i=0;i<240*40;i++){ const s=c.state(), a=-s.beta; if(i%4===0)buf.push({...s,a,t:c.time}); 
  if(i%24===0){ const o=buf[Math.max(0,buf.length-1-(opt.lag??9))]; const da=(-(o.yawRate)); 
   if(phase===0){keys={up:true}; if(o.speed>(opt.entry??14)){phase=1;c.autoGear=false;c.gear=2;tDrift=c.time;}}
   else if(phase===1){keys={left:true,space:c.time-tDrift<(opt.hb??.35),up:c.time-tDrift>.3}; if(o.a>(opt.trig??8)/D){phase=2;res.init=c.time-tDrift;tDrift=c.time;} else if(c.time-tDrift>4){res.fail='não iniciou';break;}}
   else if(phase===2){ // ângulo previsto = ângulo + taxa
     const o2=buf[Math.max(0,buf.length-1-(opt.lag??9)-6)]; const rate=(o.a-o2.a)/Math.max(.01,o.t-o2.t); const pred=o.a+rate*(opt.look??.25);
     keys={left:pred<tgt-3/D,right:pred>tgt+4/D,up:pred<tgt+(opt.lift??15)/D}; if(c.time-tDrift>12){phase=3;tEnd=c.time;} }
   else {keys={}; if(Math.abs(o.a)<5/D&&Math.abs(o.yawRate)<.15&&!res.rec)res.rec=c.time-tEnd; if(c.time-tEnd>4)break;}
  }
  if(phase===2&&c.time-tDrift>2){res.hold.push(a*D);res.speeds.push(s.speed);} if(phase>=2&&Math.abs(a)>95/D){res.spun=true;break;}
  c.step(kf.update(keys,c,DT)); if(opt.trace&&i%60===0)console.log(c.time.toFixed(2),phase,'a',(a*D).toFixed(0),'v',s.speed.toFixed(1),'r',s.yawRate.toFixed(2),'st',(kf.steer*setup.steerLockDeg).toFixed(0),'thr',kf.thr.toFixed(1),'g',c.gear,'rpm',c.rpm|0,'sl',c.wheels.map(w=>w.slip.toFixed(1)).join(' '),Object.keys(keys).filter(k=>keys[k]).join('+')); }
 const h=res.hold,m=h.reduce((x,y)=>x+y,0)/(h.length||1); const mean=res.speeds.reduce((x,y)=>x+y,0)/(res.speeds.length||1);
 return {init:res.init?.toFixed(2),fail:res.fail,spun:res.spun,holdS:(h.length*DT).toFixed(1),mean:m.toFixed(1),min:Math.min(...h).toFixed(0),max:Math.max(...h).toFixed(0),pct2045:(100*h.filter(x=>x>=20&&x<=45).length/(h.length||1)).toFixed(0)+'%',v:mean.toFixed(1),rec:res.rec?.toFixed(2)}; }
// Piloto analógico: existe equilíbrio sustentável? PD no ângulo pelo esterço, velocidade pelo acelerador.
export function analog(setup,tgtDeg,vt,trace){const c=new Car(RAPIER,setup);c.gear=1;c.autoGear=true;let ph=0,t0=0,thr=0,st=0;const H=[],V=[],S=[],Rr=[],K=[],Q=[];for(let i=0;i<240*26;i++){const s=c.state(),a=-s.beta;let inp={...off};if(ph===0){inp.throttle=1;if(s.speed>vt+3){ph=1;c.autoGear=false;c.gear=2;t0=c.time;}}
 else if(ph===1){inp={...off,steer:.5,handbrake:c.time-t0<.35?1:0,clutch:c.time-t0<.35?1:0,throttle:c.time-t0>.35?.8:0};if(a>12/D){ph=2;t0=c.time;}if(c.time-t0>4)break;}
 else{const self=Math.atan2(s.vy+1.22*s.yawRate,s.vx),lock=setup.steerLockDeg/D;const e=tgtDeg/D-a,adot=c._pa===undefined?0:(a-c._pa)/DT;c._ad=(c._ad??0)*.97+adot*.03;const af=Math.max(-10/D,Math.min(10/D,4.5/D+.35*(2.2*e-c._ad)));const w=Math.max(-1,Math.min(1,(self+af)/lock));st+=Math.max(-5*DT,Math.min(5*DT,w-st));inp.steer=st;const wt=s.speed*(.05+tgtDeg/D)*Math.max(.5,Math.min(1.3,1+.15*(vt-s.speed)));const rs=(c.wheels[2].omega+c.wheels[3].omega)/2*.32-s.vx;c._I=Math.max(0,Math.min(1,(c._I??.6)+.3*(wt-rs)*DT));const kth=Math.max(0,Math.min(1,c._I+.15*(wt-rs)));thr+=Math.max(-5*DT,Math.min(5*DT,kth-thr));inp.throttle=thr;if(c.time-t0>4){H.push(a*D);V.push(s.speed);S.push(st*setup.steerLockDeg);Rr.push(s.speed/s.yawRate);K.push(thr);Q.push(c.wheels[3].omega*.32/s.vx-1)} if(Math.abs(a)>100/D||c.time-t0>14)break;}
 c._pa=a;c.step(inp);if(trace&&i%60===0)console.log(c.time.toFixed(2),ph,(a*D).toFixed(0),s.speed.toFixed(1),(st*52).toFixed(0),thr.toFixed(2));}
 const m=x=>(x.reduce((p,q)=>p+q,0)/(x.length||1));return{tgtDeg,vt,hold:(H.length*DT).toFixed(1),ang:m(H).toFixed(1),min:Math.min(...H).toFixed(0),max:Math.max(...H).toFixed(0),v:m(V).toFixed(1),esterco:m(S).toFixed(1),slipT:(m(Q)).toFixed(2),raio:m(Rr).toFixed(1),acel:m(K).toFixed(2),in2045:(100*H.filter(x=>x>=20&&x<=45).length/(H.length||1)).toFixed(0)+'%'};}
const o2=JSON.parse(process.argv[4]??'{}');
if(process.argv[2]==='trace')pilot(BASE,+(process.argv[3]??1),{...o2,trace:true});
else if(process.argv[2]==='tune'){const [idx,n]=[+process.argv[3],+(process.argv[5]??40)];let seed=idx*7919+1;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;const pick=a=>a[Math.floor(rnd()*a.length)];const R=[];for(let i=0;i<n;i++){const kf={kRate:pick([.2,.3,.45,.6]),rateAsk:pick([18,25,32,40]),steerRate:pick([4,5,7]),driftOn:pick([5,8,12]),spinK:pick([1.2,1.7,2.4])};const o={look:pick([.25,.35,.45]),tgt:pick([30,33]),lift:pick([15,40]),kf};const r=pilot(BASE,1,o);R.push([r.spun||r.fail?0:parseFloat(r.pct2045),JSON.stringify(o),JSON.stringify(r)]);}R.sort((a,b)=>b[0]-a[0]);for(const x of R.slice(0,4))console.log(x.join(' '));}
else if(process.argv[2]==='analog'){for(const t of [20,30,40])for(const v of [8,10,12,14])console.log(JSON.stringify(analog(BASE,t,v)));}

