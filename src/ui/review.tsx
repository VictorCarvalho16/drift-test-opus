import { useEffect, useRef } from 'preact/hooks';
import { CoachCard } from './coach-card';
import { Plot } from './plot';
import { nf } from './setup-info';
import type { Cursor, MenuActions, MenuState } from './state';

/** Replay no mundo 3D: linha do tempo, explicação e gráficos no mesmo cursor. */
export function ReplayTab({ s, a, cursor }: { s: MenuState; a: MenuActions; cursor: Cursor }) {
  const r = s.replay;
  const slider = useRef<HTMLInputElement>(null);
  const clock = useRef<HTMLElement>(null);
  const span = r?.seconds ?? 0;
  useEffect(
    () =>
      cursor.listen((t) => {
        if (slider.current) slider.current.value = String(t);
        if (clock.current) clock.current.textContent = nf(t, 1);
      }),
    [cursor, span],
  );
  if (!r)
    return (
      <>
        <h3>Ainda não há replay</h3>
        <p>
          O jogo grava os últimos 30 s. Dirija por alguns segundos, pause e volte aqui para rever a manobra e
          ler a explicação.
        </p>
        <div class="actions">
          <button onClick={a.openPhoto}>Fotografar o carro parado</button>
        </div>
      </>
    );
  return (
    <>
      <div class="transport">
        <div class="transport-row">
          <button class="primary" onClick={() => a.play(!r.playing)}>
            {r.playing ? '❚❚ Pausar' : '▶ Tocar'}
          </button>
          <span class="clock">
            <b ref={clock}>0,0</b> de {nf(r.seconds, 1)} s
          </span>
          <button onClick={a.replayCamera}>Câmera: {r.camera}</button>
          <button onClick={a.openPhoto} title="Modo foto neste instante">
            Foto
          </button>
        </div>
        <div class="timeline">
          <input
            ref={slider}
            type="range"
            aria-label="Linha do tempo"
            min={0}
            max={r.seconds}
            step={1 / 60}
            onInput={(e) => a.seek(Number(e.currentTarget.value))}
          />
          {r.mark !== null && (
            <i
              style={{ left: `${(r.mark / r.seconds) * 100}%` }}
              title="Instante do treinador"
              aria-hidden="true"
            >
              ▲
            </i>
          )}
        </div>
      </div>
      <p class="note">{r.title}</p>
      {r.align && (
        <div class="segments" role="group" aria-label="Como alinhar o fantasma">
          <button aria-pressed={r.align === 'instante'} onClick={() => a.align('instante')}>
            Mesmo instante
          </button>
          <button aria-pressed={r.align === 'lugar'} onClick={() => a.align('lugar')}>
            Mesmo lugar da pista
          </button>
        </div>
      )}
      {r.source === 'ultima' && s.coach && <CoachCard m={s.coach} a={a} open />}
      {r.swaps.length > 0 && (
        <>
          <h3>Trocas de lado controladas: {r.swaps.length}</h3>
          <div class="actions">
            {r.swaps.map((t) => (
              <button key={t} onClick={() => a.seek(t)}>
                {nf(t, 1)} s
              </button>
            ))}
          </div>
        </>
      )}
      {r.corners.length > 0 && (
        <>
          <h3>Nota por curva</h3>
          <ul class="simple-list corner-grades">
            {r.corners.map((c) => (
              <li key={c.time}>
                <button onClick={() => a.seek(c.time)}>
                  {c.name}: {c.grade} de 100
                </button>{' '}
                linha {nf(c.line * 100)}%, ângulo {nf(c.angle * 100)}%, fluidez {nf(c.flow * 100)}%,
                velocidade {nf(c.speed * 100)}%
              </li>
            ))}
          </ul>
        </>
      )}
      <div class="plots">
        {r.series.map((x) => (
          <Plot
            key={x.id}
            label={x.label}
            unit={x.unit}
            lines={x.lines}
            range={x.range}
            {...(x.band ? { band: x.band } : {})}
            cursor={cursor}
            span={r.seconds}
            onPoint={a.seek}
            axis="do tempo"
          />
        ))}
      </div>
      <p class="simplified">
        Arraste nos gráficos para mover o replay. A área clara do ângulo é a faixa de 20° a 45°. Os cones
        aparecem onde ficaram no fim, porque o replay grava só o carro.
      </p>
      {r.source === 'comparacao' && (
        <div class="actions">
          <button onClick={a.replayLast}>Voltar aos últimos 30 s</button>
        </div>
      )}
    </>
  );
}
