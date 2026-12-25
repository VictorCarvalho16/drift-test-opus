import type { TelemetryFrame, TelemetryLog } from '../../src/contracts';
import { createFrame, Recorder } from '../../src/modes';

/** Gravação feita à mão: `paint` muda só o que interessa. Parte de um carro a 12 m/s com a traseira solta. */
export function synthetic(seconds: number, paint: (t: number, f: TelemetryFrame) => void): TelemetryLog {
  const rec = new Recorder(seconds);
  for (let i = 0; i < seconds * 60; i++) {
    const f = createFrame();
    const t = i / 60;
    f.car.time = t;
    f.car.speed = f.car.forwardSpeed = 12;
    f.car.velocity.z = 12;
    f.car.rpm = 5000;
    f.car.wheels.forEach((w, k) => {
      w.contact = true;
      w.omega = 35;
      w.peakUse = k < 2 ? 0.7 : 1.5;
    });
    paint(t, f);
    rec.push(f);
  }
  return rec;
}
