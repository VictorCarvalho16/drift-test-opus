import { render } from 'preact';
import {
  RANGES,
  type AssistConfig,
  type AssistId,
  type AssistPreset,
  type Backend,
  type Quality,
  type SetupParams,
} from '../contracts';
import { describeSetup, describeValue, DIFFS, PARAMS, type ParamInfo } from './setup-info';

export type Tab = 'ajustes' | 'ajudas' | 'opcoes' | 'teclas';
export interface Options {
  quality: Quality;
  backend: Backend;
  volume: number;
  calm: boolean;
  hudScale: number;
}
/** Resumo do que aconteceu desde a última troca de ajuste. */
export interface RunSummary {
  maxAngle: number;
  bandSeconds: number;
  /** Fração média do acelerador cortada pelas ajudas durante o drift; nulo sem drift. */
  throttleCut: number | null;
}
export interface MenuState {
  screen: 'carregando' | 'inicio' | 'menu' | 'nenhuma' | 'erro' | 'medicao';
  tab: Tab;
  message: string;
  draft: SetupParams;
  applied: SetupParams;
  previous: SetupParams | null;
  preset: AssistPreset | null;
  assists: AssistConfig;
  options: Options;
  run: RunSummary;
  credit: string;
  /** Celular ou tablet: mostra botões em vez de teclas. */
  touch: boolean;
  /** O medidor recarrega a página com parâmetros, o que a versão publicada não permite. */
  canBenchmark: boolean;
  /** Vídeo em uso de fato, que pode diferir do pedido. */
  activeBackend: Backend;
}
export interface MenuActions {
  start(): void;
  resume(): void;
  tab(t: Tab): void;
  draft(p: Partial<SetupParams>): void;
  apply(): void;
  swapPrevious(): void;
  restoreBase(): void;
  preset(p: AssistPreset): void;
  assist(id: AssistId, on: boolean): void;
  option(o: Partial<Options>): void;
  reload(): void;
  benchmark(): void;
  copy(): void;
  leaveBenchmark(): void;
}

const PRESETS: { id: AssistPreset; name: string; note: string }[] = [
  { id: 'iniciante', name: 'Iniciante', note: 'Todas as ajudas. Segurar os comandos não roda o carro.' },
  { id: 'intermediario', name: 'Intermediário', note: 'Ajuda no volante. O acelerador é todo seu.' },
  { id: 'simulacao', name: 'Simulação', note: 'Sem ajudas. No teclado ou no toque, é bem difícil.' },
];
const ASSISTS: { id: AssistId; name: string; note: string }[] = [
  {
    id: 'driftSteer',
    name: 'Contraesterço',
    note: 'Virar muda o ângulo do drift; soltar segura o ângulo.',
  },
  { id: 'spinControl', name: 'Controle de giro', note: 'Limita quanto as rodas traseiras patinam.' },
  { id: 'angleLimit', name: 'Limite de ângulo', note: 'Alivia o acelerador perto da rodada.' },
  {
    id: 'smoothing',
    name: 'Suavização da entrada',
    note: 'Transforma o toque ou a tecla em movimento gradual.',
  },
  { id: 'abs', name: 'ABS', note: 'Evita travar as rodas na freada.' },
  { id: 'autoGear', name: 'Câmbio automático', note: 'Troca as marchas e engata a ré.' },
];
const KEYS: [string, string][] = [
  ['W ou ↑', 'Acelerar'],
  ['E', 'Meio acelerador (55%)'],
  ['S ou ↓', 'Frear; parado, dá ré'],
  ['A e D, ou ← e →', 'Virar'],
  ['Espaço ou N', 'Freio de mão'],
  ['R', 'Voltar à largada'],
  ['C', 'Trocar câmera'],
  ['Z e X, B', 'Olhar para os lados, para trás'],
  ['O', 'Ajustes do carro'],
  ['T', 'Detalhes dos pneus'],
  ['P ou Esc', 'Pausar'],
  ['M', 'Ligar e desligar o som'],
  ['J e K, L', 'Marcha − e +, embreagem'],
];
const TOUCH_KEYS: [string, string][] = [
  ['◀ e ▶', 'Virar'],
  ['Acelerar', 'Segure para andar'],
  ['Freio', 'Frear; parado, dá ré'],
  ['Freio de mão', 'Solta a traseira'],
  ['Ajustes', 'Pausa e abre este painel'],
  ['Câmera', 'Atrás, no capô ou do alto'],
  ['Largada', 'Volta ao ponto inicial'],
];
const pct = (v: number): string => `${Math.round(v * 100)}%`;

function KeyTable({ touch }: { touch: boolean }) {
  return (
    <dl class="keys">
      {(touch ? TOUCH_KEYS : KEYS).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Levels({ s, a }: { s: MenuState; a: MenuActions }) {
  return (
    <div class="cards" role="radiogroup" aria-label="Nível de ajuda">
      {PRESETS.map((p) => (
        <button
          key={p.id}
          role="radio"
          aria-checked={s.preset === p.id}
          class="card"
          onClick={() => a.preset(p.id)}
        >
          <b>{p.name}</b>
          <span>{p.note}</span>
        </button>
      ))}
    </div>
  );
}

function Start({ s, a }: { s: MenuState; a: MenuActions }) {
  return (
    <div class="sheet start">
      <h1>Porto Jaçuí</h1>
      <p class="lead">Aprenda drift mexendo no carro e sentindo a diferença.</p>
      <section class="notice" aria-label="Aviso de segurança">
        <h2>Antes de começar</h2>
        <p>
          Este jogo é educativo e simplificado. Ele não substitui um instrutor nem um mecânico, e os ajustes
          daqui não devem ser copiados para um carro real. Pratique drift de verdade só em local fechado e
          autorizado, com equipamento de segurança e orientação profissional. Nunca em via pública.
        </p>
      </section>
      <h2>Quanta ajuda você quer?</h2>
      <Levels s={s} a={a} />
      {s.touch ? (
        <p class="howto">
          Para o primeiro drift: segure <kbd>Acelerar</kbd> até uns 50 km/h, segure <kbd>◀</kbd> e toque meio
          segundo em <kbd>Freio de mão</kbd>. Volte a acelerar: <kbd>◀</kbd> aumenta o ângulo, <kbd>▶</kbd>{' '}
          diminui, e soltar os dois mantém. De preferência, com o celular deitado.
        </p>
      ) : (
        <p class="howto">
          Para o primeiro drift: acelere com <kbd>W</kbd> até uns 50 km/h, segure <kbd>A</kbd> e dê meio
          segundo de <kbd>Espaço</kbd>. Volte ao <kbd>W</kbd>: a tecla <kbd>A</kbd> aumenta o ângulo,{' '}
          <kbd>D</kbd> diminui, e soltar as duas mantém.
        </p>
      )}
      <button class="primary" id="start" onClick={a.start}>
        Entendi, vamos dirigir
      </button>
    </div>
  );
}

function Param({ info, s, a }: { info: ParamInfo; s: MenuState; a: MenuActions }) {
  const { draft, applied } = s;
  const changed = draft[info.id] !== applied[info.id];
  let control;
  let outside = false;
  if (info.id === 'diff')
    control = (
      <div class="cards small" role="radiogroup" aria-label={info.title}>
        {DIFFS.map((d) => (
          <button
            key={d.id}
            role="radio"
            aria-checked={draft.diff === d.id}
            class="card"
            onClick={() => a.draft({ diff: d.id })}
          >
            <b>{d.name}</b>
            <span>{d.note}</span>
          </button>
        ))}
      </div>
    );
  else {
    const id = info.id;
    const [lo, hi] = RANGES[id];
    const value = draft[id];
    const [b0, b1] = info.beginner!;
    outside = value < b0 || value > b1;
    const at = (v: number): number => ((v - lo) / (hi - lo)) * 100;
    control = (
      <div class="slider">
        <input
          type="range"
          id={id}
          aria-label={info.title}
          aria-valuetext={describeValue(id, draft)}
          min={lo}
          max={hi}
          step={info.step}
          value={value}
          onInput={(e) => a.draft({ [id]: Number(e.currentTarget.value) })}
        />
        <div class="zone" aria-hidden="true">
          <i style={{ left: `${at(b0)}%`, width: `${at(b1) - at(b0)}%` }} />
        </div>
        <small>Faixa sombreada: indicada para começar</small>
      </div>
    );
  }
  return (
    <section class="param">
      <header>
        <h3>{info.title}</h3>
        <output data-param={info.id}>{describeValue(info.id, draft)}</output>
        {changed && <span class="was">antes: {describeValue(info.id, applied)}</span>}
      </header>
      <p class="phrase">{info.phrase}</p>
      {control}
      {outside && <p class="warn">Fora da faixa de iniciante. Pode usar, mas o carro fica mais difícil.</p>}
      <dl class="facts">
        <dt>Efeito</dt>
        <dd>{info.effect}</dd>
        <dt>O que você vai sentir</dt>
        <dd>{info.feel}</dd>
        <dt>Custo</dt>
        <dd>{info.cost}</dd>
      </dl>
      {info.simplified && (
        <p class="simplified">
          <b>Simplificado.</b> {info.simplified}
        </p>
      )}
    </section>
  );
}

function SetupTab({ s, a }: { s: MenuState; a: MenuActions }) {
  const changes = PARAMS.filter((p) => s.draft[p.id] !== s.applied[p.id]).length;
  const { run } = s;
  const helping = s.assists.spinControl || s.assists.angleLimit || s.assists.driftSteer;
  return (
    <>
      <p class="note">
        Com o ajuste atual: maior ângulo {Math.round(run.maxAngle)}°,{' '}
        {run.bandSeconds.toFixed(1).replace('.', ',')} s entre 20° e 45°.
      </p>
      {helping && (
        <p class="note warn-box">
          <b>As ajudas podem esconder parte do efeito.</b>{' '}
          {run.throttleCut === null
            ? 'Para sentir um ajuste por inteiro, desligue-as na aba Ajudas.'
            : `No drift, elas cortaram em média ${pct(run.throttleCut)} do seu acelerador com este ajuste.`}
        </p>
      )}
      {changes > 1 && (
        <p class="note">
          Você mudou {changes} itens. Mudando um por vez, fica claro qual deles fez diferença.
        </p>
      )}
      {PARAMS.map((p) => (
        <Param key={p.id} info={p} s={s} a={a} />
      ))}
      <div class="actions">
        <button class="primary" id="apply" disabled={changes === 0} onClick={a.apply}>
          Aplicar e ir à largada
        </button>
        <button disabled={!s.previous} onClick={a.swapPrevious}>
          {s.previous
            ? `Trocar pelo anterior (${describeSetup(s.previous)})`
            : 'Ainda não há ajuste anterior'}
        </button>
        <button onClick={a.restoreBase}>Voltar ao padrão</button>
      </div>
    </>
  );
}

function AssistTab({ s, a }: { s: MenuState; a: MenuActions }) {
  return (
    <>
      <Levels s={s} a={a} />
      <h3>Ajudas, uma a uma</h3>
      <div class="switches">
        {ASSISTS.map((x) => (
          <label key={x.id}>
            <input
              type="checkbox"
              checked={s.assists[x.id]}
              onChange={(e) => a.assist(x.id, e.currentTarget.checked)}
            />
            <span>
              <b>{x.name}</b>
              {x.note}
            </span>
          </label>
        ))}
      </div>
      <p class="simplified">
        <b>Simplificado.</b> Mesmo sem ajudas, as rodas dianteiras voltam sozinhas para a direção do
        movimento, como o cáster faz num carro real quando você solta o volante.
      </p>
    </>
  );
}

function OptionsTab({ s, a }: { s: MenuState; a: MenuActions }) {
  const o = s.options;
  return (
    <>
      <div class="fields">
        <label>
          Qualidade
          <select
            id="quality"
            value={o.quality}
            onChange={(e) => a.option({ quality: e.currentTarget.value as Quality })}
          >
            <option value="alto">Alta (recomendada)</option>
            <option value="medio">Média</option>
            <option value="baixo">Baixa</option>
          </select>
        </label>
        <label>
          Vídeo
          <select value={o.backend} onChange={(e) => a.option({ backend: e.currentTarget.value as Backend })}>
            <option value="webgpu">WebGPU (automático)</option>
            <option value="webgl">WebGL 2</option>
          </select>
        </label>
        <label>
          Volume: {pct(o.volume)}
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={o.volume}
            onInput={(e) => a.option({ volume: Number(e.currentTarget.value) })}
          />
          <small>
            Gravação de um 6 em linha turbo real. O turbo existe só no som: a potência não tem atraso.
          </small>
        </label>
        <label>
          Tamanho do painel: {o.hudScale}%
          <input
            type="range"
            min={80}
            max={200}
            step={10}
            value={o.hudScale}
            onInput={(e) => a.option({ hudScale: Number(e.currentTarget.value) })}
          />
        </label>
        <label class="check">
          <input
            type="checkbox"
            checked={o.calm}
            onChange={(e) => a.option({ calm: e.currentTarget.checked })}
          />
          Menos movimento de câmera
        </label>
      </div>
      <p class="note">
        Em uso agora: {s.activeBackend === 'webgpu' ? 'WebGPU' : 'WebGL 2'}. Qualidade e vídeo mudam ao
        recarregar. <button onClick={a.reload}>Recarregar agora</button>
      </p>
      {s.canBenchmark && (
        <>
          <h3>Desempenho</h3>
          <p>
            Mede o jogo dirigindo sozinho, em quatro configurações, por cerca de 1 minuto. Deixe a janela
            visível até o fim.
          </p>
          <button id="bench" onClick={a.benchmark}>
            Medir desempenho
          </button>
        </>
      )}
      <h3>Créditos</h3>
      <p class="credit">{s.credit} Cenário e texturas feitos por código para este jogo.</p>
    </>
  );
}

const TABS: [Tab, string][] = [
  ['ajustes', 'Ajustes'],
  ['ajudas', 'Ajudas'],
  ['teclas', 'Controles'],
  ['opcoes', 'Opções'],
];

function Menu({ s, a }: { s: MenuState; a: MenuActions }) {
  if (s.screen === 'nenhuma') return null;
  if (s.screen === 'carregando')
    return (
      <div class="sheet center" role="status">
        <h1>Porto Jaçuí</h1>
        <p>{s.message}</p>
      </div>
    );
  if (s.screen === 'erro')
    return (
      <div class="sheet center" role="alert">
        <h1>O jogo parou</h1>
        <p>{s.message}</p>
        <button class="primary" onClick={a.reload}>
          Recarregar
        </button>
      </div>
    );
  if (s.screen === 'medicao')
    return (
      <div class="sheet center">
        <h1>Desempenho</h1>
        <pre id="bench-result">{s.message}</pre>
        <div class="actions">
          <button class="primary" onClick={a.copy}>
            Copiar resultado completo
          </button>
          <button onClick={a.leaveBenchmark}>Voltar ao jogo</button>
        </div>
      </div>
    );
  if (s.screen === 'inicio') return <Start s={s} a={a} />;
  return (
    <div class="sheet menu">
      <nav role="tablist">
        {TABS.map(([id, name]) => (
          <button key={id} role="tab" aria-selected={s.tab === id} onClick={() => a.tab(id)}>
            {name}
          </button>
        ))}
        <button class="primary" id="resume" onClick={a.resume}>
          Dirigir
        </button>
      </nav>
      <div class="body" role="tabpanel">
        {s.tab === 'ajustes' && <SetupTab s={s} a={a} />}
        {s.tab === 'ajudas' && <AssistTab s={s} a={a} />}
        {s.tab === 'teclas' && <KeyTable touch={s.touch} />}
        {s.tab === 'opcoes' && <OptionsTab s={s} a={a} />}
      </div>
    </div>
  );
}

export function renderMenu(root: HTMLElement, state: MenuState, actions: MenuActions): void {
  root.hidden = state.screen === 'nenhuma';
  render(<Menu s={state} a={actions} />, root);
}
