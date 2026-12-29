import { msToKmh, radToDeg, type CarSnapshot, type LessonDef, type TelemetryFrame } from '../../contracts';
import { FRAME, type DriftMeter } from '../drift';
import { ENTRY, EntryWatch, type Technique } from './entry';
import { nf } from '../text';
import { Tries, type Lesson, type LessonCheck } from './lesson';
import { Pilot, type Path } from './pilot';

type Asked = Exclude<Technique, 'freio-de-mao'>;
/** Quanto da curva o drift precisa segurar depois da entrada (graus). */
const HOLD = 60;
const GAP = 0.4;

const NAMES: Record<Technique, string> = {
  'power-over': 'power over (só acelerador)',
  feint: 'feint (balançar o carro)',
  tranco: 'tranco na transmissão',
  'freio-de-mao': 'freio de mão',
};
const ASK: Record<Asked, string> = {
  'power-over': 'Agora, power over: vire e acelere tudo. Sem freio de mão nem embreagem.',
  feint: 'Agora, feint: vire para fora, depois para dentro, e acelere quando o peso passar.',
  tranco: 'Clutch kick · Chegue em 2ª a uns 65 km/h. Vire mantendo o acelerador pressionado.',
};

const def: LessonDef = {
  number: 6,
  title: 'Três jeitos de começar',
  goal: 'Comece o drift com power over, feint e clutch kick (tranco na transmissão).',
  steps: [
    {
      keys: 'Power over: a 50-60 km/h, segure {left} ou {right} e aperte {throttle} até a traseira sair.',
      touch: 'Power over: a 50-60 km/h, segure ◀ ou ▶ e Acelerar até a traseira sair.',
    },
    {
      keys: 'Feint: vire meio segundo para fora da curva, troque para dentro e aperte {throttle}.',
      touch: 'Feint: vire meio segundo para fora da curva, troque para dentro e segure Acelerar.',
    },
    {
      keys: 'Clutch kick · Em 2ª a uns 65 km/h, vire e segure {throttle}. Pressione a embreagem ({clutch}) e solte em até 0,5 s.',
      touch:
        'Clutch kick · Em 2ª a uns 65 km/h, vire e segure Acelerar. Pressione Embreagem com outro dedo e solte em até 0,5 s.',
    },
  ],
  criterion:
    'Três entradas certas de cada jeito nas últimas 5 tentativas, segurando o drift por mais 60° de curva. Power over: 20° em até 2 s de acelerador. Feint: 20° em até 1,5 s depois de virar para fora. Tranco: torque nas rodas 1,3 vez maior e 20° em até 1 s.',
  simplified:
    'Ao acelerar com a embreagem pressionada, o giro sobe. Soltar rápido pode fazer as rodas traseiras patinarem. O freio de mão também vale como alternativa, mas freia as rodas traseiras. O jogo não simula o desgaste da embreagem e do câmbio.',
  trackId: 'patio-da-salina',
  weather: 'seco',
  spawn: { x: -40, z: -75, heading: 0 },
};

/** Duas de cada; no fim, uma de cada em ordem que muda. */
function order(seed: number): Asked[] {
  const last: Asked[] = ['power-over', 'feint', 'tranco'];
  const k = seed % 3;
  return [
    'power-over',
    'power-over',
    'feint',
    'feint',
    'tranco',
    'tranco',
    ...last.slice(k),
    ...last.slice(0, k),
  ];
}

export class StartsCheck implements LessonCheck {
  progress = 0;
  feedback: string;
  done = false;
  private watch = new EntryWatch();
  private readonly tries: Record<Asked, Tries> = {
    'power-over': new Tries(),
    feint: new Tries(),
    tranco: new Tries(),
  };
  private readonly list: Asked[];
  private stage = 0;
  private holding = false;
  private turned = 0;
  private gap = 0;
  private trying = 0;

  constructor(list: Asked[] = order(1)) {
    this.list = list;
    this.feedback = ASK[this.asked];
  }
  get asked(): Asked {
    return this.list[Math.min(this.stage, this.list.length - 1)];
  }

  step(frame: TelemetryFrame, drift: DriftMeter): void {
    if (this.done) return;
    const { watch } = this;
    const { car, raw } = frame;
    watch.step(frame, drift);
    if (watch.started) {
      this.holding = false;
      this.judgeStart();
      return;
    }
    if (!this.holding) {
      if (this.asked === 'tranco') {
        const hint = this.kickHint();
        if (hint) this.feedback = hint;
        else if (car.gear === 2 && msToKmh(car.speed) >= 60 && drift.abs < 12)
          this.feedback =
            Math.abs(raw.steer) > 0.3 && raw.throttle >= ENTRY.throttle
              ? 'Clutch kick · Pressione a embreagem e solte rápido!'
              : 'Clutch kick · Vire e mantenha o acelerador pressionado.';
        return;
      }
      const pushing = Math.abs(raw.steer) > 0.5 && raw.throttle > 0.7 && drift.abs < 12 && car.speed > 4;
      this.trying = pushing ? this.trying + FRAME : 0;
      if (this.trying > 3.5) {
        this.trying = -6;
        this.feedback = `A traseira não soltou a ${nf(msToKmh(car.speed))} km/h. Chegue reto, a 50-60 km/h, e tente de novo.`;
      }
      return;
    }
    if (drift.spun)
      return this.result(false, 'A entrada foi certa, mas o carro rodou. Solte um pouco o acelerador.');
    this.gap = drift.drifting ? 0 : this.gap + FRAME;
    this.turned += drift.turned * watch.side;
    if (this.gap > GAP)
      this.result(
        false,
        `A entrada foi certa, mas o drift acabou ${nf(radToDeg(this.turned))}° depois. Continue acelerando.`,
      );
    else if (radToDeg(this.turned) >= HOLD && drift.drifting) this.result(true, this.praise());
  }

  restart(): void {
    this.watch = new EntryWatch();
    this.holding = false;
    this.trying = 0;
    this.feedback = ASK[this.asked];
  }

  private kickHint(): string {
    const { kickPhase, byHand } = this.watch;
    switch (kickPhase) {
      case 'gas':
        return 'Mantenha o acelerador pressionado durante todo o toque.';
      case 'long':
        return byHand
          ? 'Solte o freio de mão mais cedo. O toque dura até 0,5 s.'
          : 'Solte a embreagem mais cedo. O toque dura até 0,5 s.';
      case 'release':
        return byHand
          ? 'Solte o freio de mão agora e continue acelerando.'
          : 'Solte a embreagem agora e continue acelerando.';
      case 'wait':
        return this.watch.started
          ? 'O tranco não atingiu 1,3× o torque. Deixe o giro subir antes de soltar.'
          : 'Continue acelerando e vire até atingir 20°.';
      case 'miss':
        return 'A traseira não saiu a tempo. Vire mais ao soltar e continue acelerando.';
      case 'ready':
        return '';
    }
  }

  private judgeStart(): void {
    const { technique, took } = this.watch;
    const { asked } = this;
    if (asked === 'tranco' && technique !== 'tranco') {
      const hint = this.kickHint();
      if (hint) {
        if (technique === null) this.feedback = hint;
        else this.result(false, hint);
        return;
      }
    }
    if (technique === null) return;
    if (technique !== asked) {
      const why =
        asked === 'feint'
          ? this.watch.outward < 3
            ? `a virada para fora veio ${nf(this.watch.outward, 1)} s antes, cedo demais`
            : 'faltou virar para o lado de fora antes'
          : asked === 'tranco'
            ? 'faltou o toque curto com o acelerador apertado'
            : 'use só a direção e o acelerador';
      this.result(false, `Isso foi ${NAMES[technique]}: ${why}.`);
      return;
    }
    if (took > (asked === 'tranco' ? ENTRY.kick : ENTRY.power)) {
      this.result(false, `A traseira demorou ${nf(took, 1)} s para sair. Chegue um pouco mais rápido.`);
      return;
    }
    this.holding = true;
    this.turned = 0;
    // A confirmação do drift vem 0,3 s depois do ângulo
    this.gap = -0.3;
    this.feedback = 'Entrou. Agora segure o drift até o fim da curva.';
  }

  private praise(): string {
    const { technique, took, gain, byHand } = this.watch;
    if (technique === 'tranco')
      return `${byHand ? 'Tranco com o freio de mão' : 'Clutch kick com a embreagem'} · torque ${nf(gain, 1)} vezes maior nas rodas.`;
    return `${technique === 'feint' ? 'Feint' : 'Power over'} certo: 20° em ${nf(took, 1)} s.`;
  }

  private result(ok: boolean, said: string): void {
    this.holding = false;
    this.tries[this.asked].add(ok);
    while (this.stage < this.list.length) {
      const now = this.list[this.stage];
      let need = 0;
      for (let i = 0; i <= this.stage; i++) if (this.list[i] === now) need++;
      if (this.tries[now].hits < need) break;
      this.stage++;
    }
    this.done = this.stage === this.list.length;
    this.progress = this.stage / this.list.length;
    this.feedback = this.done
      ? `${said} Você já sabe começar o drift de três jeitos.`
      : `${said} ${ASK[this.asked]}`;
  }
}

/** Trajetórias medidas na simulação, uma para cada jeito de entrar. */
const PATHS: Record<Asked, Path> = {
  'power-over': [
    [0, 0],
    [11, 1],
    [20, 6],
    [29, 14],
    [34, 24],
    [36, 35],
    [34, 47],
  ],
  feint: [
    [0, 0],
    [16, -2],
    [27, -1],
    [37, 4],
    [46, 12],
    [52, 25],
    [54, 39],
  ],
  tranco: [
    [0, 0],
    [12, 1],
    [24, 6],
    [34, 15],
    [42, 26],
    [46, 38],
    [49, 46],
  ],
};

export class StartsDemo extends Pilot {
  private side = 0;
  constructor(private readonly check: StartsCheck) {
    super();
  }
  protected decide(car: CarSnapshot): boolean {
    if (this.check.done || this.clock > 150) return false;
    const k = this.keys;
    const t = this.inPhase;
    if (this.phase === 0) {
      // Tranco em 2ª: mais devagar, a 1ª já está no corte de giro e o toque não faz o giro subir
      const { asked } = this.check;
      this.side = this.prepare(car, asked === 'tranco' ? 18 : 15.5, PATHS[asked]);
      if (this.side !== 0) this.go(1);
    } else if (this.phase === 1) {
      const { asked } = this.check;
      k.steer = this.side;
      k.throttle = 1;
      if (asked === 'power-over') k.throttle = t > 0.15 ? 1 : 0;
      else if (asked === 'feint') {
        k.steer = t < 0.45 ? -this.side : this.side;
        k.throttle = t < 0.45 || t > 0.75 ? 1 : 0;
      } else if (t > 0.45 && t < 0.65) {
        k.clutch = 1;
      }
      if (this.angle * this.side > 22) this.go(2);
      else if (t > 4) this.go(0);
    } else {
      // Direção e acelerador apertados: as ajudas seguram o ângulo
      k.steer = this.side;
      k.throttle = 1;
      if (t > 1.8 || this.angle * this.side < 8) this.go(0);
    }
    return true;
  }
}

export function startsLesson(seed = 1): Lesson {
  // Uma de cada: repetir três vezes levaria quase dois minutos
  const demoCheck = new StartsCheck(['power-over', 'feint', 'tranco']);
  return { def, check: new StartsCheck(order(seed)), demoCheck, demo: new StartsDemo(demoCheck) };
}
