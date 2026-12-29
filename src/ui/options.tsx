import { useEffect, useRef } from 'preact/hooks';
import {
  pixelRatio,
  shadowLevel,
  smokeLevel,
  type AssistId,
  type AssistPreset,
  type Backend,
  type Detail,
  type DetailChoice,
  type Quality,
  type Sharpness,
} from '../contracts';
import { ASSIST_NAMES, nf, SIMPLIFICATIONS } from './setup-info';
import type { HudProfile, InputPanel, MenuActions, MenuState } from './state';

interface Props {
  s: MenuState;
  a: MenuActions;
}
const PRESETS: { id: AssistPreset; name: string; note: string }[] = [
  { id: 'iniciante', name: 'Iniciante', note: 'Todas as ajudas. Segurar os comandos não roda o carro.' },
  { id: 'intermediario', name: 'Intermediário', note: 'Ajuda no volante. O acelerador é todo seu.' },
  { id: 'simulacao', name: 'Simulação', note: 'Sem ajudas. No teclado ou no toque, é bem difícil.' },
];
const ASSISTS: { id: AssistId; note: string }[] = [
  { id: 'driftSteer', note: 'Virar muda o ângulo do drift; soltar segura o ângulo.' },
  { id: 'spinControl', note: 'Limita quanto as rodas traseiras patinam.' },
  { id: 'angleLimit', note: 'Alivia o acelerador perto da rodada.' },
  { id: 'smoothing', note: 'Transforma o toque ou a tecla em movimento gradual.' },
  { id: 'abs', note: 'Evita travar as rodas na freada.' },
  { id: 'autoGear', note: 'Troca as marchas e engata a ré.' },
];
const TOUCH_KEYS: [string, string][] = [
  ['◀ e ▶', 'Virar'],
  ['Acelerar', 'Segure para andar'],
  ['Freio', 'Frear; parado, dá ré'],
  ['Freio de mão', 'Freia as rodas traseiras e aciona a embreagem'],
  ['Embreagem', 'Mantenha o acelerador, toque e solte rápido para dar o tranco'],
  ['Ajustes', 'Pausa e abre este painel'],
  ['Câmera', 'Atrás, no capô ou do alto'],
  ['Largada', 'Volta ao ponto inicial'],
];

export const SafetyNotice = () => (
  <section class="notice" aria-label="Aviso de segurança">
    <h2>Antes de começar</h2>
    <p>
      Este jogo é educativo e simplificado. Ele não substitui um instrutor nem um mecânico, e os ajustes daqui
      não devem ser copiados para um carro real. Pratique drift de verdade só em local fechado e autorizado,
      com equipamento de segurança e orientação profissional. Nunca em via pública.
    </p>
  </section>
);

export function Levels({ s, a }: Props) {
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

export function AssistTab({ s, a }: Props) {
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
              <b>{ASSIST_NAMES[x.id]}</b>
              {x.note}
            </span>
          </label>
        ))}
      </div>
      <p class="note">
        Na demonstração das lições, o jogo usa sempre o nível Iniciante. Cada nível tem o seu recorde no
        Desafio.
      </p>
      <p class="simplified">
        <b>Simplificado.</b> Mesmo sem ajudas, as rodas dianteiras voltam sozinhas para a direção do
        movimento, como o cáster faz num carro real quando você solta o volante.
      </p>
    </>
  );
}

function Keys({ s, a }: Props) {
  const c = s.capture;
  return (
    <>
      <p class="simplified">Toque em uma tecla para trocar. O “+” põe uma segunda tecla. Esc sempre pausa.</p>
      {c && (
        <div class="capture" role="alertdialog" aria-label="Trocar tecla">
          <p>
            <b>{s.keys.find((k) => k.id === c.action)?.name}</b>:{' '}
            {c.conflict
              ? `a tecla ${c.conflict.key} já é de “${c.conflict.owner}”. Trocar uma pela outra?`
              : c.message || 'aperte a nova tecla. Esc desiste.'}
          </p>
          <div class="actions">
            {c.conflict && (
              <button class="primary" onClick={() => a.swapKey(true)}>
                Trocar
              </button>
            )}
            <button onClick={() => a.swapKey(false)}>Desistir</button>
          </div>
        </div>
      )}
      {s.unbound.length > 0 && (
        <p class="note bad" role="status">
          <b>✕</b> Sem tecla: {s.unbound.join(', ')}.
        </p>
      )}
      <ul class="bindings">
        {s.keys.map((k) => (
          <li key={k.id}>
            <span>{k.name}</span>
            {k.keys.map((x, i) =>
              x.fixed ? (
                <kbd key={x.label}>{x.label}</kbd>
              ) : (
                <button
                  key={x.label}
                  class={c?.action === k.id && c.slot === i ? 'waiting' : ''}
                  aria-label={`Trocar a tecla ${x.label} de ${k.name}`}
                  onClick={() => a.captureKey(k.id, i)}
                >
                  {x.label}
                </button>
              ),
            )}
            {k.keys.length < 2 && (
              <button
                class={c?.action === k.id && c.slot === k.keys.length ? 'waiting' : 'add'}
                aria-label={`Pôr outra tecla em ${k.name}`}
                onClick={() => a.captureKey(k.id, k.keys.length)}
              >
                +
              </button>
            )}
          </li>
        ))}
      </ul>
      <div class="actions">
        <button onClick={a.resetKeys}>Voltar às teclas de fábrica</button>
      </div>
    </>
  );
}

function Pad({ s, a }: Props) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0;
    const loop = (): void => {
      id = requestAnimationFrame(loop);
      const p = a.pad();
      const el = box.current;
      if (!el) return;
      el.classList.toggle('on', p !== null);
      el.querySelector('.pad-name')!.textContent = p
        ? `Controle ligado: ${p.name.replace(/\(.*/, '').trim()}`
        : 'Nenhum controle. Ligue um e aperte qualquer botão dele.';
      if (!p) return;
      el.querySelector('.pad-shake')!.textContent = p.shakes
        ? 'Vibra quando o pneu escorrega e quando o carro bate.'
        : 'Este navegador não consegue fazer este controle vibrar. Tente o Chrome ou o Edge.';
      const bars = el.querySelectorAll<HTMLElement>('.pad-bar i');
      bars[0].style.width = `${(1 - p.steer) * 50}%`;
      bars[1].style.width = `${p.throttle * 100}%`;
      bars[2].style.width = `${p.brake * 100}%`;
    };
    loop();
    return () => cancelAnimationFrame(id);
  }, [a]);
  return (
    <div class="pad" ref={box}>
      <p class="pad-name" role="status" />
      <div class="pad-live">
        {['Direção', 'Acelerador', 'Freio'].map((x) => (
          <div key={x}>
            <span>{x}</span>
            <div class="pad-bar">
              <i />
            </div>
          </div>
        ))}
        <label>
          Folga do analógico: {nf(s.options.deadzone * 100)}%
          <input
            type="range"
            min={0}
            max={0.3}
            step={0.01}
            value={s.options.deadzone}
            onInput={(e) => a.option({ deadzone: Number(e.currentTarget.value) })}
          />
          <small>Aumente se o carro virar sozinho com o analógico solto.</small>
        </label>
        <label>
          Vibração: {s.options.rumble ? `${nf(s.options.rumble * 100)}%` : 'desligada'}
          <input
            type="range"
            min={0}
            max={1}
            step={0.1}
            value={s.options.rumble}
            onInput={(e) => a.option({ rumble: Number(e.currentTarget.value) })}
          />
          <small class="pad-shake">Vibra quando o pneu escorrega e quando o carro bate.</small>
        </label>
      </div>
      <details>
        <summary>O que cada botão faz</summary>
        <Pairs list={s.padHelp} />
      </details>
    </div>
  );
}
const Pairs = ({ list }: { list: readonly (readonly [string, string])[] }) => (
  <dl class="keys">
    {list.map(([k, v]) => (
      <div key={k}>
        <dt>{k}</dt>
        <dd>{v}</dd>
      </div>
    ))}
  </dl>
);
const Check = ({
  on,
  set,
  name,
  note,
}: {
  on: boolean;
  set(v: boolean): void;
  name: string;
  note: string;
}) => (
  <label>
    <input type="checkbox" checked={on} onChange={(e) => set(e.currentTarget.checked)} />
    <span>
      <b>{name}</b>
      {note}
    </span>
  </label>
);

const LEVELS: Record<Detail, string> = {
  alta: 'Alta',
  media: 'Média',
  baixa: 'Baixa',
  desligada: 'Desligada',
};
/** Nível de um efeito; o automático diz em qual ele cai. */
const Level = ({
  id,
  name,
  value,
  auto,
  set,
  note,
}: {
  id: string;
  name: string;
  value: DetailChoice;
  auto: string;
  set(v: DetailChoice): void;
  note: string;
}) => (
  <label>
    {name}
    <select id={id} value={value} onChange={(e) => set(e.currentTarget.value as DetailChoice)}>
      <option value="auto">Automática ({auto.toLowerCase()})</option>
      {Object.entries(LEVELS).map(([k, text]) => (
        <option key={k} value={k}>
          {text}
        </option>
      ))}
    </select>
    <small>{note}</small>
  </label>
);

const SHARPNESS: Record<Sharpness, string> = {
  auto: 'Automática',
  nativa: 'Nativa',
  alta: 'Alta',
  maxima: 'Máxima',
};
/** Resolução do desenho. Cada opção diz o tamanho em que ela cai nesta janela. */
const SharpnessField = ({
  value,
  quality,
  set,
}: {
  value: Sharpness;
  quality: Quality;
  set(v: Sharpness): void;
}) => {
  const [w, h] = [innerWidth, innerHeight];
  const size = (k: Sharpness): string => {
    const r = pixelRatio(k, quality, w, h, devicePixelRatio);
    return `${Math.floor(w * r)} × ${Math.floor(h * r)}`;
  };
  return (
    <label>
      Nitidez
      <select id="sharpness" value={value} onChange={(e) => set(e.currentTarget.value as Sharpness)}>
        {(Object.keys(SHARPNESS) as Sharpness[]).map((k) => (
          <option key={k} value={k}>
            {SHARPNESS[k]} ({size(k)})
          </option>
        ))}
      </select>
      <small>
        Acima da tela, tira o serrilhado e pesa mais na placa. Vai até 4K. Muda na hora: se o jogo travar,
        baixe.
      </small>
    </label>
  );
};

export function OptionsTab({ s, a }: Props) {
  const o = s.options;
  return (
    <>
      <h3>Som e painel</h3>
      <div class="fields">
        <label>
          Volume: {nf(o.volume * 100)}%
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={o.volume}
            onInput={(e) => a.option({ volume: Number(e.currentTarget.value) })}
          />
        </label>
        <label>
          Tamanho do painel: {o.hudScale}%
          <input
            type="range"
            min={80}
            max={s.touch ? 140 : 200}
            step={10}
            value={o.hudScale}
            onInput={(e) => a.option({ hudScale: Number(e.currentTarget.value) })}
          />
          <small>Ele para de crescer antes de um bloco cobrir o outro.</small>
        </label>
        <label>
          Perfil do painel
          <select
            id="hud-profile"
            value={o.hudProfile}
            onChange={(e) => a.option({ hudProfile: e.currentTarget.value as HudProfile })}
          >
            <option value="imersivo">Imersivo</option>
            <option value="padrao">Padrão</option>
            <option value="telemetria">Telemetria</option>
          </select>
          <small>
            Imersivo: velocidade, marcha e giro. Padrão: mais ângulo e objetivo. Telemetria: tudo.
          </small>
        </label>
        <label>
          Comandos na tela
          <select
            id="input-panel"
            value={o.inputPanel}
            onChange={(e) => a.option({ inputPanel: e.currentTarget.value as InputPanel })}
          >
            <option value="perfil">Conforme o perfil</option>
            <option value="sempre">Sempre</option>
            <option value="nunca">Nunca</option>
          </select>
          <small>
            Volante, acelerador, freio, freio de mão e embreagem. Veja o comando aplicado e os cortes da
            ajuda. Na embreagem, 0% indica pedal solto e 100% indica pedal pressionado. “Auto” indica que o
            freio de mão acionou a embreagem.
          </small>
        </label>
      </div>
      <div class="switches">
        <Check
          on={o.showFps}
          set={(showFps) => a.option({ showFps })}
          name="Mostrar FPS"
          note="Ao lado do giro. O número com ↓ é o 1% low: os quadros mais lentos dos últimos 5 segundos."
        />
      </div>
      <h3>Conforto</h3>
      <div class="fields">
        <label>
          Câmera antecipa a curva: {o.lookAhead > 0 ? `${nf(o.lookAhead * 100)}%` : 'desligado'}
          <input
            id="look-ahead"
            type="range"
            min={0}
            max={1}
            step={0.25}
            value={o.lookAhead}
            onInput={(e) => a.option({ lookAhead: Number(e.currentTarget.value) })}
          />
          <small>Só nos circuitos. A câmera olha um pouco para onde a pista vai.</small>
        </label>
      </div>
      <div class="switches">
        <Check
          on={o.lean}
          set={(lean) => a.option({ lean })}
          name="Carroceria inclina mais"
          note="Amplia na tela o peso indo para os lados, a frente e a traseira. O carro dirige igual."
        />
        <Check
          on={o.impact}
          set={(impact) => a.option({ impact })}
          name="Empurrão nas batidas"
          note="A câmera avança um pouco quando o carro bate. Não funciona com menos movimento ligado."
        />
        <Check
          on={o.motionBlur && !o.calm}
          set={(motionBlur) => a.option({ motionBlur })}
          name="Desfoque de movimento no replay"
          note="Só no replay da última tentativa, nunca dirigindo. Não funciona com menos movimento ligado."
        />
        <Check
          on={o.calm}
          set={(calm) => a.option({ calm })}
          name="Menos movimento de câmera"
          note="A câmera gira menos e o zoom não muda com a velocidade."
        />
        <Check
          on={o.still}
          set={(still) => a.option({ still })}
          name="Desenhos parados"
          note="Os desenhos do Laboratório não se mexem."
        />
        <Check
          on={o.steady}
          set={(steady) => a.option({ steady })}
          name="Sem piscadas no painel"
          note="Pneu escorregando e limite de giro mudam só o texto, não a cor."
        />
      </div>
      <p class="simplified">
        A câmera deste jogo não treme, e a tela não pisca em batidas. O empurrão vem desligado.
      </p>
      <h3>Imagem</h3>
      <div class="fields">
        <label>
          Qualidade
          <select
            id="quality"
            value={o.quality}
            onChange={(e) => a.option({ quality: e.currentTarget.value as Quality })}
          >
            <option value="alto">Alta</option>
            <option value="medio">Média</option>
            <option value="baixo">Baixa</option>
          </select>
        </label>
        {!s.touch && (
          <SharpnessField
            value={o.sharpness}
            quality={o.quality}
            set={(sharpness) => a.option({ sharpness })}
          />
        )}
        <Level
          id="smoke"
          name="Fumaça e borrifo"
          value={o.smoke}
          auto={LEVELS[smokeLevel('auto', o.quality, s.touch)]}
          set={(smoke) => a.option({ smoke })}
          note="Se o jogo travar no drift, baixe este primeiro. Muda na hora."
        />
        <Level
          id="shadow"
          name="Sombra"
          value={o.shadow}
          auto={LEVELS[shadowLevel('auto', o.quality)]}
          set={(shadow) => a.option({ shadow })}
          note="Desligada, fica só o escuro debaixo do carro."
        />
        <label>
          Vídeo
          <select value={o.backend} onChange={(e) => a.option({ backend: e.currentTarget.value as Backend })}>
            <option value="webgpu">WebGPU (automático)</option>
            <option value="webgl">WebGL 2</option>
          </select>
        </label>
      </div>
      <p class="note">
        Em uso agora: {s.activeBackend === 'webgpu' ? 'WebGPU' : 'WebGL 2'}. Qualidade, sombra e vídeo mudam
        ao recarregar. <button onClick={a.reload}>Recarregar agora</button>
      </p>
      <h3>Controles</h3>
      {s.touch && <Pairs list={TOUCH_KEYS} />}
      {s.touch ? (
        <details>
          <summary>Teclado</summary>
          <Keys s={s} a={a} />
        </details>
      ) : (
        <Keys s={s} a={a} />
      )}
      <h3>Gamepad</h3>
      <Pad s={s} a={a} />
      {s.canBenchmark && (
        <>
          <h3>Desempenho</h3>
          <p>
            Mede o jogo dirigindo sozinho, em seis configurações, por cerca de 4 minutos. Deixe a janela
            visível até o fim.
          </p>
          <button id="bench" onClick={a.benchmark}>
            Medir desempenho
          </button>
        </>
      )}
      <h3>Sobre o jogo</h3>
      <SafetyNotice />
      <details>
        <summary>O que é simplificado</summary>
        <ul class="simple-list">
          {SIMPLIFICATIONS.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      </details>
      <details>
        <summary>Créditos</summary>
        <p class="credit">
          AFTERGRIP · Porto Jaçuí. Barlow Condensed por The Barlow Project Authors, Inter por The Inter
          Project Authors e IBM Plex Mono por IBM Corp. Fontes locais sob SIL OFL 1.1.
        </p>
        <a
          class="credit"
          href="https://victorcarvalho16.github.io/drift-test-opus/creditos.html"
          target="_blank"
          rel="noopener noreferrer"
        >
          Autores, obras originais e licenças
        </a>
        <p class="credit">{s.credit} O resto do cenário é feito por código para este jogo.</p>
      </details>
    </>
  );
}
