import RAPIER from '@dimforge/rapier3d-compat';
import { Car, BASE, DT } from './car.ts';
await RAPIER.init(); const off={throttle:0,brake:0,steer:0,handbrake:0,clutch:0},D=180/Math.PI;
{const c=new Car(RAPIER,BASE);for(let i=0;i<960;i++){c.step(off);if(i%120==0)console.log('rest',c.time.toFixed(2),c.state().vx.toFixed(2),'rpm',c.rpm|0,'om',c.wheels[2].omega.toFixed(1))}}
// aderência lateral em regime: círculo com esterço fixo pequeno, roda livre
for(const st of [.05,.1,.2,.35]){const c=new Car(RAPIER,BASE);c.gear=3;let ay=0;for(let i=0;i<240*10;i++){const s=c.state();const thr=Math.min(1,Math.max(0,(15-s.speed)*.3));c.step({...off,steer:c.time>5?st:0,throttle:thr});}const s=c.state();console.log('steer',st,'v',s.speed.toFixed(1),'r',s.yawRate.toFixed(2),'ay/g',(s.speed*s.yawRate/9.81).toFixed(2),'beta',(s.beta*D).toFixed(1),'slip',c.wheels.map(w=>w.slip.toFixed(2)).join(' '),'mu',c.wheels.map(w=>w.muEff.toFixed(2)).join(' '),'Fz',c.wheels.map(w=>w.load|0).join(' '),'cam',c.wheels.map(w=>(w.camber*D).toFixed(1)).join(' '));}
