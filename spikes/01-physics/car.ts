// SPIKE DESCARTÁVEL. Prova: corpo rígido Rapier + pneu/suspensão/transmissão próprios.
// Eixos: +Z frente, +Y cima, +X esquerda (destro). Guinada e esterço positivos = esquerda.
import type RAPIER_NS from '@dimforge/rapier3d-compat';
type R = typeof RAPIER_NS;
export type Diff = 'open' | 'lsd' | 'welded';
export interface Setup {
  mass: number; frontWeight: number; powerCv: number; steerLockDeg: number; camberFDeg: number; casterDeg: number;
  muF: number; muR: number; kF: number; kR: number; cF: number; cR: number; arbF: number; arbR: number;
  diff: Diff; finalDrive: number; brakeBias: number;
}
export const BASE: Setup = {
  mass: 1250, frontWeight: 0.53, powerCv: 280, steerLockDeg: 52, camberFDeg: -3, casterDeg: 6,
  muF: 1.08, muR: 1.0, kF: 55000, kR: 45000, cF: 4200, cR: 3800, arbF: 18000, arbR: 8000,
  diff: 'lsd', finalDrive: 3.9, brakeBias: 0.65,
};
export interface Input { throttle: number; brake: number; steer: number; handbrake: number; clutch: number } // steer = ângulo de roda / batente, -1..1
const RAD = Math.PI / 180, G = 9.81, WB = 2.6, TR = 1.56, CGH = 0.48, RW = 0.32, IW = 1.2, IE = 0.16;
const GEARS = [3.4, 2.05, 1.45, 1.1, 0.88], L_RELAX = 0.25, SUB = 4;
export const DT = 1 / 240;
const cross = (a: number[], b: number[]) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
const dot = (a: number[], b: number[]) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const norm = (a: number[]) => { const l = Math.hypot(a[0],a[1],a[2]) || 1; return [a[0]/l,a[1]/l,a[2]/l]; };
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** Curva normalizada: pico 1 em s=1, assíntota ~0,80 em escorregamento total. */
export const mf = (s: number) => { const C = 1.41, E = 0.0, B = Math.tan(Math.PI/2/C); const x = B*s; return Math.sin(C*Math.atan(x - E*(x-Math.atan(x)))); };

export interface Wheel { x: number; z: number; omega: number; angle: number; steer: number; comp: number; prevComp: number; load: number; ux: number; uy: number; fx: number; fy: number; use: number; slip: number; camber: number; muEff: number; contact: boolean }
export class Car {
  s: Setup; world: RAPIER_NS.World; body: RAPIER_NS.RigidBody; wheels: Wheel[]; private R: R;
  rpm = 1000; gear = 2; we = 100; time = 0; autoGear = false; private ray: RAPIER_NS.Ray; private shiftT = 0;
  constructor(R: R, s: Setup) {
    this.R = R; this.s = s; this.world = new R.World({ x: 0, y: -G, z: 0 }); this.world.timestep = DT;
    this.world.createCollider(R.ColliderDesc.cuboid(2000, 0.5, 2000).setTranslation(0, -0.5, 0));
    const b = R.RigidBodyDesc.dynamic().setTranslation(0, CGH + 0.02, 0).setCanSleep(false)
      .setAdditionalMassProperties(s.mass, { x: 0, y: 0, z: 0 }, { x: s.mass*1.45, y: s.mass*1.6, z: s.mass*0.36 }, { x: 0, y: 0, z: 0, w: 1 });
    this.body = this.world.createRigidBody(b);
    this.world.createCollider(R.ColliderDesc.cuboid(0.85, 0.3, 2.05).setTranslation(0, 0.1, 0).setDensity(0).setFriction(0.3), this.body);
    const zf = WB*(1-s.frontWeight), zr = -WB*s.frontWeight;
    this.wheels = [[TR/2, zf], [-TR/2, zf], [TR/2, zr], [-TR/2, zr]].map(([x, z]) => ({ x, z, omega: 0, angle: 0, steer: 0, comp: 0, prevComp: 0, load: 0, ux: 0, uy: 0, fx: 0, fy: 0, use: 0, slip: 0, camber: 0, muEff: 1, contact: false }));
    this.ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
  }
  engineTorque(w: number, thr: number) { // Nm, curva suave escalada para a potência pedida
    const rpm = w*30/Math.PI, x = rpm/6500; const shape = clamp(0.55 + 1.05*x - 0.62*x*x, 0, 1);
    const wPeak = 6500*Math.PI/30, Tp = this.s.powerCv*735.5/wPeak/(0.55+1.05-0.62);
    const drag = 15 + 0.035*w; if (rpm > 7200) return -drag*2;
    const idle = rpm < 950 ? (950-rpm)*0.5 : 0; return Tp*shape*thr - drag*(1-thr) + idle;
  }
  state() {
    const v = this.body.linvel(), q = this.body.rotation(), w = this.body.angvel(), p = this.body.translation();
    const f = [2*(q.x*q.z+q.w*q.y), 2*(q.y*q.z-q.w*q.x), 1-2*(q.x*q.x+q.y*q.y)];
    const l = [1-2*(q.y*q.y+q.z*q.z), 2*(q.x*q.y+q.w*q.z), 2*(q.x*q.z-q.w*q.y)];
    const vx = v.x*f[0]+v.y*f[1]+v.z*f[2], vy = v.x*l[0]+v.y*l[1]+v.z*l[2];
    return { x: p.x, y: p.y, z: p.z, vx, vy, speed: Math.hypot(v.x, v.z), beta: Math.hypot(vx,vy) > 1 ? Math.atan2(vy, vx) : 0, yawRate: w.y, heading: Math.atan2(f[0], f[2]), up: 1-2*(q.x*q.x+q.z*q.z) };
  }
  step(inp: Input) {
    const { s, body } = this, p = body.translation(), q = body.rotation(), lv = body.linvel(), av = body.angvel();
    const P = [p.x,p.y,p.z], V = [lv.x,lv.y,lv.z], W = [av.x,av.y,av.z];
    const X = [1-2*(q.y*q.y+q.z*q.z), 2*(q.x*q.y+q.w*q.z), 2*(q.x*q.z-q.w*q.y)];
    const Y = [2*(q.x*q.y-q.w*q.z), 1-2*(q.x*q.x+q.z*q.z), 2*(q.y*q.z+q.w*q.x)];
    const Z = [2*(q.x*q.z+q.w*q.y), 2*(q.y*q.z-q.w*q.x), 1-2*(q.x*q.x+q.y*q.y)];
    body.resetForces(true); body.resetTorques(true); // addForceAtPoint acumula força E torque
    const lock = s.steerLockDeg*RAD, d = clamp(inp.steer,-1,1)*lock, rest = 0.34; // curso total do raio
    const ws = this.wheels;
    // Ackermann 50%: média entre paralelo e geometria perfeita
    const cot = Math.abs(d) > 1e-3 ? 1/Math.tan(d) : 0;
    for (let i = 0; i < 2; i++) { const side = i === 0 ? 1 : -1; const ack = cot ? Math.atan(1/(cot - side*TR/2/WB)) : 0; ws[i].steer = Math.abs(d) < 0.9 ? 0.5*d + 0.5*ack : d; }
    const vel: number[][] = [], cps: number[][] = [], dirs: number[][][] = [];
    for (let i = 0; i < 4; i++) {
      const w = ws[i], top = [0,1,2].map(k => P[k] + X[k]*w.x + Z[k]*w.z + Y[k]*0.18);
      this.ray.origin = { x: top[0], y: top[1], z: top[2] }; this.ray.dir = { x: -Y[0], y: -Y[1], z: -Y[2] };
      const hit = this.world.castRay(this.ray, rest + RW, true, undefined, undefined, undefined, body);
      w.contact = !!hit; const len = hit ? hit.timeOfImpact : rest + RW; w.prevComp = w.comp; w.comp = rest + RW - len;
      const cp = [0,1,2].map(k => top[k] - Y[k]*len); cps[i] = cp;
      const r = [cp[0]-P[0], cp[1]-P[1], cp[2]-P[2]], wr = cross(W, r); vel[i] = [V[0]+wr[0], V[1]+wr[1], V[2]+wr[2]];
      const cs = Math.cos(w.steer), sn = Math.sin(w.steer); const n = [0,1,0];
      const h = [0,1,2].map(k => Z[k]*cs + X[k]*sn); const lat = norm(cross(n, h)); dirs[i] = [norm(cross(lat, n)), lat];
    }
    for (let i = 0; i < 4; i++) {
      const w = ws[i], o = ws[i ^ 1], front = i < 2; const k = front ? s.kF : s.kR, c = front ? s.cF : s.cR, arb = front ? s.arbF : s.arbR;
      const cdot = (w.comp - w.prevComp)/DT; const bump = w.comp > 0.27 ? (w.comp-0.27)*250000 : 0;
      w.load = w.contact ? Math.max(0, k*w.comp + c*cdot + arb*(w.comp-o.comp) + bump) : 0;
      const rollCam = -Math.asin(clamp(X[1],-1,1)); const side = i%2 === 0 ? 1 : -1; // inclinação da roda em relação ao solo
      const st = front ? s.camberFDeg*RAD : -1*RAD; const caster = front ? s.casterDeg*RAD*Math.sin(w.steer)*-side : 0;
      w.camber = st + caster + side*rollCam*0.6; // <0 = topo para dentro
      // lado externo da curva quer camber levemente negativo; aderência cai com |camber em relação à força|
      const want = -2*RAD*Math.sign(w.fy*side || -1)*-1; const e = w.camber - want; w.muEff = (front ? s.muF : s.muR)*(1 - 2.2*e*e)*(1 - 0.06*(w.load/3100 - 1));
    }
    // Transmissão e rodas em substeps
    const h = DT/SUB, ratio = GEARS[this.gear-1]*s.finalDrive, acc = ws.map(() => [0,0]);
    for (let n = 0; n < SUB; n++) {
      const drv = [0,0,0,0]; const wd = (ws[2].omega+ws[3].omega)/2;
      const Te = this.engineTorque(this.we, this.shiftT > 0 ? 0 : inp.throttle); const cap = 650*(1-inp.clutch)*(this.shiftT > 0 ? 0 : 1)*clamp((this.we-105)/90, 0, 1); // embreagem automática abre perto da marcha lenta
      const Iw2 = 2*IW/(ratio*ratio); // inércia das rodas vista no motor
      const Tc = clamp(((this.we - wd*ratio)/h + Te/IE)/(1/IE + 1/Iw2)*0.9, -cap, cap);
      this.we = Math.max(80, this.we + (Te - Tc)/IE*h); const Td = Tc*ratio; drv[2] = Td/2; drv[3] = Td/2;
      const dw = ws[2].omega - ws[3].omega; const eq = (dw/h*IW - (ws[2].fx-ws[3].fx)*RW)/2*0.9;
      const dc = s.diff === 'open' ? 25 : s.diff === 'welded' ? 1e9 : 80 + 0.45*Math.abs(Td); const Tl = clamp(eq, -dc, dc); drv[2] -= Tl; drv[3] += Tl;
      for (let i = 0; i < 4; i++) {
        const w = ws[i], front = i < 2, vxw = dot(vel[i], dirs[i][0]), vyw = dot(vel[i], dirs[i][1]);
        const vr = Math.max(Math.abs(vxw), Math.abs(w.omega*RW)), vsx = w.omega*RW - vxw, vsy = -vyw;
        const a = Math.exp(-vr*h/L_RELAX), g = vr > 0.05 ? (1-a)*L_RELAX/vr : h; // solução exata de du/dt = vs - |v|u/L
        w.ux = w.ux*a + vsx*g; w.uy = w.uy*a + vsy*g;
        const kx = w.ux/L_RELAX/0.11, ky = w.uy/L_RELAX/0.15; let sl = Math.hypot(kx, ky);
        if (sl > 12) { w.ux *= 12/sl; w.uy *= 12/sl; sl = 12; }
        const F = w.muEff*w.load*mf(sl), sx = w.ux, sy = w.uy, mix = clamp((sl-1)/2, 0, 1); // direção: elipse no pico, isotrópica no deslize total
        const nx = sl > 1e-6 ? kx/sl : 0, ny = sl > 1e-6 ? ky/sl : 0, sm = Math.hypot(sx,sy) || 1; let ex = nx*(1-mix)+sx/sm*mix, ey = ny*(1-mix)+sy/sm*mix; const em = Math.hypot(ex,ey) || 1; if (sl <= 1e-6) { ex = 0; ey = 0; }
        const low = clamp(1 - vr/2, 0, 1), lim = w.muEff*w.load; w.fx = F*ex/em + low*clamp(vsx*3000,-lim,lim)*0.5; w.fy = F*ey/em + low*clamp(vsy*3000,-lim,lim)*0.5;
        const fm = Math.hypot(w.fx,w.fy); if (fm > lim && fm > 0) { w.fx *= lim/fm; w.fy *= lim/fm; }
        w.use = lim > 1 ? Math.min(1, fm/lim) : 0; w.slip = sl;
        let om = w.omega + (drv[i] - w.fx*RW - w.omega*0.6)/IW*h;
        const Tb = inp.brake*(front ? s.brakeBias : 1-s.brakeBias)*2600 + (front ? 0 : inp.handbrake*2200); const db = Tb/IW*h; om = Math.abs(om) <= db ? 0 : om - Math.sign(om)*db;
        w.omega = om; w.angle += om*h; acc[i][0] += w.fx/SUB; acc[i][1] += w.fy/SUB;
      }
    }
    for (let i = 0; i < 4; i++) { const [D, La] = dirs[i], c = cps[i], w = ws[i]; if (!w.contact) continue;
      body.addForceAtPoint({ x: D[0]*acc[i][0]+La[0]*acc[i][1], y: w.load, z: D[2]*acc[i][0]+La[2]*acc[i][1] }, { x: c[0], y: c[1], z: c[2] }, true); }
    const sp = Math.hypot(V[0],V[1],V[2]), kd = 0.42*sp; body.addForce({ x: -V[0]*kd, y: 0, z: -V[2]*kd }, true);
    this.world.step(); this.time += DT; this.rpm = this.we*30/Math.PI; this.shiftT = Math.max(0, this.shiftT-DT);
    if (this.autoGear && this.shiftT <= 0) { if (this.rpm > 6700 && this.gear < 5) { this.gear++; this.shiftT = .18; } else if (this.rpm < 2600 && this.gear > 1) { this.gear--; this.shiftT = .18; } }
  }
}
export interface Keys { left: boolean; right: boolean; up: boolean; down: boolean; space: boolean; clutch?: boolean }
/** Teclas liga/desliga -> entradas contínuas. assist 0..1: quanto as rodas dianteiras seguem a direção do movimento (autoalinhamento). */
export class KeyboardFilter {
  steer = 0; thr = 0; brk = 0; kRate = 0.2; rateAsk = 18; private aRate = 0; private aPrev = 0; spinK = 1.7; steerRate = 7; driftOn = 8; private cap = 1; assist: number; constructor(assist = 0.8) { this.assist = assist; }
  update(k: Keys, car: Car, dt: number): Input {
    const st = car.state(), lock = car.s.steerLockDeg*RAD, dir = (k.left ? 1 : 0) - (k.right ? 1 : 0);
    // 1) autoalinhamento (físico, vem do cáster): rodas soltas apontam para onde a frente se move
    const self = st.vx > 3 ? Math.atan2(st.vy + 1.22*st.yawRate, st.vx) : 0;
    // 2) assistência: tecla pede taxa de variação do ângulo; tecla solta segura o ângulo
    const a = -st.beta; if (st.speed > 3) this.aRate += ((a - this.aPrev)/dt - this.aRate)*Math.min(1, dt/0.06); else this.aRate = 0; this.aPrev = a;
    const drift = clamp(Math.abs(a)/(this.driftOn*RAD), 0, 1), hold = Math.sign(a)*4.5*RAD*drift;
    const askRate = dir*this.rateAsk*RAD, helped = clamp(hold + this.kRate*(askRate - this.aRate), -10*RAD, 10*RAD);
    const free = lock*clamp(1.15 - st.speed/38, 0.32, 1), raw = dir*Math.min(free, 14*RAD);
    const grip = dir*Math.min(free, clamp(2.6*WB*9/(st.speed*st.speed+1), 6*RAD, free)); // sem drift: esterço normal por velocidade
    const assisted = helped*drift + grip*(1-drift);
    const target = clamp((self*(st.speed > 4 ? 1 : 0)*(drift*this.assist + (1-this.assist)) + assisted*this.assist + raw*(1-this.assist))/lock, -1, 1), rate = this.steerRate*dt;
    this.steer += clamp(target-this.steer, -rate, rate);
    // controle de giro: em drift, limita quanto a roda traseira gira além da velocidade do carro
    const rear = (car.wheels[2].omega+car.wheels[3].omega)*0.16, over = rear - st.vx - Math.max(1.5, (0.1 + this.spinK*a*a)*st.vx);
    this.cap = clamp(this.cap - over*2.2*dt, 0.12, 1); const lim = 1 - this.assist*(1 - clamp(this.cap - over*0.12, 0, 1));
    this.thr += clamp((k.up ? lim : 0)-this.thr, -8*dt, 5*dt); this.brk += clamp((k.down ? 1 : 0)-this.brk, -8*dt, 5*dt);
    return { throttle: this.thr, brake: this.brk, steer: this.steer, handbrake: k.space ? 1 : 0, clutch: k.clutch || k.space ? 1 : 0 };
  }
}
