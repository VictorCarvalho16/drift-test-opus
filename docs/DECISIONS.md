# Decisões

Formato: decisão, motivo, alternativas. Mudança de contrato também entra aqui.

| # | Decisão | Motivo | Alternativas descartadas | Estado |
|---|---|---|---|---|
| 001 | Three.js 0.188 com `WebGPURenderer` e fallback WebGL 2 | Um código para os dois; os efeitos prontos só existem nele. A cena do spike rodou nos dois | Babylon.js (bom, mas bundle maior); `WebGLRenderer` (perdeu SSR e GTAO no r188) | Provisória até medir em GPU real |
| 002 | Rapier só para chassi, raycast e batidas, build `deterministic-compat` | O controlador de veículo pronto não tem giro livre de roda nem slip | Controlador do Rapier; solver 100% próprio | Proposta |
| 003 | Pneu próprio em Magic Formula com slip combinado vetorial | Poucos parâmetros legíveis; o spike sustentou o drift | TMeasy (plano B); PAC2002 completa | Proposta |
| 004 | 240 Hz, 4 substeps, rodas semi-implícitas | 120 Hz explícito oscila com o pneu aderindo | 120 Hz | Proposta |
| 005 | Física na main thread | Cerca de 29 µs por passo no container | Web Worker | Proposta |
| 006 | No teclado, a tecla pede taxa do ângulo de drift; solta, segura o ângulo | Única lei testada que manteve 100% do tempo entre 20° e 45° | Tecla = ângulo de roda; tecla = deslize dianteiro (oscilaram entre 0° e 60°) | Proposta; sensação só no playtest |
| 007 | Níveis de assistência ligam itens inteiros, sem mistura percentual | Mistura de 30% a 80% foi pior que a total no spike. **Diverge do D5**, que sugeriu níveis por ganho | Ganho contínuo | Proposta |
| 008 | Controle de giro da traseira faz parte da assistência de iniciante | Manter 20° a 40° pede só 45 a 121 cv na roda; tecla a 100% faz rodar | Só contraesterço | Proposta |
| 009 | Testes causais do setup rodam com assistências **desligadas** | Com ajuda total, trocar diferencial, batente ou camber não mudou o resultado do piloto | Testar com assistência | Proposta |
| 010 | LSD base com 60% de bloqueio em tração e 40% em freio-motor | Concilia D1 (1,5 via) e D2 (LSD de 2 vias 60/40) | 1 via; 2 vias simétrico | Hipótese a calibrar |
| 011 | Toe definido por roda | Fontes misturam por roda e por eixo | Toe total | Proposta |
| 012 | Ackermann base de 40%, sem reverso | Fontes divergem; reverso é nervoso para iniciante | Reverso | Proposta |
| 013 | Preact nos menus; DOM puro no HUD; canvas na telemetria | Menor custo e fora do laço da simulação | React, Solid | Proposta |
| 014 | TypeScript 6.0.3 | `typescript-eslint` ainda não aceita a versão 7 | 7.1.2 | Proposta |
| 015 | Motor sintetizado em AudioWorklet; pneu e ambiente por amostras | Não achamos gravação CC0 em rotações fixas | Só amostras | Proposta |
| 016 | Replay grava estados, não ressimula | `Math.sin` difere entre navegadores | Gravar só entradas | Proposta |
| 017 | Começar com o CarConcept, com o carro trocável por configuração | Destrava o trabalho sem depender de download manual | Esperar um modelo do Sketchfab | **Decisão do dono no Gate 1** |
| 018 | Licenças NC aceitas | O dono confirmou uso local, sem comercializar. Publicar exigiria rever todo asset NC | Só CC0 e CC-BY | Aceita pelo dono |
| 019 | Medição de FPS adiada | O dono pediu registrar como TODO | Bloquear o Gate 1 | Aceita pelo dono |
| 020 | Playwright 1.63.0 | Compatível com o Chromium do ambiente | 1.66.1 | Proposta |

## Suposições em vigor
Chrome no Windows; dono iniciante em drift; física realista com assistências ligadas; orçamento zero para assets.
