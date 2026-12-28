# Arquitetura

Status: aprovada no Gate 1. **Os contratos em vigor são os de `src/contracts/`**; a seção 4 é o rascunho original, e as diferenças estão nas decisões 021 a 023, 038 e 039. Só o líder altera `src/contracts/`, e toda mudança entra em `DECISIONS.md`.

## 1. Visão geral
```mermaid
flowchart LR
  KB[Teclado / gamepad] --> IN[input: teclas para comandos]
  IN --> AS[sim/assists]
  SET[SetupDoc validado] --> SIM
  AS --> SIM[sim: 240 Hz, TypeScript puro]
  SIM --> RB[Rapier: chassi, raycast, colisão]
  RB --> SIM
  SIM --> SNAP[(CarSnapshot)]
  SNAP --> REC[telemetria e replay 30 s]
  SNAP --> REN[render: Three.js WebGPU / WebGL 2]
  SNAP --> AUD[audio: gravações e síntese, Web Audio]
  SNAP --> HUD[ui: HUD em DOM]
  REC --> COACH[coach: regras]
  REC --> MODES[modes: lições e pontos]
  REC --> AB[ui: comparação A/B]
  COACH --> UI[ui: menus Preact]
  UI --> SET
```
O fluxo é de mão única: a simulação não conhece renderizador, interface, áudio nem modos.

## 2. Módulos
| Pasta | Responsabilidade | Pode importar |
|---|---|---|
| `src/contracts/` | Tipos, unidades, eixos, esquema do setup, eventos | nada |
| `src/sim/` | Pneu, suspensão, transmissão, direção, assistências, adaptador do Rapier, piloto de teste | contracts, rapier |
| `src/input/` | Teclas e gamepad para `DriverInput`; remapeamento; câmera do modo foto | contracts |
| `src/render/` | Renderizador, carro, câmera do jogo e do modo foto, fumaça, marcas, fantasma | contracts, world, files, three |
| `src/world/` | Pistas, cenário, clima, reflexo | contracts, three |
| `src/ui/` | HUD, Laboratório, telemetria, A/B, menus | contracts, preact |
| `src/coach/` | Regras do treinador | contracts |
| `src/modes/` | Lições, pontuação, gravador, comparação | contracts, coach |
| `src/audio/` | Motor, pneu, vento, mar, batida | contracts, files |
| `src/files/` | Leitura dos assets (binário ou JSON, para o artifact) | nada |
| `src/app/` | Laço principal, sessão (área, clima e modo), replay, salvamento | todos |

Regra de lint: importação fora da coluna falha. `src/sim/` roda em Node, sem DOM.

## 3. Laço principal
1. `requestAnimationFrame` soma o tempo, limitado a 100 ms por quadro.
2. Enquanto houver 1/240 s acumulado: ler comandos → assistências → `sim.step()` → gravar telemetria (60 Hz).
3. Interpolar entre os dois últimos estados e desenhar.

O spike 1 confirmou resultado idêntico com laços de 30, 60 e 144 FPS. Custo no spike: cerca de 29 µs por passo no container; o render é o gargalo provável. A física fica na main thread, sem Worker.

## 4. Contratos (rascunho)
```ts
type WheelId = 0 | 1 | 2 | 3;            // DE, DD, TE, TD
interface DriverInput { throttle: number; brake: number; handbrake: number; clutch: number; steer: number; gearRequest: -1 | 0 | 1 }
interface WheelState { omega: number; steer: number; camber: number; load: number; slipAngle: number; slipRatio: number; fx: number; fy: number; gripUse: number; contact: boolean; surface: SurfaceId }
interface CarSnapshot {                   // SI; ver PHYSICS_SPEC para eixos
  t: number; step: number; position: Vec3; rotation: Quat; velocity: Vec3; yawRate: number;
  driftAngle: number; speed: number; rpm: number; gear: number; wheels: readonly WheelState[];
  input: DriverInput; assist: { steer: number; throttleCut: number; active: AssistFlags };  // quanto a ajuda interferiu
}
interface SetupDoc { schema: 1; name: string; params: SetupParams }        // valibot valida e limita
interface Simulation { step(input: DriverInput): void; read(out: CarSnapshot): void; reset(s: SetupDoc, pose: Pose, seed: number): void; hash(): string }
interface CoachMessage { ruleId: string; t0: number; t1: number; evidence: Metric[]; text: string; suggestion?: ParamId; confidence: 'alta' | 'média' | 'sem causa' }
interface CarAsset { url: string; scale: Vec3; wheelNodes: [string, string, string, string]; paint: string[] }  // carro trocável
```
`read(out)` reaproveita objetos para não alocar no laço.

## 5. Dados
- **Telemetria:** buffer circular de `Float32Array`, 30 s a 60 Hz, com posição na pista para o A/B.
- **Replay:** estados gravados, não ressimulação. Funciona mesmo entre navegadores.
- **Determinismo prometido:** mesmo build, mesmo navegador e mesma máquina. `Math.sin/exp/pow` já diferem entre Node e Chromium.
- **Salvamento:** Perfil no `localStorage` com versão e migração. Comparação A/B no IndexedDB, com versão e vetores de telemetria e poses de cones. Nada sai do computador.

## 6. Renderização
- `WebGPURenderer` com fallback WebGL 2 embutido. Pós-processamento em um único módulo.
- Presets: Alto (recomendado para a RTX), Médio e Baixo. Corte: pós-processamento → reflexos → densidade → fumaça. Fumaça, sombra e nitidez podem ser escolhidas à parte.
- Shaders e pools criados na carga, com aquecimento antes de liberar o controle, para evitar engasgo na corrida.
- Reflexo: planar onde a pista for plana (usado no spike 2); probe como base nos demais. Decisão final após medição real.

## 7. Dependências fixadas
| Pacote | Versão | Uso |
|---|---|---|
| three, @types/three | 0.188.0 | Render |
| @dimforge/rapier3d-deterministic-compat | 0.21.0 | Chassi, raycast, colisão |
| preact | 11.3.0 | Menus |
| valibot | 1.6.0 | Validação de setup |
| typescript | 6.0.3 | typescript-eslint ainda não aceita a 7 |
| vite / vitest | 8.4.6 / 5.1.2 | Build e testes |
| @playwright/test | 1.63.0 | Compatível com o Chromium do ambiente |
| eslint / typescript-eslint / prettier | 10.17.0 / 8.77.0 / 3.10.3 | Qualidade |
| @gltf-transform/cli | 4.5.1 | Assets |
| KTX-Software (fora do npm) | 4.4.2 | Gerar as texturas; não é preciso para rodar |

Licenças e tamanhos: `discovery/tech.md`, seção 2.

## 8. Testes
- **Unidade (Vitest, Node):** pneu, transmissão, cargas, esquema, pontuação, regras.
- **Causais:** um por parâmetro, com piloto de ganhos fixos ou malha aberta e **assistências desligadas**.
- **Longos:** 10 min simulados; 30, 60 e 144 FPS; hash repetido.
- **E2E (Playwright):** abrir, dirigir, mudar setup, A/B, lição 1, salvar e recarregar. No container, em WebGL 2 por software.
- **Desempenho:** só no PC do dono, com o medidor em Opções.
