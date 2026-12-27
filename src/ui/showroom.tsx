import { TOE_ZOOM, type ParamId } from '../contracts';
import type { MenuActions, MenuState } from './state';

interface Part {
  name: string;
  note?: string;
}
const DRAWN = 'Desenho simples: o modelo do carro não tem esta peça.';
const gearbox: Part = { name: 'Câmbio', note: DRAWN };
const toe = (end: string): Part => ({
  name: `Convergência ${end}, vista de cima`,
  note: `Aumentada ${TOE_ZOOM} vezes para dar para ver. Linha clara: roda reta.`,
});
const camber = (end: string): Part => ({
  name: `Camber ${end}`,
  note: 'Em escala real. Linha clara: roda em pé.',
});
const weight: Part = { name: 'Centro do peso', note: 'A bola mostra onde o peso do carro se concentra.' };

const PART_NAMES: Record<ParamId, Part> = {
  powerCv: { name: 'Motor' },
  turbo: { name: 'Turbo', note: 'Fica no motor, em destaque.' },
  diff: { name: 'Diferencial e semieixos', note: DRAWN },
  finalDrive: { name: 'Diferencial e cardã', note: DRAWN },
  gear1: gearbox,
  gear2: gearbox,
  gear3: gearbox,
  gear4: gearbox,
  gear5: gearbox,
  compoundFront: { name: 'Pneus da frente' },
  compoundRear: { name: 'Pneus de trás' },
  pressureFront: { name: 'Pneus da frente' },
  pressureRear: { name: 'Pneus de trás' },
  steerLockDeg: { name: 'Rodas da frente, com o volante todo virado' },
  ackermann: {
    name: 'Rodas da frente, vistas de cima',
    note: 'Volante todo virado: compare o ângulo de uma roda com o da outra.',
  },
  camberFrontDeg: camber('da frente'),
  camberRearDeg: camber('de trás'),
  casterDeg: { name: 'Eixo de direção, visto de lado', note: 'Em escala real. Linha clara: eixo em pé.' },
  toeFrontDeg: toe('da frente'),
  toeRearDeg: toe('de trás'),
  springFront: { name: 'Molas e amortecedores da frente' },
  springRear: { name: 'Molas e amortecedores de trás' },
  arbFront: { name: 'Barra estabilizadora da frente', note: DRAWN },
  arbRear: { name: 'Barra estabilizadora de trás', note: DRAWN },
  bumpZeta: { name: 'Amortecedores' },
  reboundZeta: { name: 'Amortecedores' },
  rideHeightMm: { name: 'Altura livre', note: 'Do chão à parte mais baixa do carro, em escala real.' },
  brakeBias: { name: 'Discos e pinças das quatro rodas' },
  handbrakeTorque: { name: 'Freios de trás' },
  massKg: weight,
  frontWeight: weight,
};

/** Legenda para um ou mais ajustes: nomes sem repetir e as ressalvas de cada um. */
export function partCaption(ids: readonly ParamId[]): { name: string; note: string } {
  const list = ids.map((id) => PART_NAMES[id]);
  const join = (texts: (string | undefined)[], by: string): string =>
    [...new Set(texts.filter(Boolean))].join(by);
  return {
    name: join(
      list.map((p) => p.name),
      ' + ',
    ),
    note: join(
      list.map((p) => p.note),
      ' ',
    ),
  };
}

/** O que está em destaque no carro e os botões para girar. A imagem é a do próprio jogo, atrás do menu. */
export function Stage({ s, a }: { s: MenuState; a: MenuActions }) {
  const { name, note } = partCaption(s.part);
  return (
    <div class="stage">
      <p role="status">
        <b>{name || 'Seu carro com o ajuste da tela'}</b>
        <span>{name ? note : 'Escolha um ajuste para ver a peça. Arraste a imagem para girar.'}</span>
      </p>
      <div>
        <button aria-label="Girar o carro para a esquerda" onClick={() => a.turn(-30)}>
          ⟲
        </button>
        <button aria-label="Girar o carro para a direita" onClick={() => a.turn(30)}>
          ⟳
        </button>
      </div>
    </div>
  );
}
