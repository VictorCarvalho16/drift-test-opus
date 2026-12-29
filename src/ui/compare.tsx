import { useEffect, useMemo, useRef } from 'preact/hooks';
import type { CompareRow } from '../contracts';
import { Plot } from './plot';
import { changesBetween, describeSetup, nf } from './setup-info';
import { Cursor, type AbState, type MenuActions, type MenuState } from './state';

const digitsOf = (r: CompareRow): number => (r.unit === 's' || r.id === 'angleSpreadDeg' ? 1 : 0);
const unitOf = (r: CompareRow): string =>
  r.unit === '' ? '' : r.unit === '°' || r.unit === '%' ? r.unit : ` ${r.unit}`;
const round = (x: number, d: number): number => Math.round(x * 10 ** d) / 10 ** d;
const VERDICT = { a: '▼ pior', b: '▲ melhor', igual: '= igual' } as const;

function Side({
  name,
  side,
  need,
  now,
}: {
  name: 'A' | 'B';
  side: AbState['a'];
  need: number;
  now: boolean;
}) {
  return (
    <div class={`side-box side-${name.toLowerCase()} ${now ? 'now' : ''}`}>
      <b>
        <i class={`swatch s${name === 'A' ? 0 : 1}`} aria-hidden="true" /> Lado {name}
        {now && ' · atual'}
      </b>
      <span class="count-runs">
        {side.count} de {need} passadas {side.count >= need && '✓'}
      </span>
      <small>
        {side.setup
          ? describeSetup(side.setup)
          : name === 'A'
            ? 'Ainda sem passada'
            : 'Depois de mudar um ajuste'}
      </small>
    </div>
  );
}

export function CompareTab({ s, a }: { s: MenuState; a: MenuActions }) {
  const { ab } = s;
  const cursor = useMemo(() => new Cursor(), []);
  const warning = ab.warning && <p role="alert">⚠ {ab.warning}</p>;
  if (ab.step === 'inicio')
    return (
      <>
        {warning}
        <h2>O que mudou de verdade?</h2>
        <p>Compare dois ajustes no mesmo trecho da pista. O jogo mede, e você vê se a diferença é real.</p>
        <ol class="steps">
          <li>Faça {ab.need} passadas com o ajuste de agora. Ele é o lado A.</li>
          <li>Mude um ajuste só no Laboratório.</li>
          <li>Faça {ab.need} passadas com o ajuste novo. Ele é o lado B.</li>
        </ol>
        <p class="note">
          <b>Uma passada:</b> {ab.how}
        </p>
        {s.place.mode === 'escola' && (
          <p class="note">Ao começar, você sai da lição e vai para o Treino Livre com o seu carro.</p>
        )}
        <p class="note">Use as mesmas ajudas nos dois lados. Se elas mudarem, a passada não conta.</p>
        <div class="actions">
          <button class="primary" onClick={a.abStart}>
            Começar pelo lado A
          </button>
        </div>
      </>
    );
  const { result } = ab;
  const todo = {
    a: `Faça mais ${ab.need - ab.a.count} com o ajuste A.`,
    mudar: 'O lado A está pronto. Agora mude um ajuste só.',
    b: `Faça mais ${ab.need - ab.b.count} com o ajuste B.`,
    pronto: '',
    inicio: '',
  }[ab.step];
  const changed = ab.a.setup && ab.b.setup ? changesBetween(ab.a.setup, ab.b.setup) : [];
  return (
    <>
      {warning}
      <p class="note">
        Trecho: <b>{ab.where}</b>
      </p>
      <div class="sides">
        <Side name="A" side={ab.a} need={ab.need} now={ab.step === 'a'} />
        <Side name="B" side={ab.b} need={ab.need} now={ab.step === 'b'} />
      </div>
      {changed.length > 0 && (
        <p class="note">
          Mudou de A para B:{' '}
          {changed.map((c) => `${c.title} (${c.show(ab.a.setup!)} → ${c.show(ab.b.setup!)})`).join('; ')}.
        </p>
      )}
      {ab.blocked && (
        <p class="note bad" role="status">
          <b>✕</b> {ab.blocked}
        </p>
      )}
      {result && (
        <section class={`conclusion ${result.ready ? 'ready' : ''}`} role="status">
          <h3>{result.summary}</h3>
          {!result.ready && result.missing && <p>{result.missing}</p>}
        </section>
      )}
      <div class="actions">
        {todo && (
          <button class="primary" onClick={ab.step === 'mudar' ? () => a.tab('ajustes') : a.resume}>
            {todo}
          </button>
        )}
        {ab.a.count > 0 && ab.b.count > 0 && (
          <button disabled={ab.blocked !== ''} onClick={a.abGhost}>
            Ver B com o fantasma de A
          </button>
        )}
        <button onClick={a.abReset}>Recomeçar do zero</button>
      </div>
      {!result?.ready && (
        <p class="note">
          <b>Uma passada:</b> {ab.how}
        </p>
      )}
      {result && result.rows.length > 0 && (
        <>
          <div class="table-wrap" tabIndex={0} role="region" aria-label="Resultados A/B">
            <table>
              <caption>Média das passadas de cada lado</caption>
              <thead>
                <tr>
                  <th scope="col">Medida</th>
                  <th scope="col">A</th>
                  <th scope="col">B</th>
                  <th scope="col">Diferença</th>
                  <th scope="col">B ficou</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => {
                  const d = digitsOf(r);
                  // Subtrai o que está na tela, para a conta fechar para quem lê
                  const text = nf(round(r.b, d) - round(r.a, d) || 0, d);
                  return (
                    <tr key={r.id} class={result.ready ? `is-${r.better}` : ''}>
                      <th scope="row">{r.label}</th>
                      <td>{nf(r.a, d) + unitOf(r)}</td>
                      <td>{nf(r.b, d) + unitOf(r)}</td>
                      <td>{(/^[0,]+$|^−/.test(text) ? '' : '+') + text + unitOf(r)}</td>
                      <td>{result.ready ? VERDICT[r.better] : 'falta medir'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p class="simplified">“Igual” quer dizer: a diferença cabe na variação entre as suas passadas.</p>
          {result.curves.length > 0 && <TrackPosition cursor={cursor} />}
          <div class="plots compare">
            {result.curves.map((c) => (
              <Plot
                key={c.label}
                label={c.label}
                unit={c.unit}
                lines={[
                  { name: 'A', data: c.a },
                  { name: 'B', data: c.b },
                ]}
                range={rangeOf(c.a, c.b)}
                {...(c.label === 'Ângulo' ? { band: [20, 45] as const } : {})}
                cursor={cursor}
                span={1}
                onPoint={(t) => cursor.set(t)}
                axis="do trecho"
              />
            ))}
          </div>
          <p class="simplified">
            Os gráficos vão do começo ao fim do trecho: o mesmo ponto é o mesmo lugar da pista. A é a linha
            contínua, B é a tracejada. Toque para ler os valores.
          </p>
        </>
      )}
    </>
  );
}
/** Um só controle de teclado para os cursores de todos os gráficos A/B. */
function TrackPosition({ cursor }: { cursor: Cursor }) {
  const input = useRef<HTMLInputElement>(null);
  const output = useRef<HTMLOutputElement>(null);
  useEffect(
    () =>
      cursor.listen((t) => {
        const percent = Math.round(t * 100);
        if (input.current) input.current.value = String(percent);
        if (output.current) output.current.value = percent + '%';
      }),
    [cursor],
  );
  return (
    <div class="track-position">
      <label for="track-position">Posição no trecho</label>
      <output ref={output} for="track-position">
        {Math.round(cursor.time * 100)}%
      </output>
      <input
        id="track-position"
        ref={input}
        type="range"
        min={0}
        max={100}
        onInput={(e) => cursor.set(e.currentTarget.valueAsNumber / 100)}
      />
    </div>
  );
}
function rangeOf(a: Float32Array, b: Float32Array): [number, number] {
  let lo = 0;
  let hi = 10;
  for (const d of [a, b])
    for (const x of d) {
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
  return [Math.floor(lo / 10) * 10, Math.ceil(hi / 10) * 10];
}
