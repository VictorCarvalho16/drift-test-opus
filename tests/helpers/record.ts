import {
  ASSIST_PRESETS,
  createSnapshot,
  neutralControls,
  type AssistConfig,
  type CarSnapshot,
  type DemoDriver,
  type Pose,
  type RawControls,
  type SetupParams,
  type TelemetryFrame,
  type TrackDef,
  type Weather,
} from '../../src/contracts';
import { Recorder } from '../../src/modes';
import { DriverAssist, DT, Simulation } from '../../src/sim';
import { flat, RAPIER, setupWith } from './drive';

export interface DriveOptions {
  setup?: Partial<SetupParams>;
  assist?: AssistConfig;
  track?: TrackDef;
  spawn?: Pose;
  speed?: number;
  gear?: number;
  weather?: Weather;
}

/** Carro na simulação real, com ajudas e telemetria a 60 Hz: o mesmo laço do jogo, sem a tela. */
export class Rig {
  readonly raw: RawControls = neutralControls();
  readonly car: CarSnapshot = createSnapshot();
  readonly recorder = new Recorder(180);
  readonly frame: TelemetryFrame;
  readonly setup: SetupParams;
  readonly assist: AssistConfig;
  private readonly sim: Simulation;
  private readonly help = new DriverAssist();

  constructor(o: DriveOptions = {}) {
    this.setup = setupWith(o.setup);
    this.assist = o.assist ?? ASSIST_PRESETS.iniciante;
    const track = o.track ?? flat;
    this.sim = new Simulation(
      RAPIER,
      track,
      this.setup,
      o.spawn ?? track.spawn,
      o.speed ?? 0,
      o.gear ?? 1,
      o.weather,
    );
    this.help.reset(o.gear ?? 1);
    this.sim.read(this.car);
    this.frame = { car: this.car, raw: this.raw, assist: this.help.report };
  }

  /** Anda um quadro de telemetria (4 passos). `keys` decide antes de cada passo; falso encerra. */
  tick(driver: DemoDriver): boolean {
    let more = true;
    for (let i = 0; i < 4; i++) {
      more = driver.control(this.car, this.raw);
      this.sim.step(this.help.update(this.raw, this.car, this.setup, this.assist, DT));
      this.raw.shift = 0;
      this.sim.read(this.car);
    }
    this.recorder.push(this.frame);
    return more;
  }
  dispose(): void {
    this.sim.dispose();
  }
}

export type Keys = Partial<RawControls>;
/** Teclas em função do tempo e do carro. */
export function script(seconds: number, keys: (t: number, car: CarSnapshot) => Keys): DemoDriver {
  return {
    control(car, out) {
      Object.assign(out, neutralControls(), keys(car.time, car));
      return car.time < seconds;
    },
  };
}
export function drive(driver: DemoDriver, o: DriveOptions = {}, each?: (rig: Rig) => unknown): Rig {
  const rig = new Rig(o);
  while (rig.tick(driver)) if (each?.(rig) === false) break;
  rig.dispose();
  return rig;
}
