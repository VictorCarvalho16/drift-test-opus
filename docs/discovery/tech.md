# Discovery D3: Tecnologia

Data: 2026-12-25. Autor: agente D3. Todas as fontes foram acessadas em 2026-12-25.

Como ler as marcações:
- **[Fato]**: lido em fonte primária (registro npm, código do pacote, spec, issue ou PR) ou medido aqui.
- **[Resumo]**: veio de resumo de busca; a página não foi aberta porque a rede bloqueia o domínio. Confiança no máximo média.
- **[Hipótese]**: conclusão ou estimativa minha, ainda por provar.
- **[Simplificação]**: decisão de escopo, não uma verdade técnica.
- **Não verificado**: conhecimento sem fonte.
- **M1 a M7**: medições de experimentos descartáveis neste container (Node 22.24.0, Linux, 4 vCPUs, sem GPU). Servem para comparar opções entre si; **não são FPS nem desempenho do PC do dono**. A seção 11 descreve cada um.

## 1. Resumo executivo

1. **A hipótese se sustenta, com quatro ajustes**: TypeScript em 6.0.3 (não 7.x), Rapier no build `deterministic-compat`, Preact no lugar de React e física na main thread (sem Worker).
2. **Renderizador: Three.js 0.188.0 com `WebGPURenderer`**, fallback WebGL 2 embutido. O manual ainda o chama de "experimental", mas SSR, GTAO e TRAA prontos existem só nele: o r188 removeu os passes de SSR, SSAO, GTAO e TAA do caminho `WebGLRenderer`.
3. **O maior risco técnico é engasgo por compilação de shader e criação de objetos durante a corrida**, não a média de FPS. Um jogo de corrida público em Three.js/WebGPU mediu picos de até 648 ms antes de corrigir isso.
4. **Reflexos**: probe com box projection em toda a pista como base, SSR de espelho em meia resolução por cima. Reflexão planar fica como alternativa se a pista for plana. A decisão final depende do spike na RTX 4060.
5. **Física**: modelo de pneu, transmissão e suspensão próprio, em TypeScript puro. O Rapier cuida só do corpo rígido, dos raycasts e das batidas. O controlador de veículo do Rapier não serve para drift.
6. **Custo da física é irrelevante** com 1 carro: cerca de 0,04 ms por passo (M3). Isso elimina o motivo para Web Worker, SharedArrayBuffer e COOP/COEP.
7. **Determinismo**: prometer só "mesmo build, mesmo navegador, mesma máquina". O Node 22 e o Chromium 159 já divergem em `Math.sin`, `exp`, `pow` e outras (M5), o que afeta os testes dourados.
8. **Pendência principal**: nada aqui mediu GPU real. O WebGPU nem chegou a renderizar neste container.

## 2. Versões fixadas recomendadas

Fonte da tabela: `npm view <pkg>` em registry.npmjs.org. A data é a da publicação daquela versão. O tamanho é o descompactado do pacote, não o que vai para o navegador (ver 2.2). Confiança alta.

### 2.1 Usar

| Pacote | Versão | Licença | Publicação | Descompactado | Papel |
|---|---|---|---|---|---|
| three | 0.188.0 | MIT | 2026-12-21 | 19,2 MB | Render |
| @types/three | 0.188.0 | MIT | 2026-12-21 | 2,1 MB | Tipos |
| @dimforge/rapier3d-deterministic-compat | 0.21.0 | Apache-2.0 | 2026-09-25 | 15,1 MB | Corpo rígido, raycast, colisão |
| preact | 11.3.0 | MIT | 2026-12-05 | 0,6 MB | Menus |
| @preact/signals | 2.12.0 | MIT | 2026-12-10 | 0,3 MB | Estado dos menus (opcional) |
| valibot | 1.6.0 | MIT | 2026-12-04 | 1,9 MB | Validação de tuning e save |
| typescript | **6.0.3** | Apache-2.0 | 2026-04-16 | 24,3 MB | Compilador e API do lint |
| vite | 8.4.6 | MIT | 2026-12-24 | 2,6 MB | Build |
| vitest e @vitest/coverage-v8 | 5.1.2 | MIT | 2026-11-25 | 2,9 MB | Testes unitários |
| @playwright/test | **1.63.0** | Apache-2.0 | 2026-09-04 | 29 KB | E2E |
| eslint | 10.17.0 | MIT | 2026-12-11 | 3,0 MB | Lint |
| typescript-eslint | 8.77.0 | MIT | 2026-12-21 | 38 KB | Lint com tipos |
| @eslint/js 10.0.1, eslint-config-prettier 10.2.0, globals 17.15.1 | ver nome | MIT | 2026-02-06, 12-08, 12-21 | < 0,3 MB cada | Config do ESLint |
| prettier | 3.10.3 | MIT | 2026-12-14 | 11,5 MB | Formatação |
| @gltf-transform/cli | 4.5.1 | MIT | 2026-09-28 | 0,4 MB | Pipeline de assets |

**[Fato]** Esse conjunto foi instalado aqui sem conflito de peer. Um arquivo que usa SSR, TRAA, bloom, GTAO, motion blur, CSM e reflector passou no `tsc` estrito com TS 6.0.3 e com 7.1.2 (M6). Nesse teste usei o Rapier `simd-compat`, cujos tipos são idênticos aos do `deterministic-compat`.

Três fixações que fogem do "latest":
- **TypeScript 6.0.3, não 7.1.2.** O latest é 7.1.2 (2026-12-17), mas `typescript-eslint` 8.77.0 exige `typescript >=4.8.4 <6.1.0`. O suporte ao 7.1 foi anunciado como experimental em 2026-12-24 e o suporte formal está em revisão. Alternativa: manter 6.0.3 para o ESLint e instalar o 7.1.2 com alias (`"typescript-7": "npm:typescript@7.1.2"`) para checagem rápida; aqui funcionou. Para um projeto novo e pequeno o ganho não paga a duplicidade. [F1] [F2] Confiança alta.
- **Playwright 1.63.0, não 1.66.1.** O ambiente traz o Chromium na pasta da revisão 1243, a mesma que a 1.63.0 pede. O binário, porém, se identifica como 159.0.8154.112, e a 1.63.0 declara 153: rodou bem aqui, mas não é o par oficial. A 1.66.1 pede a revisão 1260 (Chromium 161) e exigiria download. Subir quando os testes rodarem em outra máquina. Confiança alta.
- **Rapier `deterministic-compat`**: ver seção 6.

Atenção ao **three 0.188.0**, publicado há quatro dias e com `SSRNode` refatorado. Se aparecer regressão, a volta é para 0.187.0 (2026-10-30), mas a API de SSR muda junto. Fixar versão exata, sem `^`.

### 2.2 Avaliados e não escolhidos, e tamanho real no bundle

| Pacote | Versão | Licença | Publicação | Observação |
|---|---|---|---|---|
| @babylonjs/core | 9.40.0 | Apache-2.0 | 2026-12-14 | Alternativa completa (seção 3) |
| @dimforge/rapier3d, -compat, -simd, -simd-compat, -deterministic | 0.21.0 | Apache-2.0 | 2026-09-25 | Variantes do mesmo motor |
| jolt-physics | 1.1.2 | MIT | 2026-11-21 | wasm menor, API em estilo C++ |
| cannon-es | 0.20.0 | MIT | 2022-08-12 | Sem versão nova há mais de 4 anos |
| react e react-dom / solid-js | 19.3.1 / 2.0.6 | MIT | 2026-10-14 / 2026-12-20 | Ver seção 7 |
| zod | 4.6.7 | MIT | 2026-10-12 | Boa, porém maior |
| meshoptimizer / basis_universal | 1.3.0 / 1.16.4-1 | MIT | 2026-09-25 / 2025-08-24 | Desnecessários à parte: o three traz os decoders |
| ktx2-encoder | 0.6.0 | MIT | 2026-07-19 | Codifica KTX2 sem binário nativo |
| postprocessing | 6.39.6 | Zlib | 2026-11-01 | Peer `three <0.188.0`: incompatível com o r188 |
| oxlint | 1.99.0 | MIT | 2026-12-21 | Alternativa de lint; usa oxlint-tsgolint para regras com tipos |

M1, build de produção com Vite 8.4.6:

| Entrada | Minificado | gzip | brotli |
|---|---|---|---|
| Three/WebGPU + SSR, bloom, GTAO, TRAA, motion blur, CSM, glTF, KTX2, meshopt | 1.679 KB | 569 KB | 466 KB |
| Three/WebGL + bloom, CSM, glTF, KTX2 | 1.345 KB | 464 KB | 381 KB |
| Babylon com dois motores, PBR, SSR, TAA, SSAO2, motion blur, CSM (sem loaders) | 2.914 KB | 706 KB | 570 KB |
| Rapier `deterministic-compat` | 4.364 KB | 1.649 KB | 1.201 KB |
| Só o wasm do Rapier determinístico | 3.106 KB | 1.180 KB | 855 KB |
| Só o wasm do Jolt | 2.028 KB | 753 KB | 512 KB |
| cannon-es | 96 KB | 27 KB | 23 KB |
| Preact + hooks | 13 KB | 5,5 KB | 5,0 KB |
| React + ReactDOM | 217 KB | 67 KB | 58 KB |
| Valibot / Zod / Zod Mini (esquema pequeno) | 3,3 / 83 / 14 KB | 1,2 / 23 / 4,7 KB | 1,1 / 21 / 4,3 KB |

As entradas não têm recursos idênticos, então a leitura é de ordem de grandeza. O build `compat` embute o wasm em base64 e custa cerca de 345 KB brotli a mais que o wasm separado.

## 3. Three.js x Babylon.js

| Critério | Three.js 0.188.0 | Babylon.js 9.40.0 |
|---|---|---|
| WebGPU | `WebGPURenderer`; manual diz "still in an experimental state", com maturidade "greatly improved" [F3] | `WebGPUEngine` separado do `Engine` WebGL |
| Fallback | Automático, na mesma classe; `forceWebGL: true` para teste [F3] | Existe, mas a aplicação escolhe o motor (não verificado nesta versão) |
| Shader único | TSL gera WGSL ou GLSL [F3] | GLSL e WGSL; o pacote traz pastas próprias de WGSL |
| SSR | `SSRNode`, modos espelho e estocástico | `SSRRenderingPipeline`, WebGL 2 ou WebGPU [F4, Resumo] |
| Bloom, motion blur, TAA, AO | `BloomNode`, `MotionBlur`, `TRAANode`, `TAAUNode`, `GTAONode`, `SSAONode`, `SSGINode` | `DefaultRenderingPipeline`, `motionBlurPostProcess`, `TAARenderingPipeline`, `SSAO2` (há WGSL para todos) |
| Sombras em cascata | `CSMShadowNode` (addon) | `CascadedShadowGenerator` (no núcleo) |
| Partículas | Instancing + TSL; compute; `SoftParticles` | Sistema pronto em CPU, GPU e compute |
| Tipos | Pacote separado (`@types/three`), mesma versão | Escrito em TypeScript |
| Ritmo de quebra | Alto: guia de migração a cada release [F5] | Mais estável (não verificado) |
| Bundle (M1) | 466 KB brotli | 570 KB brotli |

Existência dos módulos: **[Fato]**, conferida na lista de arquivos de `three-0.188.0.tgz` e `babylonjs-core-9.40.0.tgz`. Confiança alta.

**Pós-processamento nos dois backends (M2).** Com `forceWebGL: true`, renderizei uma cena com reflexão planar, CSM, SSR, GTAO, bloom, TRAA, motion blur e a cadeia completa. Todos terminaram sem erro. O SSR foi somado à imagem, sem testar a integração nova por `builtinIndirectSpecularContext()`. Vi o reflexo do cubo nas imagens de SSR e planar; nos outros efeitos só confirmei ausência de erro, não qualidade. No WebGPU o container não produziu imagem nem na cena sem efeitos, então **o lado WebGPU segue sem teste**.

**Recomendação: Three.js com `WebGPURenderer`.**
- Todos os efeitos pedidos existem como nós e usam a mesma base de código nos dois backends.
- `WebGLRenderer` puro é "the recommended choice for pure WebGL 2 applications" [F3]. No r188, porém, `SSRPass`, `GTAOPass`, `SAOPass`, `SSAOPass` e `TAARenderPass` foram removidos [F5]. Escolhê-lo hoje significa escrever ou portar esses efeitos.

**Alternativa: Babylon.js.** Traz mais coisa pronta (partículas, CSM no núcleo) e tipos nativos. Perde aqui por não oferecer vantagem visual comprovada e por um bundle maior. Reavaliar se o spike mostrar engasgo incontornável no Three.js.

## 4. WebGPU x WebGL 2

### 4.1 Suporte

Fontes: wiki do grupo WebGPU, editada em 2026-10-02 [F6], e `@mdn/browser-compat-data` 8.1.14, de 2026-12-17 [F7]. Versões estáveis nesse pacote: Chrome 159, Firefox 162, Safari 27.3.

| Navegador | Windows | macOS | Linux |
|---|---|---|---|
| Chrome / Edge | Sim, desde a 113 (x86/x64); ARM64 atrás de flag | Sim, desde a 113 | Intel Gen12+ desde a 144; NVIDIA em Wayland desde a 147; resto atrás de flag |
| Firefox | Sim, desde a 141 | Apple Silicon desde a 145 (macOS 26) e a 147 (demais); Intel não | Só Nightly |
| Safari | Não existe | Sim, desde a 26 | Não existe |

**[Fato]** O alvo (Chrome no Windows com GPU NVIDIA) está na combinação suportada há mais tempo. Confiança alta. As fontes divergem em detalhe: a MDN não cita NVIDIA no Linux e a wiki sim.

### 4.2 Problemas conhecidos do `WebGPURenderer`

| Problema | Evidência | Efeito no projeto |
|---|---|---|
| Muitos objetos não instanciados ficam lentos | Issue #30560, aberta desde 2025-02-19. Relato no r186 (M4 Max): CPU 2,88 ms contra 2,20 ms do `WebGLRenderer`, +80% de chamadas GL [F8] | Instanciar e mesclar cenário; meta de poucas centenas de draw calls |
| Engasgo durante a corrida | PR #228 de `brycejmurrin/f1-game`, r186, 2026-09-22: picos de 258 a 648 ms; depois das correções, pior caso perto de 80 ms [F9] | Pré-compilar tudo, criar objetos aos poucos, não variar chave de material em jogo |
| `compileAsync()` concorrente quebra no r187 | Issue #35315, de 2026-11-02; corrigida com reescrita no r188 [F10] | Usar r188 e chamar em sequência |
| Perda de dispositivo no Windows | Relatos isolados de `DXGI_ERROR_DEVICE_HUNG` [Resumo]; o código tem `onDeviceLost` [Fato] | Tratar o evento com mensagem e recarga |
| Queda silenciosa para WebGL 2 | O renderer só emite um aviso no console [Fato, código-fonte] | Mostrar o backend ativo no overlay de debug |
| Quebra de API a cada release | O guia lista mudanças em SSR no r185 e no r188, e em sombras no r186 [F5] | Isolar o pipeline de pós em um módulo e fixar versão |

As causas do engasgo no f1-game foram: pipeline criado de forma síncrona, geração TSL para WGSL no caminho de render (35 a 40 ms por programa), cerca de 470 objetos montados em um quadro, programas fora do aquecimento e materiais criados ao dirigir. O teste foi em macOS/Metal; no Windows os tempos serão outros. **[Hipótese]** As causas valem também lá, porque estão no código do Three.js e do jogo.

### 4.3 O que muda no fallback WebGL 2

- **Compute**: é emulado com transform feedback. O código avisa que dispatch indireto e contagem em array não são aceitos **[Fato]**. Texturas de armazenamento, atomics e barreiras não têm equivalente direto (não verificado caso a caso).
- **`BundleGroup`**: só traz ganho no WebGPU; no WebGL é renderizado sem o benefício **[Fato]**.
- **Reflexos**: SSR e planar funcionaram em WebGL 2 (M2). O custo relativo é desconhecido.
- **[Simplificação]** A v1 não usa compute. Fumaça, spray e marcas de pneu usam instancing com atualização em CPU ou em vertex shader, e o visual fica igual nos dois backends.

## 5. Asfalto molhado

| Técnica | Vantagens | Limites | Custo | Suporte no r188 |
|---|---|---|---|---|
| **SSR espelho** | Funciona em piso inclinado; não repete draw calls | Não reflete o que está fora da tela ou encoberto; borda some | Fixo por pixel de tela: até 64 passos por raio, com `quality` e `resolutionScale` | `ssr()`; asfalto é dielétrico, então precisa de `reflectNonMetals: true` |
| **SSR estocástico** | Melhor em superfície rugosa | Ruído; exige reprojeção temporal e denoiser; pode deixar rastro com câmera girando rápido | Maior | `ssr({ stochastic: true })` + `temporalReproject` + `recurrentDenoise` |
| **Planar** | Imagem estável; reflete objetos fora da tela | Só vale para um plano; renderiza a cena de novo | CPU e GPU crescem com a cena refletida | `reflector({ resolutionScale, generateMipmaps, bounces })` |
| **Cubemap com box projection** | Quase grátis em jogo; cobre tudo | Não mostra o carro nem objetos móveis; erro longe da caixa | Uma leitura de textura, mais o bake | `getParallaxCorrectNormal` + `pmremTexture` |

Fonte: código de `SSRNode.js`, `ReflectorNode.js` e `getParallaxCorrectNormal.js`, mais os exemplos oficiais do r188 [F11]. Confiança alta para suporte, média para vantagens e limites.

**Custo.** Não achei medição por passe na RTX 4060. O PR #35966 (2026-12-14) lista, para Apple M3 em 1920×1080, 12,93 no exemplo estocástico e 10,14 no de animação. A tabela **não traz unidade** e cobre o exemplo inteiro, não o SSR isolado [F12]. Não serve para estimar a RTX 4060.

**Recomendação em camadas:**
1. **Base, todos os níveis de qualidade**: material com máscara de poças (rugosidade baixa, normal achatada), ambiente em PMREM e de 4 a 8 probes com box projection ao longo da pista.
2. **Qualidade alta**: SSR de espelho em meia resolução, com `quality` perto de 0,3 a 0,5. O probe preenche onde o raio falha. Atenção à API do r188: o SSR entra por `builtinIndirectSpecularContext()`, e não mais somado à imagem.
3. **Alternativa se a pista for plana**: planar em meia resolução, com camada reduzida (carro, luzes, letreiros, silhuetas) e mipmaps para borrar. Tem a vantagem de não gerar rastro nas viradas de câmera do drift.

**[Hipótese]** Com câmera de perseguição e piso plano, boa parte dos reflexos visíveis à frente do carro vem de objetos que estão na tela, o que favorece o SSR. Luminárias altas perto do carro são o caso ruim. O spike deve comparar as duas técnicas na mesma cena, com o carro girando.

Orçamento inicial de GPU a validar, para 16,6 ms por quadro **[Hipótese, sem medição]**: sombras 2 ms, cena 5 ms, SSR 2 ms, GTAO 1 ms, TRAA + bloom + motion blur 2 ms, folga acima de 4 ms.

## 6. Física

### 6.1 Precisa de engine para um carro?

| Opção | Prós | Contras | Custo |
|---|---|---|---|
| **A. Pneu e transmissão próprios + Rapier** (recomendada) | Controle total do drift; batida, atrito com muro e raycast prontos; núcleo testável | Duas fontes de força no mesmo corpo; 1,2 MB brotli | ~0,04 ms por passo |
| B. Tudo próprio | Sem wasm; determinismo mais simples | Contato 3D estável contra muros e guias é a parte cara de acertar | ~0,006 ms por passo no modelo plano de M3, sem colisão |
| C. Controlador de veículo do Rapier | Pronto | Modelo inadequado para drift (abaixo) | Igual à A |
| D. Jolt ou cannon-es | Jolt: wasm menor. cannon-es: 23 KB, JS puro | Jolt: API de binding C++ (não verificado). cannon-es: sem release desde 2022 | Não medido |

Por que não a opção C **[Fato]**: o `DynamicRayCastVehicleController` é descrito no changelog como "mostly a port of the vehicle controller from Bullet physics". A API expõe só `frictionSlip` e `sideFrictionStiffness` por roda, sem curva de pneu nem ângulo de deriva. Até a versão de agosto de 2026 a frenagem em linha reta não tinha limite de atrito [F13]. Confiança alta.

**Recomendação: opção A.**
- O núcleo do veículo (pneu com escorregamento combinado, transferência de carga, diferencial, motor, freio de mão, assistências) é TypeScript puro. Não importa Three.js, Rapier nem DOM.
- Ele fala com uma interface pequena: `raycast()`, `getBodyState()`, `applyForceAtPoint()`. No jogo quem responde é o Rapier; no teste, um plano simples.
- Passo fixo de 120 Hz, com subpassos internos para a rotação das rodas. Como o custo é baixo, 240 Hz também cabe se a estabilidade pedir.
- **Alternativa**: opção B, caso o peso do wasm ou a mistura de forças atrapalhe. A interface acima permite a troca.

### 6.2 Medições (M3)

Cenário: 1 chassi, 20.000 triângulos de terreno, 200 blocos fixos, 20.000 passos a 120 Hz, em Node.

| Build do Rapier 0.21.0 | Mediana, veículo + passo | Mediana, 4 raycasts + passo | Posição final (x, z) |
|---|---|---|---|
| compat | 38,3 µs | 39,1 µs | (-0,683; 40,836) |
| simd-compat | 33,5 µs | 32,4 µs | (-0,636; 31,379) |
| deterministic-compat | 42,1 µs | 41,8 µs | (-0,683; 40,836) |

- O determinístico custa uns 9 µs a mais que o SIMD. Com dois passos por quadro, isso dá cerca de 0,02 ms de um orçamento de 16,6 ms.
- O SIMD chegou a **outra posição final**. Trocar de build invalida replays e testes dourados.
- O README garante execução determinística entre plataformas só no build `deterministic`; o build comum é determinístico apenas na mesma máquina [F14].
- Daí a escolha do `deterministic-compat`. O `compat` também simplifica o build: `await RAPIER.init()`, sem plugin de wasm.

### 6.3 Web Worker

**Recomendação: não usar na v1.**
- **Ganho**: tirar ~0,1 ms por quadro da main thread não muda nada. Um pico de 80 ms de shader ainda congelaria a imagem, com ou sem Worker.
- **Custo**: estado assíncrono, interpolação extra, depuração pior e possível quadro a mais de latência.
- **Latência**: a ida e volta de `postMessage` com 64 floats deu mediana de 0,04 ms e p99 de 0,1 ms no Chromium headless (M4). O problema seria o alinhamento com o quadro, não a mensagem.
- **SharedArrayBuffer**: exige contexto seguro e os cabeçalhos COOP `same-origin` e COEP `require-corp` ou `credentialless` [F15]. O GitHub Pages não permite definir esses cabeçalhos **[Resumo]**, o que limitaria a publicação.
- **Risco aceito**: a física para quando a main thread trava. Mitigação: acumulador com teto (por exemplo, 5 passos por quadro), em que o jogo desacelera em vez de saltar.
- **Quando rever**: vários carros ou tráfego. O núcleo sem DOM permite mover para Worker depois.

## 7. HUD e telemetria

| Opção | brotli (M1) | Avaliação |
|---|---|---|
| **DOM puro no HUD de corrida** | 0 | Poucos números por quadro; escrita direta em `textContent` e `transform`, sem reconciliação |
| **Preact nos menus** | 5 KB | Suficiente para opções, tuning e remapeamento de teclas |
| React nos menus | 58 KB | Só compensa se o dono fizer questão do ecossistema; cabe no orçamento |
| Solid nos menus | 7,6 KB (só o núcleo, sem DOM) | Bom desempenho, mas a linha 2.0 é muito nova |

**Recomendação:** Preact para menus, DOM puro para HUD e **canvas 2D para telemetria** (gráficos de ângulo de deriva, carga por pneu, tempo de quadro). A telemetria redesenha a 15 a 30 Hz e fica desligada por padrão. **Regra:** nenhum componente reage a estado que muda a cada quadro. Confiança média: é julgamento de engenharia, sem medição. **Alternativa:** React com o mesmo desenho, usando `ref` no HUD.

## 8. Áudio

| Abordagem | Prós | Contras |
|---|---|---|
| **Loops por faixa de RPM com crossfade** | Som real; barato; fácil de ajustar | Exige gravações limpas, com licença adequada; repetição audível |
| **Motor sintetizado em AudioWorklet** | Zero asset; resposta contínua a RPM e carga; corte de giro e turbo paramétricos | Soar convincente dá trabalho; risco de timbre artificial |

- **[Fato]** AudioWorklet existe no Chrome desde a 66, no Firefox desde a 76 e no Safari desde a 14.1 [F7]. O bloco atual é de 128 amostras, e a MDN avisa que esse valor pode mudar [F16]. A 48 kHz são 2,67 ms por bloco.
- **[Resumo]** No Racer, o Google começou com síntese em Web Audio e trocou por amostras por causa do processamento nos aparelhos. O texto descreve a prática comum em consoles: várias camadas por RPM com crossfade e ajuste de tom [F17]. Era outra época e outro hardware; no Ryzen 7 esse limite não deve pesar **[Hipótese]**.
- **[Fato]** Existe referência em JS com AudioWorklet baseada em artigo de 2015 sobre síntese física de motor, com RPM como parâmetro [F18]. Licença não conferida; usar só como estudo.

**Recomendação:** motor **sintetizado em AudioWorklet** (pulsos por ordem de ignição, filtros de admissão e escape, ruído modulado por carga). O motivo é o orçamento zero e a rede deste ambiente, que bloqueia Freesound. Pneus, vento e chuva usam ruído filtrado em nós comuns.  
**Alternativa e critério de troca:** se a síntese não convencer no playtest, usar de 4 a 6 loops CC0 ou CC-BY obtidos pelo dono, atrás da mesma interface `setEngine(rpm, carga)`.  
**Cuidados:** iniciar o `AudioContext` em um gesto do usuário (não verificado, política conhecida dos navegadores), não alocar memória dentro de `process()` e passar RPM por `AudioParam`, com suavização.

## 9. Carregamento e assets

Interpreto "25 MB" como bytes transferidos, já comprimidos, até o carro poder andar. **[Hipótese]** Confirmar com o briefing.

| Item inicial | Meta transferida |
|---|---|
| Código (Three 0,47 MB + Rapier 1,2 MB + jogo) | 2 MB |
| Transcoder Basis | 0,3 MB (wasm + JS com gzip) |
| Carro (malha meshopt + texturas KTX2) | 8 MB |
| Primeiro trecho de pista e materiais do asfalto | 9 MB |
| Ambiente (HDR ou probe comprimido) | 2 MB |
| Áudio | 0 a 1 MB |
| **Total** | **até 22,3 MB** |

As metas são estimativas a validar. O restante (outros trechos, variações, texturas 4K, replay) carrega depois do primeiro controle do jogador, com `import()` e fila de prioridade.

- **Texturas**: a extensão glTF recomenda ETC1S para cor e UASTC para dados como normal e rugosidade [F19, Resumo]. O guia da Khronos ressalva que ETC1S perde qualidade em cor complexa e de alto contraste, caso em que UASTC é melhor [F20]. Pintura do carro e asfalto devem ser testados em UASTC; cenário distante, em ETC1S.
- **Memória de vídeo**: no guia, o modelo StainedGlassLamp cai de cerca de 96 MB com JPG/PNG para 21 MB com KTX [F20]. O ganho principal está aí, não no download. As dimensões devem ser múltiplas de 4 [F19, Resumo].
- **Malhas**: meshopt. O README fala em decodificação de 1 a 3 GB/s com SIMD em desktop [F21], e o decoder que vem no three tem 29 KB sem compressão **[Fato]**. A saída padrão nova do codificador (v1) só vale para `KHR_meshopt_compression`; para `EXT_` é preciso v0 [F21]. O código do `gltf-transform` 4.5.1 só cita `EXT_` **[Fato]**, então o pipeline fica nela.
- **Ferramenta**: o `gltf-transform` CLI exige o KTX-Software instalado para gerar KTX2 **[Fato, código do pacote]**. Ele não está neste ambiente. Saídas: instalar no PC do dono ou usar `ktx2-encoder`. Não testei nenhuma das duas.
- **Pré-compilação**: a tela de carregamento só some depois de `compileAsync()` e de alguns quadros renderizados com todos os efeitos ligados, incluindo fumaça, spray e faróis.

## 10. Determinismo

- **[Fato]** A spec ECMAScript define `Math.sin`, `Math.exp` e similares como "implementation-approximated". Recomenda fdlibm, mas não obriga. `Math.sqrt` é a raiz exata arredondada [F22].
- **[Fato]** A MDN avisa que até o mesmo motor em outro sistema ou arquitetura pode dar resultado diferente [F23].
- **[Fato, M5]** Entre o Node 22.24 (V8 12.4) e o Chromium 159, com 100.000 entradas por função:

| Função | Resultados diferentes | Diferença máxima |
|---|---|---|
| sin / cos / tan | 3,4% / 3,3% / 3,7% | 1 ulp |
| atan / atan2 | 3,1% / 5,7% | 1 ulp |
| exp / pow | 9,7% / 9,7% | 1 ulp |
| log / tanh | 4,1% / 1,5% | 1 ulp / 2 ulp |

`sqrt` e `hypot` bateram em outra amostra de 300.000 entradas. Um ulp basta para que duas simulações longas se separem.

**O que prometer:**
- **Sim**: mesma versão do jogo, mesma versão do navegador, mesma máquina, mesma sequência de entradas e passo fixo resultam na mesma simulação.
- **Não**: replay idêntico entre navegadores, entre versões do Chrome ou entre Node e Chrome. Mesmo com o Rapier determinístico, o núcleo próprio usa `Math.*`.

**Consequências práticas:**
1. Teste dourado em Vitest compara **com tolerância** e em janelas curtas, ou verifica propriedades (energia, ângulo de deriva estável, tempo de 0 a 100). Igualdade exata, só entre duas execuções no mesmo processo.
2. Aleatoriedade com gerador próprio e semente; nunca `Math.random()` ou `Date.now()` dentro da simulação.
3. Salvar replay como entradas mais estados periódicos, para corrigir desvio.
4. **Opção futura**: concentrar `sin`, `cos`, `atan` e `exp` em `simMath.ts`. Trocar por implementação própria, só com `+ - * /` e `sqrt`, permitiria prometer mais. **[Simplificação]** Fica fora da v1, mas o módulo nasce com ela.

## 11. Experimentos (código descartável) e limites

| Id | O que foi feito | Limite |
|---|---|---|
| M1 | Build com Vite de entradas mínimas por biblioteca | Conjuntos de recursos parecidos, não iguais |
| M2 | Cena simples com cada efeito, `forceWebGL`, Chromium 159 com SwiftShader | Seis quadros por caso; sem medida de tempo |
| M3 | 20.000 passos do Rapier e de um modelo plano próprio, em Node | Uma execução; máquina compartilhada; p99 de até ~200 µs e picos isolados de até 6 ms |
| M4 | 3.000 idas e voltas de `postMessage`, com isolamento de origem ativo | Página vazia, sem carga de render |
| M5 | Comparação bit a bit de `Math.*` entre Node e Chromium | Só V8; Firefox e Safari não testados |
| M6 | Instalação da tabela 2.1, `tsc` estrito e ESLint `strictTypeChecked` | Uma regra nova, `no-unsafe-class-instance-assignment`, acusou 3 erros nos tipos do three; prever ajuste |
| M7 | Tentativa de WebGPU por software no container | **Falhou**: imagem em branco e "Instance dropped in popErrorScope". Aqui o Playwright deve usar `forceWebGL: true` |

## 12. Riscos

| # | Risco | Prob. | Impacto | Mitigação |
|---|---|---|---|---|
| R1 | Engasgo por shader ou objetos criados em jogo | Alta | Alto | Aquecimento completo, materiais fixos com uniforms, orçamento de criação por quadro, registro de quadros acima de 25 ms |
| R2 | FPS real desconhecido até rodar no PC do dono | Certa | Alto | Spike com overlay de backend e tempo de GPU; níveis de qualidade desde o início |
| R3 | API do Three.js quebra, ou regressão no r188 recém-lançado | Alta | Médio | Versão exata, pós-processamento em um módulo; planar e probe não dependem do `SSRNode` |
| R4 | Rastro de TRAA e SSR com câmera rápida | Média | Médio | Testar SSR de espelho sem acumulação, planar e FXAA/SMAA |
| R5 | Muitos draw calls pesam na CPU | Média | Médio | Instancing e malhas mescladas; planar com cena reduzida |
| R6 | Som sintetizado pouco convincente | Média | Médio | Interface única e troca por loops |
| R7 | KTX2 sem ferramenta neste ambiente | Alta | Baixo | WebP provisório; conversão no PC do dono |

## 13. TODO de validação no PC do dono

- [ ] Confirmar GPU e driver (`chrome://gpu`), resolução, taxa do monitor e que o renderer inicia em WebGPU, e não no fallback.
- [ ] Medir tempo de GPU em 1080p por efeito: SSR, planar, GTAO, TRAA, bloom, motion blur, CSM com 3 cascatas.
- [ ] Comparar SSR e planar na mesma cena molhada, com o carro girando.
- [ ] Medir o pior quadro em 5 minutos, com fumaça e troca de trecho, e não só a média.
- [ ] Repetir com `forceWebGL: true` para saber o custo do fallback.
- [ ] Ouvir o motor sintetizado e decidir entre síntese e loops.
- [ ] Gerar KTX2 (KTX-Software ou `ktx2-encoder`) com o carro CC-BY escolhido.

## 14. Fontes

| Id | Fonte | Data | Confiança |
|---|---|---|---|
| F0 | [registry.npmjs.org](https://registry.npmjs.org), via `npm view` e `npm pack` | datas na seção 2 | Alta |
| F1 | [typescript-eslint #10940](https://github.com/typescript-eslint/typescript-eslint/issues/10940) e [#13457](https://github.com/typescript-eslint/typescript-eslint/issues/13457) | 2026-12-24 | Alta |
| F2 | [typescript-eslint #12518](https://github.com/typescript-eslint/typescript-eslint/issues/12518) | 2026-07-08 | Alta |
| F3 | [Manual do WebGPURenderer, r188](https://raw.githubusercontent.com/mrdoob/three.js/r188/manual/pages/webgpurenderer.html) | sem data; tag r188 | Alta |
| F4 | [Babylon.js, SSR Rendering Pipeline](https://doc.babylonjs.com/features/featuresDeepDive/postProcesses/SSRRenderingPipeline) [Resumo] | sem data | Média |
| F5 | [Three.js, Migration Guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) e [release r188](https://github.com/mrdoob/three.js/releases/tag/r188) | guia sem data; r188 de 2026-12-21 | Alta |
| F6 | [gpuweb, Implementation Status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) | 2026-10-02 | Alta |
| F7 | [@mdn/browser-compat-data 8.1.14](https://www.npmjs.com/package/@mdn/browser-compat-data) | 2026-12-17 | Alta |
| F8 | [three.js #30560](https://github.com/mrdoob/three.js/issues/30560) | aberta em 2025-02-19; relato de 2026-09-15 | Alta |
| F9 | [brycejmurrin/f1-game, PR #228](https://github.com/brycejmurrin/f1-game/pull/228) (lido em parte) | 2026-09-22 | Média: um projeto, macOS |
| F10 | [three.js #35315](https://github.com/mrdoob/three.js/issues/35315) | 2026-11-02 | Alta |
| F11 | Código do three 0.188.0 e exemplos [SSR estocástico](https://raw.githubusercontent.com/mrdoob/three.js/r188/examples/webgpu_postprocessing_ssr_stochastic.html) e [reflexão com rugosidade](https://raw.githubusercontent.com/mrdoob/three.js/r188/examples/webgpu_reflection_roughness.html) | 2026-12-21 | Alta |
| F12 | [three.js, PR #35966](https://github.com/mrdoob/three.js/pull/35966) | 2026-12-14 | Média: sem unidade |
| F13 | [Rapier, CHANGELOG](https://raw.githubusercontent.com/dimforge/rapier/master/CHANGELOG.md) (v0.35.0) | 2026-08-08 | Alta |
| F14 | README de `@dimforge/rapier3d-deterministic-compat` 0.21.0; [doc de determinismo](https://rapier.rs/docs/user_guides/javascript/determinism) [Resumo] | 2026-09-25 | Alta |
| F15 | MDN: [crossOriginIsolated](https://developer.mozilla.org/en-US/docs/Web/API/Window/crossOriginIsolated) e [SharedArrayBuffer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/SharedArrayBuffer), lidas no repositório mdn/content. GitHub Pages: [discussão #13309](https://github.com/orgs/community/discussions/13309) [Resumo] | sem data | Alta / Média |
| F16 | MDN: [Using AudioWorklet](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API/Using_AudioWorklet), lida no repositório mdn/content | sem data | Alta |
| F17 | [The Sounds of Racer](https://web.dev/case-studies/racer-sound) [Resumo] | sem data | Média |
| F18 | [SpudzzDev/en](https://github.com/SpudzzDev/en) | sem data | Média |
| F19 | [KHR_texture_basisu](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_texture_basisu) [Resumo] | sem data | Média |
| F20 | [KTX Artist Guide](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXArtistGuide.md) | sem data | Alta |
| F21 | [meshoptimizer, README JS](https://raw.githubusercontent.com/zeux/meshoptimizer/master/js/README.md) | sem data | Alta |
| F22 | [ECMA-262, rascunho](https://raw.githubusercontent.com/tc39/ecma262/main/spec.html), seções Math | sem data | Alta |
| F23 | MDN: [Math](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Math), lida no repositório mdn/content | sem data | Alta |

Domínios bloqueados, não abertos: threejs.org, discourse.threejs.org, web.dev, developer.chrome.com, rapier.rs, doc.babylonjs.com e dev.to.
