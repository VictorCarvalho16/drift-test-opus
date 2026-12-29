import { render } from 'preact';
import { CompareTab } from './compare';
import { LabTab } from './lab';
import { ModesTab } from './modes';
import { AssistTab, Levels, OptionsTab, SafetyNotice } from './options';
import { PhotoBar } from './photo';
import { ReplayTab } from './review';
import { Stage } from './showroom';
import type { Cursor, MenuActions, MenuState, Tab } from './state';

interface Props {
  s: MenuState;
  a: MenuActions;
  cursor: Cursor;
}

const brand = import.meta.env.BASE_URL + 'brand/assets/';

function Signature() {
  return (
    <h1 class="signature">
      <img src={brand + 'aftergrip.svg'} alt="AFTERGRIP" />
    </h1>
  );
}

function Start({ s, a }: Props) {
  const next = s.lessons.find((l) => !l.done);
  const some = s.lessons.some((l) => l.done);
  return (
    <div class="start">
      <header class="start-art">
        <Signature />
        <p lang="en">GRIP ENDS. SKILL BEGINS.</p>
        <div class="venue">Porto Jaçuí</div>
      </header>
      <div class="sheet start-panel">
        <SafetyNotice />
        <h2>Quanta ajuda você quer?</h2>
        <Levels s={s} a={a} />
        {s.touch ? (
          <p class="howto">
            Para o primeiro drift: segure <kbd>Acelerar</kbd> até uns 50 km/h, segure <kbd>◀</kbd> e toque
            meio segundo em <kbd>Freio de mão</kbd>. Volte a acelerar: <kbd>◀</kbd> aumenta o ângulo,{' '}
            <kbd>▶</kbd> diminui, e soltar os dois mantém. De preferência, com o celular deitado.
          </p>
        ) : (
          <p class="howto">
            Para o primeiro drift: acelere com <kbd>W</kbd> até uns 50 km/h, segure <kbd>A</kbd> e dê meio
            segundo de <kbd>Espaço</kbd>. Volte ao <kbd>W</kbd>: a tecla <kbd>A</kbd> aumenta o ângulo,{' '}
            <kbd>D</kbd> diminui, e soltar as duas mantém. Com um controle: <kbd>RT</kbd> ou <kbd>R2</kbd>{' '}
            acelera, o analógico vira e <kbd>A</kbd> ou <kbd>✕</kbd> é o freio de mão.
          </p>
        )}
        <p class="playtest-links">
          <a
            href="https://victorcarvalho16.github.io/drift-test-opus/creditos.html"
            target="_blank"
            rel="noopener noreferrer"
          >
            Créditos e licenças
          </a>
          <a
            href="https://github.com/VictorCarvalho16/drift-test-opus/issues/new?template=playtest.md"
            target="_blank"
            rel="noopener noreferrer"
          >
            Enviar feedback no GitHub
          </a>
        </p>
        <div class="start-buttons">
          <button class="primary" id="start" onClick={a.start}>
            Entendi, vamos dirigir
          </button>
          {next && (
            <button onClick={a.startSchool}>
              {some ? 'Entendi, continuar a Escola' : 'Entendi, começar pela Escola'} (lição {next.def.number}
              )
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

const TABS: [Tab, string, string][] = [
  ['modos', 'Modos', 'M4 5h7v6H4zM13 5h7v6h-7zM4 13h7v6H4zM13 13h7v6h-7z'],
  ['ajustes', 'Ajustes', 'M4 7h9M17 7h3M15 4v6M4 12h3M11 12h9M9 9v6M4 17h11M19 17h1M17 14v6'],
  ['replay', 'Replay', 'M5 12a7 7 0 1 0 2.5-5.3M5 4v4h4M11 9l4 3-4 3z'],
  ['comparar', 'Comparar', 'M4 18l5-9 4 5 7-10M4 13l5 3 4-8 7 5'],
  ['ajudas', 'Ajudas', 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z'],
  [
    'opcoes',
    'Opções',
    'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 3v3M12 18v3M3 12h3M18 12h3M6 6l2 2M16 16l2 2M6 18l2-2M16 8l2-2',
  ],
];

/** Setas passam de aba em aba, como em qualquer lista de abas. */
function arrows(e: KeyboardEvent, a: MenuActions): void {
  const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
  if (!by) return;
  e.preventDefault();
  const tabs = [...(e.currentTarget as HTMLElement).children] as HTMLElement[];
  const next = (tabs.indexOf(document.activeElement as HTMLElement) + by + tabs.length) % tabs.length;
  tabs[next].focus();
  a.tab(TABS[next][0]);
}

/** A tela de Ajustes divide o espaço com o carro. */
const showsCar = (s: MenuState): boolean => s.screen === 'menu' && s.tab === 'ajustes' && s.options.showCar;

function Menu(props: Props) {
  const { s, a } = props;
  if (s.screen === 'nenhuma') return null;
  if (s.screen === 'foto') return s.photo && <PhotoBar p={s.photo} touch={s.touch} a={a} />;
  if (s.screen === 'carregando')
    return (
      <div class="sheet center" role="status">
        <Signature />
        <p class="loading">{s.message}</p>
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
          <button class="primary" onClick={a.copyBench}>
            Copiar resultado completo
          </button>
          <button onClick={a.leaveBenchmark}>Voltar ao jogo</button>
        </div>
      </div>
    );
  if (s.screen === 'inicio') return <Start {...props} />;
  const sheet = (
    <div class="sheet menu">
      <nav>
        <img class="menu-trace" src={brand + 'tire-trace.svg'} alt="AFTERGRIP" />
        <div role="tablist" aria-label="Menu" onKeyDown={(e) => arrows(e, a)}>
          {TABS.map(([id, name, icon]) => (
            <button
              key={id}
              role="tab"
              aria-selected={s.tab === id}
              tabIndex={s.tab === id ? 0 : -1}
              onClick={() => a.tab(id)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d={icon} />
              </svg>
              {name}
            </button>
          ))}
        </div>
        <button class="primary" id="resume" onClick={a.resume}>
          Dirigir
        </button>
      </nav>
      <div class="body" role="tabpanel" key={`${s.tab}${s.place.lesson}`}>
        {s.tab === 'modos' && <ModesTab s={s} a={a} />}
        {s.tab === 'ajustes' && <LabTab s={s} a={a} />}
        {s.tab === 'replay' && <ReplayTab {...props} />}
        {s.tab === 'comparar' && <CompareTab s={s} a={a} />}
        {s.tab === 'ajudas' && <AssistTab s={s} a={a} />}
        {s.tab === 'opcoes' && <OptionsTab s={s} a={a} />}
      </div>
      <p class="pad-tips">
        <kbd>A</kbd> ou <kbd>✕</kbd> escolhe · <kbd>◀</kbd> <kbd>▶</kbd> mudam o valor · <kbd>B</kbd> ou{' '}
        <kbd>○</kbd> volta a dirigir · <kbd>LB</kbd> <kbd>RB</kbd> ou <kbd>L1</kbd> <kbd>R1</kbd> trocam de
        aba
      </p>
    </div>
  );
  return (
    <>
      {sheet}
      {showsCar(s) && <Stage s={s} a={a} />}
    </>
  );
}

export function renderMenu(root: HTMLElement, state: MenuState, actions: MenuActions, cursor: Cursor): void {
  root.hidden = state.screen === 'nenhuma';
  const watching = state.screen === 'menu' && state.tab === 'replay' && state.replay !== null;
  document.body.classList.toggle('watching', watching || showsCar(state));
  document.body.classList.toggle('showroom', showsCar(state));
  document.body.classList.toggle('photo', state.screen === 'foto');
  document.body.classList.toggle('photo-clean', state.screen === 'foto' && !!state.photo?.hidden);
  document.body.classList.toggle('still', state.options.still);
  render(<Menu s={state} a={actions} cursor={cursor} />, root);
}
