import type { CoachMessage } from '../contracts';
import { paramInfo } from './setup-info';
import type { MenuActions } from './state';

/** Uma mensagem do treinador por vez. No replay, ela já abre com os números. */
export function CoachCard({ m, a, open }: { m: CoachMessage; a: MenuActions; open: boolean }) {
  const none = m.rule === 'sem-causa';
  const good = m.rule === 'R24';
  return (
    <section class={`coach ${none ? 'none' : ''}`} aria-label="Treinador">
      <p class="coach-tag">
        <span aria-hidden="true">{none ? '?' : good ? '✓' : '!'}</span> Treinador
      </p>
      <h3>{m.title}</h3>
      <p>{m.text}</p>
      {m.goal && (
        <p class="coach-goal">
          {m.goal.done && <>{m.goal.done} </>}
          <b>{m.goal.next}</b>
        </p>
      )}
      {none && open && (
        <p class="simplified">
          O treinador só explica quando os números mostram a causa. Ele não dá palpite.
        </p>
      )}
      {open ? (
        <>
          {m.evidence.length > 0 && (
            <dl class="evidence">
              {m.evidence.map((e) => (
                <div key={e.label}>
                  <dt>{e.label}</dt>
                  <dd>{e.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div class="actions">
            <button onClick={a.explain}>Ir ao instante</button>
            {m.suggestion && <Suggest m={m} a={a} />}
          </div>
        </>
      ) : (
        <div class="actions">
          <button onClick={a.explain}>Ver o instante e os números</button>
          {m.suggestion && <Suggest m={m} a={a} />}
        </div>
      )}
    </section>
  );
}
const Suggest = ({ m, a }: { m: CoachMessage; a: MenuActions }) => (
  <button onClick={() => a.openParam(m.suggestion!.param)}>
    Abrir o ajuste: {m.suggestion!.direction} “{paramInfo(m.suggestion!.param).title}”
  </button>
);
