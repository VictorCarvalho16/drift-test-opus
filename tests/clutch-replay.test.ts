import { expect, test } from 'vitest';
import { buildSeries } from '../src/app/replay';
import { createFrame, Recorder } from '../src/modes/recorder';

test('replay preserva um único quadro de embreagem parcial e distingue o freio de mão', () => {
  const rec = new Recorder();
  const f = createFrame();
  for (let i = 0; i < 900; i++) {
    f.raw.clutch = i === 1 ? 0.375 : i === 4 ? 1 : 0;
    f.car.input.handbrake = f.raw.handbrake = i === 3 || i === 4 ? 1 : 0;
    f.car.input.clutch = Math.max(f.raw.clutch, f.raw.handbrake);
    rec.push(f);
  }
  const plots = buildSeries(rec.copy());
  const first = (id: string, line = 0) =>
    Array.from(plots.find((s) => s.id === id)!.lines[line].data.slice(0, 6));
  expect(first('embreagem')).toEqual([0, 37.5, 0, 100, 100, 0]);
  expect(first('embreagem', 1)).toEqual([0, 0, 0, 100, 0, 0]);
  expect(first('mao')).toEqual([0, 0, 0, 100, 100, 0]);
});
