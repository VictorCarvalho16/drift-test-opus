import { useEffect, useRef, useState } from 'preact/hooks';
import type { Weather } from '../contracts';
import { nf } from './setup-info';
import type { LessonState, MenuActions, MenuState } from './state';

interface Props {
  s: MenuState;
  a: MenuActions;
}
const MODES = [
  { id: 'escola', name: 'Escola de Drift', note: '9 lições curtas, com demonstração e critério claro.' },
  { id: 'livre', name: 'Treino Livre', note: 'Sem regras. O melhor lugar para testar ajustes.' },
  {
    id: 'desafio',
    name: 'Desafio de Pontuação',
    note: 'Pontos por ângulo, velocidade e linha. No circuito, as faixas pintadas nas curvas valem mais.',
  },
] as const;
const WEATHERS: { id: Weather; name: string; note: string }[] = [
  { id: 'seco', name: 'Seco, ao entardecer', note: 'Pneu gruda mais. Bom para começar.' },
  { id: 'molhado', name: 'Molhado, à noite', note: 'Escorrega com muito menos acelerador.' },
];

function Quiz({ l, a }: { l: LessonState; a: MenuActions }) {
  const q = l.quiz!;
  const title = useRef<HTMLHeadingElement>(null);
  // Os botões da pergunta respondida somem: o foco vai para a pergunta nova
  useEffect(() => title.current?.focus({ preventScroll: true }), [q.index]);
  return (
    <section class="quiz">
      <h3 ref={title} tabIndex={-1}>
        Pergunta {q.index + 1} de {q.total}
      </h3>
      <p class="question">{q.text}</p>
      <p class="note">Dirigir fica liberado depois da última pergunta.</p>
      <div class="answers">
        {q.options.map((o, i) => (
          <button key={`${q.index}${i}`} onClick={() => a.answer(i)}>
            {o}
          </button>
        ))}
      </div>
    </section>
  );
}

function Lesson({ s, a, l, back }: Props & { l: LessonState; back(): void }) {
  const { def, phase, progress, feedback } = l.view;
  const changed = s.keys.filter((k) => k.changed);
  const next = s.lessons.find((x) => x.def.number === def.number + 1);
  const done = phase === 'concluida';
  return (
    <div class="lesson">
      <div class="actions">
        <button onClick={back}>◂ Todas as lições</button>
      </div>
      <h2>
        <small>
          Lição {def.number} de {s.lessons.length}
        </small>
        {def.title}
      </h2>
      <p class="lead">{def.goal}</p>
      {(l.started || l.quiz !== null || done) && (
        <section class={`lesson-now ${done ? 'done' : ''}`} role="status">
          <b>
            {done
              ? '✓ Lição concluída'
              : phase === 'demonstracao'
                ? 'Demonstração'
                : `Progresso: ${nf(progress * 100)}%`}
          </b>
          <div
            class="meter"
            role="progressbar"
            aria-label="Progresso da lição"
            aria-valuenow={Math.round(progress * 100)}
          >
            <i style={{ width: `${progress * 100}%` }} />
          </div>
          <p>
            {phase === 'demonstracao' ? 'O carro dirige sozinho. Observe as teclas no painel.' : feedback}
          </p>
        </section>
      )}
      {l.quiz && <Quiz l={l} a={a} />}
      <div class="actions">
        {done ? (
          <>
            {next && (
              <button class="primary" onClick={() => a.openLesson(next.def.number)}>
                Próxima lição: {next.def.title}
              </button>
            )}
            <button onClick={() => a.drive('pratica')}>Repetir a prática</button>
            <button onClick={() => a.tab('replay')}>Ver o replay</button>
          </>
        ) : l.quiz ? null : phase === 'demonstracao' ? (
          <>
            <button class="primary" onClick={() => a.drive('demo')}>
              {l.started ? 'Ver do começo' : 'Ver a demonstração'}
            </button>
            <button onClick={() => a.drive('pratica')}>Pular e praticar</button>
          </>
        ) : (
          <>
            <button class="primary" onClick={l.started ? a.resume : () => a.drive('pratica')}>
              {l.started ? 'Continuar a prática' : 'Praticar'}
            </button>
            {l.started && <button onClick={() => a.drive('pratica')}>Recomeçar do zero</button>}
            {def.setup && <button onClick={() => a.tab('ajustes')}>Abrir o Laboratório</button>}
          </>
        )}
        {l.hasDemo && phase !== 'demonstracao' && (
          <button onClick={() => a.drive('demo')}>Ver a demonstração de novo</button>
        )}
      </div>
      <h3>Como fazer</h3>
      <ol class="steps">
        {def.steps.map((x) => (
          <li key={x.keys}>{s.touch ? x.touch : x.keys}</li>
        ))}
      </ol>
      {!s.touch && changed.length > 0 && (
        <p class="note">
          Os passos usam as teclas de fábrica. Você trocou:{' '}
          {changed.map((k) => `${k.name} = ${k.keys.map((x) => x.label).join(' ou ')}`).join('; ')}.
        </p>
      )}
      <h3>Para concluir</h3>
      <p>{def.criterion}</p>
      {def.simplified && (
        <p class="simplified">
          <b>Simplificado.</b> {def.simplified}
        </p>
      )}
    </div>
  );
}

function School({ s, a }: Props) {
  const done = s.lessons.filter((l) => l.done).length;
  const next = s.lessons.find((l) => !l.done);
  return (
    <>
      <h3>
        Lições: {done} de {s.lessons.length} concluídas
      </h3>
      <ol class="lessons">
        {s.lessons.map(({ def, done: ok }) => (
          <li key={def.number}>
            <button class={ok ? 'done' : ''} onClick={() => a.openLesson(def.number)}>
              <em>{def.number}</em>
              <span>
                <b>{def.title}</b>
                {def.goal}
              </span>
              <strong>{ok ? '✓ Concluída' : def === next?.def ? '▸ Próxima' : 'A fazer'}</strong>
            </button>
          </li>
        ))}
      </ol>
    </>
  );
}

export function ModesTab({ s, a }: Props) {
  const { place } = s;
  const [school, setSchool] = useState(place.mode === 'escola');
  const [list, setList] = useState(false);
  useEffect(() => {
    setSchool(place.mode === 'escola');
    setList(false);
  }, [place.mode, place.lesson]);
  if (school && s.lesson && !list) return <Lesson s={s} a={a} l={s.lesson} back={() => setList(true)} />;
  return (
    <>
      <div class="cards" role="radiogroup" aria-label="Modo">
        {MODES.map((m) => (
          <button
            key={m.id}
            role="radio"
            aria-checked={m.id === 'escola' ? school : !school && place.mode === m.id}
            class="card"
            onClick={() => {
              setSchool(m.id === 'escola');
              setList(m.id === 'escola');
              if (m.id !== 'escola') a.go({ mode: m.id });
            }}
          >
            <b>{m.name}</b>
            <span>{m.note}</span>
          </button>
        ))}
      </div>
      {school ? (
        <School s={s} a={a} />
      ) : (
        <>
          {s.score && (
            <section class="score-box" aria-label="Pontuação">
              <dl class="evidence">
                <div>
                  <dt>Pontos agora</dt>
                  <dd>{nf(s.score.total)}</dd>
                </div>
                <div>
                  <dt>Última volta</dt>
                  <dd>{s.score.lastLap ? nf(s.score.lastLap) : 'nenhuma'}</dd>
                </div>
                <div>
                  <dt>Recorde com estas ajudas</dt>
                  <dd>{nf(s.score.best)}</dd>
                </div>
                {s.score.grade > 0 && (
                  <div>
                    <dt>Nota da volta atual</dt>
                    <dd>{nf(s.score.grade)} de 100</dd>
                  </div>
                )}
              </dl>
              <p class="simplified">
                A nota soma linha, ângulo, fluidez e velocidade. Rodar, bater ou sair da pista perde o bônus
                do combo.
              </p>
            </section>
          )}
          <h3>Área</h3>
          <div class="cards two" role="radiogroup" aria-label="Área">
            {s.areas.map((x) => (
              <button
                key={x.id}
                role="radio"
                aria-checked={place.area === x.id}
                class="card"
                onClick={() => a.go({ area: x.id })}
              >
                <b>{x.name}</b>
                <span>{x.note}</span>
              </button>
            ))}
          </div>
          <h3>Clima</h3>
          <div class="cards two" role="radiogroup" aria-label="Clima">
            {WEATHERS.map((x) => (
              <button
                key={x.id}
                role="radio"
                aria-checked={place.weather === x.id}
                class="card"
                onClick={() => a.go({ weather: x.id })}
              >
                <b>{x.name}</b>
                <span>{x.note}</span>
              </button>
            ))}
          </div>
          {place.weather === 'molhado' && (
            <p class="note">
              Com a pista molhada, o ajuste “Piso molhado” ajuda. Ele está em Ajustes, na parte “Prontos e
              salvos”.
            </p>
          )}
        </>
      )}
    </>
  );
}
