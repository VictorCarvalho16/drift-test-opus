import { useEffect, useRef, useState } from 'preact/hooks';
import { RANGES, type AssistId, type ParamId, type SetupParams } from '../contracts';
import { CoachCard } from './coach-card';
import { Diagram } from './diagrams';
import { Garage } from './garage';
import {
  ASSIST_NAMES,
  BASICS,
  basicStep,
  changesBetween,
  describeSetup,
  describeValue,
  GROUPS,
  isRanged,
  nearestStep,
  nf,
  paramInfo,
  PARAMS,
  type BasicControl,
  type Group,
  type ParamInfo,
} from './setup-info';
import type { LabLevel, MenuActions, MenuState } from './state';

interface Props {
  s: MenuState;
  a: MenuActions;
}

const cutText = (cut: number | null): string =>
  cut !== null && cut > 0.05 ? ` No último drift, elas tiraram ${nf(cut * 100)}% do acelerador.` : '';

function Masks({ ids, s }: { ids: readonly AssistId[]; s: MenuState }) {
  const on = ids.filter((id) => s.assists[id]);
  if (!on.length) return null;
  return (
    <p class="mask">
      <b>Ajuda ligada:</b> {on.map((id) => ASSIST_NAMES[id]).join(' e ')} {on.length > 1 ? 'podem' : 'pode'}{' '}
      esconder parte deste efeito.
      {on.includes('spinControl') || on.includes('angleLimit') ? cutText(s.run.throttleCut) : ''}
    </p>
  );
}
const Facts = ({ feel, cost, range }: { feel: string; cost: string; range?: string }) => (
  <dl class="facts">
    <dt>O que você vai sentir</dt>
    <dd>{feel}</dd>
    <dt>Custo</dt>
    <dd>{cost}</dd>
    {range && (
      <>
        <dt>Recomendado</dt>
        <dd>{range}</dd>
      </>
    )}
  </dl>
);

function Basic({ c, s, a }: Props & { c: BasicControl }) {
  const show = (): void => a.look([c.picture, ...c.touches.filter((id) => id !== c.picture)]);
  const exact = basicStep(c, s.draft);
  const at = exact || nearestStep(c, s.draft);
  const say = (s.place.weather === 'molhado' && c.wet) || c;
  const moved = c.touches.filter((id) => s.draft[id] !== s.applied[id]);
  return (
    <section class="param basic" onFocusCapture={show} onPointerDown={show}>
      <Diagram id={c.picture} p={s.draft} />
      <div class="param-body">
        <header>
          <h3>{c.title}</h3>
          <output data-basic={c.id}>{exact ? `${exact} de 5` : 'Personalizado'}</output>
        </header>
        <p class="phrase">{say.phrase}</p>
        <input
          type="range"
          aria-label={c.title}
          aria-valuetext={exact ? `${exact} de 5` : 'Personalizado no Avançado'}
          min={1}
          max={5}
          step={1}
          value={at}
          onInput={(e) => a.draft(c.steps[Number(e.currentTarget.value) - 1])}
        />
        <div class="ends">
          <span>{say.ends[0]}</span>
          <span>{say.ends[1]}</span>
        </div>
        <p class="real">
          Muda no carro:{' '}
          {c.touches.map((id, i) => (
            <span key={id}>
              {i > 0 && ' · '}
              {paramInfo(id).title} <b>{describeValue(id, s.draft)}</b>
              {moved.includes(id) && <> (antes {describeValue(id, s.applied)})</>}
            </span>
          ))}
        </p>
        <Facts feel={say.feel} cost={say.cost} />
        {moved.length > 0 && <Masks ids={c.masks} s={s} />}
      </div>
    </section>
  );
}

function Control({ i, s, a }: Props & { i: ParamInfo }) {
  const { draft } = s;
  if (i.choices)
    return (
      <div class="cards small" role="radiogroup" aria-label={i.title}>
        {i.choices.map((c) => (
          <button
            key={c.value}
            role="radio"
            aria-checked={draft[i.id] === c.value}
            class="card"
            onClick={() => a.draft({ [i.id]: c.value })}
          >
            <b>{c.name}</b>
            <span>{c.note}</span>
          </button>
        ))}
      </div>
    );
  if (!isRanged(i.id)) return null;
  const id = i.id;
  const [lo, hi] = RANGES[id];
  const step = i.step ?? 1;
  const set = (v: number): void => a.draft({ [id]: Math.min(hi, Math.max(lo, Number(v.toFixed(4)))) });
  const at = (v: number): number => ((v - lo) / (hi - lo)) * 100;
  const [g0, g1] = i.good ?? [lo, hi];
  return (
    <div class="slider">
      <div class="slide-row">
        <button
          aria-label={`Diminuir ${i.title}`}
          disabled={draft[id] <= lo}
          onClick={() => set(draft[id] - step)}
        >
          −
        </button>
        <div>
          <input
            type="range"
            id={id}
            aria-label={i.title}
            aria-valuetext={i.show(draft)}
            min={lo}
            max={hi}
            step={step}
            value={draft[id]}
            onInput={(e) => set(Number(e.currentTarget.value))}
          />
          <div class="zone" aria-hidden="true">
            <i style={{ left: `${at(g0)}%`, width: `${at(g1) - at(g0)}%` }} />
          </div>
        </div>
        <button
          aria-label={`Aumentar ${i.title}`}
          disabled={draft[id] >= hi}
          onClick={() => set(draft[id] + step)}
        >
          +
        </button>
      </div>
      <div class="ends">
        <span>{i.show({ ...draft, [id]: lo })}</span>
        <span>{i.show({ ...draft, [id]: hi })}</span>
      </div>
    </div>
  );
}

function Param({ i, s, a, open, toggle }: Props & { i: ParamInfo; open: boolean; toggle(): void }) {
  const changed = s.draft[i.id] !== s.applied[i.id];
  const v = s.draft[i.id];
  const outside = i.good && typeof v === 'number' && (v < i.good[0] || v > i.good[1]);
  const box = useRef<HTMLElement>(null);
  useEffect(() => {
    if (open) box.current?.scrollIntoView({ block: 'nearest' });
  }, [open]);
  return (
    <section class={`param row ${open ? 'open' : ''}`} ref={box}>
      <button class="param-head" aria-expanded={open} onClick={toggle}>
        <span>{i.title}</span>
        {changed && <small>antes {i.show(s.applied)}</small>}
        <output data-param={i.id}>{i.show(s.draft)}</output>
      </button>
      {open && (
        <div class="param-open">
          <Diagram id={i.id} p={s.draft} />
          <div class="param-body">
            <p class="phrase">{i.phrase}</p>
            <Control i={i} s={s} a={a} />
            {outside && (
              <p class="warn">Fora da faixa recomendada. Pode usar, mas o carro fica mais difícil.</p>
            )}
            {i.small && (
              <p class="small-effect">
                <b>Efeito pequeno.</b> {i.small}
              </p>
            )}
            <Facts feel={i.feel} cost={i.cost} range={i.goodText} />
            <Masks ids={i.masks} s={s} />
            {i.simplified && (
              <p class="simplified">
                <b>Simplificado.</b> {i.simplified}
              </p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function Advanced({ s, a }: Props) {
  const [group, setGroup] = useState<Group>(s.focus ? paramInfo(s.focus).group : 'motor');
  const [open, setOpen] = useState<ParamId | null>(s.focus);
  useEffect(() => {
    if (!s.focus) return;
    setGroup(paramInfo(s.focus).group);
    setOpen(s.focus);
  }, [s.focus]);
  useEffect(() => a.look(open ? [open] : []), [open]);
  return (
    <>
      <div class="chips" role="group" aria-label="Grupos de ajustes">
        {GROUPS.map((g) => {
          const n = PARAMS.filter((p) => p.group === g.id && s.draft[p.id] !== s.applied[p.id]).length;
          return (
            <button
              key={g.id}
              aria-pressed={group === g.id}
              onClick={() => {
                setGroup(g.id);
                setOpen(null);
              }}
            >
              {g.name}
              {n > 0 && <b class="count">{n}</b>}
            </button>
          );
        })}
      </div>
      <p class="simplified">
        Toque em um item para ver o desenho, o efeito e o custo. A parte colorida da barra é a faixa
        recomendada.
      </p>
      <div class="rows">
        {PARAMS.filter((p) => p.group === group).map((p) => (
          <Param
            key={p.id}
            i={p}
            s={s}
            a={a}
            open={open === p.id}
            toggle={() => setOpen(open === p.id ? null : p.id)}
          />
        ))}
      </div>
    </>
  );
}

const LEVELS: [LabLevel, string][] = [
  ['basico', 'Básico'],
  ['avancado', 'Avançado'],
  ['salvos', 'Prontos e salvos'],
];

/** No Básico, um controle pode mexer em dois parâmetros e continua sendo uma mudança só. */
export function countMoves(level: LabLevel, applied: SetupParams, draft: SetupParams): number {
  const changes = changesBetween(applied, draft);
  if (level !== 'basico') return changes.length;
  return (
    BASICS.filter((c) => c.touches.some((id) => draft[id] !== applied[id])).length +
    changes.filter((c) => !BASICS.some((b) => b.touches.includes(c.id))).length
  );
}

export function LabTab({ s, a }: Props) {
  const changes = changesBetween(s.applied, s.draft);
  const { run } = s;
  const helping = s.assists.spinControl || s.assists.angleLimit || s.assists.driftSteer;
  const moves = countMoves(s.level, s.applied, s.draft);
  return (
    <>
      <h2>{s.level === 'salvos' ? 'Garagem' : 'Laboratório'}</h2>
      {s.place.mode === 'escola' && (
        <p class="note">Na Escola você usa o carro da lição. O seu ajuste fica guardado e volta depois.</p>
      )}
      {s.coach && <CoachCard m={s.coach} a={a} open={false} />}
      <div class="segments" role="group" aria-label="Nível do Laboratório">
        {LEVELS.map(([id, name]) => (
          <button key={id} aria-pressed={s.level === id} onClick={() => a.level(id)}>
            {name}
          </button>
        ))}
      </div>
      <button
        id="show-car"
        aria-pressed={s.options.showCar}
        onClick={() => a.option({ showCar: !s.options.showCar })}
      >
        {s.options.showCar ? 'Esconder o carro' : 'Ver no carro'}
      </button>
      {s.notice && (
        <p class={`note ${s.notice.bad ? 'bad' : 'ok'}`} role="status">
          <b>{s.notice.bad ? '✕' : '✓'}</b> {s.notice.text}
        </p>
      )}
      <p class="note">
        Com o ajuste atual: maior ângulo {Math.round(run.maxAngle)}°, {`${nf(run.bandSeconds, 1)}\u00a0s`}{' '}
        entre 20° e 45°.
      </p>
      {helping && (
        <p class="note warn-box">
          <b>As ajudas podem esconder parte do efeito.</b>{' '}
          {run.throttleCut === null
            ? 'Para sentir um ajuste por inteiro, desligue-as na aba Ajudas.'
            : `No drift, elas cortaram em média ${nf(run.throttleCut * 100)}% do seu acelerador com este ajuste.`}
        </p>
      )}
      {s.level === 'basico' && BASICS.map((c) => <Basic key={c.id} c={c} s={s} a={a} />)}
      {s.level === 'avancado' && <Advanced s={s} a={a} />}
      {s.level === 'salvos' && <Garage s={s} a={a} />}
      <div class="actions">
        <button disabled={!s.previous} onClick={a.swapPrevious}>
          {s.previous
            ? `Trocar pelo anterior (${describeSetup(s.previous)})`
            : 'Ainda não há ajuste anterior'}
        </button>
        <button onClick={a.restoreBase}>Voltar ao padrão</button>
      </div>
      <div class={`apply ${changes.length ? 'pending' : ''}`}>
        {moves > 1 && (
          <p class="warn">
            <b>Você mudou {moves} itens.</b> Mudando um por vez, fica claro qual deles fez diferença.
          </p>
        )}
        {changes.length > 0 && (
          <p class="diff">
            {changes
              .slice(0, 3)
              .map((c) => `${c.title}: ${c.show(s.applied)} → ${c.show(s.draft)}`)
              .join(' · ')}
            {changes.length > 3 && ` · e mais ${changes.length - 3}`}
          </p>
        )}
        <div class="actions">
          <button class="primary" id="apply" disabled={changes.length === 0} onClick={a.apply}>
            Aplicar e ir à largada
          </button>
          {changes.length > 0 && <button onClick={a.undo}>Desfazer</button>}
        </div>
      </div>
    </>
  );
}
