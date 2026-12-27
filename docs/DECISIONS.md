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
| 010 | LSD base com 60% de bloqueio em tração e 40% em freio-motor | Concilia D1 (1,5 via) e D2 (LSD de 2 vias 60/40) | 1 via; 2 vias simétrico | Calibrada em 2026-12-27: agora 60/42, ver 101 |
| 011 | Toe definido por roda | Fontes misturam por roda e por eixo | Toe total | Proposta |
| 012 | Ackermann base de 40%, sem reverso | Fontes divergem; reverso é nervoso para iniciante | Reverso | Proposta |
| 013 | Preact nos menus; DOM puro no HUD; canvas na telemetria | Menor custo e fora do laço da simulação | React, Solid | Proposta |
| 014 | TypeScript 6.0.3 | `typescript-eslint` ainda não aceita a versão 7 | 7.1.2 | Proposta |
| 015 | Motor sintetizado em AudioWorklet; pneu e ambiente por amostras | Não achamos gravação CC0 em rotações fixas | Só amostras | Proposta |
| 016 | Replay grava estados, não ressimula | `Math.sin` difere entre navegadores | Gravar só entradas | Proposta |
| 017 | Começar com o CarConcept, com o carro trocável por configuração | Destrava o trabalho sem depender de download manual | Esperar um modelo do Sketchfab | Aceita pelo dono no Gate 1 |
| 018 | Licenças NC aceitas | O dono confirmou uso local, sem comercializar. Publicar exigiria rever todo asset NC | Só CC0 e CC-BY | Aceita pelo dono |
| 019 | Medição de FPS adiada | O dono pediu registrar como TODO | Bloquear o Gate 1 | Aceita pelo dono |
| 020 | Playwright 1.63.0 | Compatível com o Chromium do ambiente | 1.66.1 | Proposta |
| 021 | Contrato: `gear` absoluto no `DriverInput`; pedido de troca fica em `RawControls`, que é o comando antes das ajudas | As assistências decidem a marcha; a simulação só obedece | `gearRequest` na simulação | Em vigor |
| 022 | Contrato: relatório das ajudas (`AssistReport`) separado do `CarSnapshot` | A simulação não conhece assistências | Campo `assist` no snapshot | Em vigor |
| 023 | Contrato: `SetupParams` só com parâmetros que a física usa | Evita controle sem efeito. Toe, pressão, altura e marchas entram na Fase 2 | Campos reservados | Em vigor |
| 024 | Suavização da entrada virou ajuda separada, com chave própria | O briefing pede que ela seja visível e desligável | Embutir no contraesterço | Em vigor |
| 025 | Tecla contrária ao drift: toque corrige, segurar troca de lado | Com ganho único, ou a troca demorava 3 s ou o piloto caía a 5° | Ganho único de 18°/s ou 60°/s | Em vigor; sensação no Gate 2 |
| 026 | Cenário, céu e sons por código na Fase 1 | Download do ambientCG bloqueado na rede; licença do Poly Haven não conferida | Baixar de espelhos | Em vigor |
| 027 | Som com osciladores e filtros do Web Audio, sem AudioWorklet | Suficiente para a fatia vertical. Revisa a 015 até a Fase 2 | AudioWorklet | Provisória |
| 028 | Trocar o CarConcept pelo "JDM style Drift Car" (SpatialNeglect), que o dono vai baixar | Cupê JDM combina com o tema e com a física de motor dianteiro e tração traseira. Revisa a 017 | Cupê por código; RX-7 (wallon) como reserva | Aceita pelo dono; **no jogo desde 2026-12-25**, na versão USDZ |
| 029 | Usar o USDZ de 10 MB na demo; versão com texturas melhores vira TODO-E13 | O glTF tem 309 MB e o dono está no celular | Esperar o arquivo grande | Aceita pelo dono |
| 030 | Motor sintetizado como 6 em linha com turbo, em trechos calculados por explosão. Revisa a 027 | O dono pediu som de motor japonês; não há gravação livre | Mods de jogos (proibidos); pacotes pagos | Em vigor; timbre só o dono valida |
| 031 | O turbo existe só no som; a potência não tem atraso | Atraso de turbo muda a física e a aula de setup: exige aprovação | Simular o turbo já | Revista pela 096 |
| 032 | Botões de toque, layout de celular e câmera que abre em pé | O dono pediu para testar no iOS, e o jogo só aceitava teclado e gamepad. Não é app mobile: esse continua fora do escopo | Só o vídeo | Em vigor; sensação só o dono valida |
| 033 | Teste no iOS por artifact privado, com `npm run build:artifact` | Só o dono abre. O GitHub Pages seria público | GitHub Pages | Em vigor |
| 034 | No artifact, o carro vai como texto em JSON (3,6 MB em vez de 2,7 MB) | O visualizador recusa `.glb` (erro 415) | Embutir no JavaScript | Em vigor só nesse build |
| 035 | Motor e batidas com gravações reais do Freesound (CC0 e CC BY 4.0). Revisa a 030 | O dono achou o motor sintetizado fino e artificial e pediu gravação real gratuita | Melhorar a síntese | Em vigor; timbre só o dono valida |
| 036 | Contrato: `CarSnapshot.body` (`BodyContact`) com batidas e raspão, só leitura | O som precisa saber quando e com que força o carro bate. Não altera a física | Eventos do Rapier | Em vigor |
| 037 | Testes do som passaram do Vitest para o navegador (`e2e/sound.spec.ts`) | Os trechos agora são um MP3, que só o navegador decodifica. As verificações são as mesmas, com uma nova sobre graves | Decodificar no Node com outra dependência | Em vigor |
| 038 | Contrato: `SetupParams` completo (toe, pressão, altura e marchas) e `SetupDoc` versão 2, com migração da versão 1 | Fecha a lista do briefing. Revisa a 023: a interface só mostra o controle quando houver física e teste causal | Um esquema novo sem migração | Em vigor |
| 039 | Contratos da Fase 2: `telemetry.ts`, `modes.ts`, e em `world.ts` eixo da pista, curvas e clima | Deixa física, mundo, escola e interface trabalharem ao mesmo tempo | Cada frente define o seu | Em vigor |
| 040 | Fase 2 em duas levas: A1, A2 e A4 em paralelo com o áudio (líder); depois A3 | O Laboratório precisa das faixas da A1 e dos dados da A4 para não nascer com dados falsos | Cinco frentes de uma vez | Em vigor |
| 041 | "Mal ajustado" com molas 110/35 e barras 800/0, em vez de só barras 700/0 | Medido: com 700/0 o carro mal piorava (1,2× o subesterço); assim dobra (2,05×) e o piloto falha 6 de 6 | Manter o documento | Em vigor |
| 042 | Atrito no molhado por composto: 0,62 / 0,57 / 0,48 | Tabela do discovery; valores são hipótese. Substitui o 0,80 / 0,74 da especificação | Manter a especificação | Em vigor; o pneu de rua ganhou fonte em 2026-12-27 (100), os outros dois seguem hipótese |
| 043 | Cáster, toe, camber traseiro até −2° e pressão de 23 a 34 psi na frente ou 23 a 38 atrás: a interface diz que o efeito é pequeno | Os testes medem a direção, mas o jogador dificilmente sente | Exagerar o efeito | Em vigor |
| 044 | Escola (A4) integrada antes de Mundo, Áudio e Laboratório | Só acrescenta arquivos, e o Laboratório usa os dados dela. O que depende do circuito é testado de novo depois da A2 | Esperar a ordem original | Em vigor |
| 045 | Lição 8: 30 s no círculo, com 15 s ou mais de drift bom e 50% acima do carro mal ajustado | Medido: com o Mal ajustado o piloto mal completa voltas, e a variação do ângulo não separava os carros | "3 voltas e desvio do ângulo", do discovery | Em vigor; validar no playtest |
| 046 | A3 também recebe `src/app/`, `src/input/` e `e2e/` enquanto trabalha; o líder não mexe nelas nesse período | Tela sem ligação com o jogo não pode ser testada de verdade | Líder liga tudo depois | Encerrada: A3 integrada |
| 047 | O modelo visual segue altura e distribuição de peso do ajuste (`GameView.fit`) | Sem isso as rodas flutuavam até 30 mm e a carroceria saía do lugar | Modelo fixo | Em vigor |
| 048 | Teste de custo por quadro usa a mediana de 9 leituras | Uma leitura única falhou 1 vez por ruído do Node; o limite não mudou, e o teste ainda reprova alocação real (3.264 bytes contra 200) | Aumentar o limite | Em vigor |
| 049 | Pneu com gravação real (canto no seco, água no molhado) no lugar do ruído sintético | Timbre real; volume calibrado para o motor seguir dominante no alto-falante do celular (34,9% da energia em 1–2 kHz no drift seco; com o pneu alto eram 49%) | Manter sintetizado | Em vigor; falta o dono ouvir |
| 050 | Com o celular em pé, a câmera se afasta até 45% conforme o carro fica de lado | O carro saía da tela no drift | Reduzir o painel | Em vigor |
| 051 | O crédito do som na tela usa o número da gravação e o autor, sem o título | O título cita marca real. A licença exige autor, licença e modificações; o título completo fica em `ASSETS_LICENSES.md` | Mostrar o título | Em vigor |
| 052 | A ré do câmbio automático só entra abaixo de 1,2 m/s de velocidade total | Com o carro de costas, a velocidade para a frente é quase zero: a ré entrava a 38 km/h, a tecla de freio acelerava e a rodada não contava | Olhar só a velocidade para a frente | Em vigor |
| 053 | No molhado, "Aderência traseira" do Básico tem texto próprio | O pneu que mais gruda no seco é o pior na água; medido em `tests/lab.test.ts` | Mudar as posições conforme o clima | Em vigor |
| 054 | Com o menu aberto e sem replay, a cena é desenhada 10 vezes por segundo | O carro está parado e a placa trabalhava à toa | Parar de desenhar | Em vigor |
| 055 | As faixas de dentro das curvas são pintadas na pista na lição 7 e no Desafio | A lição cobrava uma faixa que ninguém via. A pintura usa a mesma conta da regra | Tirar a faixa do critério | Em vigor |
| 056 | No Treino Livre e no Pátio, toda volta para o mesmo lado perde valor, de qualquer tamanho | Um círculo de 71 m rendia pontos sem limite com duas teclas presas | Aumentar o raio da regra antiga | Em vigor |
| 057 | O controle vibra a partir da física: motor leve = traseira escorregando; pesado = batida, raspão e frente escorregando; gatilhos (só onde o navegador deixa) = roda patinando e ABS. Força em Opções, de 0 a 100% | O dono pediu. Vibrar por animação enganaria quem está aprendendo | Vibração fixa por evento | Em vigor |
| 058 | No menu, o controle leva o foco ao item mais próximo na direção apertada | Usa os mesmos botões do teclado e do mouse, sem lista à parte para manter | Ordem fixa por tela | Em vigor |
| 059 | Motor em giro baixo refeito: marcha lenta gravada em 900 e 1.300 rpm, e timbre igualado ao do giro médio. Completa a 035 | O dono achou o giro baixo esquisito. Medido: entre 2.100 e 2.900 rpm o som perdia 6,4 dB com o giro subindo, e o trecho de 1.250 rpm repetia 2 ciclos. Agora a maior queda é de 0,5 dB | Outra gravação; voltar à síntese | Em vigor; falta o dono ouvir |
| 060 | Demonstrações da Escola refeitas: cones do oito de 30 para 46 m; a da lição 6 mostra cada jeito uma vez (`demoCheck`); largadas das lições 4 e 6 sem cones no caminho | O dono achou a do oito errada, e estava: o carro faz voltas de 14 a 21 m e, com cones a 30 m, girava ao lado deles. Os testes só olhavam o critério. Agora também conferem o contorno, os cones derrubados e se acerta de primeira. O critério da prática não mudou |
| 061 | Carro gerado do GLB original, com texturas de 1024 px nas peças vistas de perto e 512 nas outras. Revisa a 029 | O GLB chegou ao PC do dono; a geometria é a mesma do USDZ, o ganho está nas texturas | Manter 4096 px (memória de vídeo demais para celular) | Em vigor |
| 062 | A marcha automática não reduz com a traseira patinando, nem até 1,5 s depois de subir sem o freio | No Intermediário no molhado a marcha ia e voltava em 24 de 72 arrancadas | Aumentar o intervalo mínimo entre trocas | Em vigor |
| 063 | Metro com a carroceria raspando (acima de 1 m/s) não paga ponto | Apoiar no muro rendia igual a passar limpo | Derrubar o combo | Em vigor |
| 064 | Perfis do painel: Imersivo, Padrão e Telemetria. O de fábrica é Telemetria | Nada some sem o jogador escolher, e as lições contam com o painel inteiro | Padrão de fábrica | Em vigor; o dono pode trocar |
| 065 | "Boa faixa" virou "Ângulo bom" | Fala só do ângulo, não da manobra | Manter o texto | Em vigor |
| 066 | Sem causa clara, o treinador mostra a maior sequência entre 20° e 45° da tentativa e a próxima meta | Dar um próximo passo sem inventar causa | Meta somando várias tentativas | Em vigor |
| 067 | Câmera que antecipa a curva vem desligada, com intensidade em Opções | O dono compara antes de decidir | Ligar de fábrica | Em vigor; falta o dono comparar |
| 068 | A carroceria inclina na tela 2,5 vezes o que a física manda, no máximo 2,5° a mais; vem ligada | A inclinação real (até 1,7°) quase não se vê. Rodas e trajetória não mudam | Amolecer a suspensão | Em vigor; falta o dono comparar |
| 069 | Troca de lado usa os limites do Desafio (20°, 0,7 s, 15 m) no Treino Livre e no replay | Uma regra só para o jogador aprender | Tolerância de 0,6 a 1,0 s do relatório | Em vigor |
| 070 | Nota por curva no replay usa os pesos da nota do Desafio | Explica a mesma nota por partes | Pesos do relatório | Em vigor |
| 071 | As cinco marcas numeradas ficam só na lição 7, na primeira curva, e não mudam o critério | Ensinar a ordem sem tornar a lição mais difícil | Cobrar as cinco para concluir | Em vigor |
| 072 | O medidor ganhou uma quinta medição, no Farol molhado, dirigindo a uns 30 km/h | É a cena mais pesada e nunca foi medida | Medir em drift (o piloto bate) | Em vigor; falta o dono rodar |
| 073 | Fumaça e borrifo seguem a carga e a direção da roda, e ficam mais transparentes entre a câmera e a traseira | A traseira sumia no efeito | Menos partículas | Em vigor; falta o dono conferir |
| 074 | Faíscas no raspão e na batida; o ponto é calculado pela parede mais próxima, só no desenho | A física não precisa mudar, e o replay já funciona | Gravar o ponto de contato na telemetria | Em vigor |
| 075 | Empurrão de câmera nas batidas existe e vem desligado | Direção de arte, seção 5 | Ligado de fábrica | Em vigor |
| 076 | O pneu canta mais forte por 0,35 s quando um eixo começa a escorregar | Marcar o começo da perda de aderência | Outra gravação | Em vigor; falta o dono ouvir |
| 077 | Rua, calçada e terra do Farol recebem sombra, com teste que confere todo piso | Era defeito: o carro parecia flutuar no circuito | Só reforçar o retângulo escuro | Em vigor; falta o dono ver |
| 078 | O medidor faz três medidas por configuração, com p95, e leva cerca de 4 minutos | A diferença entre as três mostra a margem de erro | Uma medida de 9 s | Em vigor |
| 079 | O sol fica a 13,8° | Mais baixo, alongaria as sombras e escureceria mais as ruas | 8 a 12°, da direção de arte | Em vigor |
| 080 | No seco, a rua na sombra é iluminada pelo céu, não pela exposição | Mais exposição estouraria o que está ao sol | Subir a exposição; tirar a sombra | Em vigor |
| 081 | AgX com saturação 1,18 continua | O ACES tem mais contraste, mas escurece as ruas na sombra | ACES, com e sem saturação | Em vigor |
| 082 | No Alto, o halo das lâmpadas aparece só no reflexo | O bloom já faz esse brilho na imagem; os dois somavam | Baixar os dois | Em vigor |
| 083 | No molhado, a umidade tem máscara própria, separada das poças | Com uma só, o asfalto comum refletia quase como poça | Só baixar o reflexo | Em vigor |
| 084 | A sombra das rodas usa as rodas simples do reflexo | Esterçam e sobem com as de verdade, por 4 desenhos | Manter rodas fixas no contorno | Em vigor |
| 085 | A área da sombra anda em texels inteiros, vista da luz | Um passo fixo em metros faz a borda tremer | Passo de 2 m | Em vigor |
| 086 | A penumbra cresce com a distância só no Alto | O PC do dono tem folga; Médio e Baixo servem a placas mais fracas | Borda igual em toda parte; nos três presets | Em vigor |
| 087 | A tela de simplificações diz que as poças são só visuais | Bem visíveis, elas sugerem perda de aderência que o jogo não simula | Mudar a aderência nas poças | Em vigor |
| 088 | O Farol tem quatro trechos com paleta, luz e marco próprios, definidos pela distância da largada | Quadras vizinhas eram iguais. As divisas caem em retas, e posição e colisão não mudam | Sortear por prédio; refazer a volta | Em vigor; falta o dono ver |
| 089 | A cena anterior fica guardada na troca de área ou clima, menos no celular | Voltar a ela recompila 14 a 17 materiais, e não 54 a 63. Custa memória de vídeo: duas cenas em vez de uma | Guardar as quatro cenas; não guardar nenhuma | Em vigor; falta medir no PC do dono |
| 090 | Névoa mais próxima: 80 a 900 m no seco, 30 a 500 m no molhado | Separa os planos sem apagar o farol nem as setas | Alcance mais curto; volumetria | Em vigor |
| 091 | Desfoque de movimento só no replay da última tentativa, desligado de fábrica | Direção de arte, seção 5. Calculado pela profundidade, sem custo ao dirigir | Vetores de velocidade; ligar ao dirigir | Em vigor |
| 092 | Comandos na tela (conforme o perfil, sempre, nunca) e FPS são opções à parte do perfil do painel | O dono sentiu falta dos dois. O FPS mostra a média e o 1% low dos últimos 5 s, no bloco de velocidade, que existe em todos os perfis | Um quarto perfil; FPS em bloco próprio (cobria o ângulo no celular) | Em vigor |
| 093 | Fumaça e sombra têm nível próprio nas Opções; no automático, a fumaça do celular é a baixa | O dono viu a fumaça pesar no celular. O custo é a área pintada em camadas; Média e Baixa usam menos partículas, menores e mais densas, e a Baixa dispensa o ruído | Só baixar a qualidade geral, que também tira nitidez e cenário | Em vigor; falta o dono testar no celular |
| 094 | A garagem 3D usa a própria cena do jogo, com o carro parado na largada e o ajuste da tela | Não há segunda cena para carregar nem compilar, e o carro é o mesmo que se dirige. A simulação não é tocada: a pose sai das fórmulas da física (`src/sim/rest.ts`) | Cena de estúdio separada; prévia em um segundo canvas | Em vigor; falta o dono testar |
| 095 | A peça do ajuste brilha por cima da lataria. Câmbio, cardã, diferencial, semieixos e barras são formas simples, com aviso | O modelo tem motor, amortecedores, rodas e freios, mas não essas peças | Tornar a lataria transparente (recompila os materiais do carro); não mostrar o que falta | Em vigor |
| 096 | Turbo na física em três tamanhos: Original, Médio e Grande. O carro de fábrica fica no Original, com a força imediata. Revisa a 031 | O dono pediu. Com qualquer atraso, o piloto de teste se afastou de 1% a 11% da condução aprovada, sem padrão com o tamanho; o limite é 5% | Médio de fábrica; escolher números que passassem no teste por sorte | Em vigor; o dono manteve o Original de fábrica em 2026-12-27. Falta dirigir com o Médio e o Grande |
| 097 | Contrato: `SetupParams.turbo`, `CarSnapshot.boost` e `SetupDoc` versão 3. Ajustes das versões 1 e 2 abrem com o turbo Original | Quem já tem ajuste salvo dirige o mesmo carro. O som passa a ler a pressão da física, também no replay | Pressão calculada em dobro, no som e na física | Em vigor |
| 098 | Lição 9, com turbo grande e 340 cv: encher 2 vezes em reta e fazer 3 drifts entrando com 60% de pressão ou mais | O item do backlog pedia uma aula. O que se aprende é pisar antes de precisar da força | Só uma pergunta na lição 8 | Em vigor; validar no playtest |
| 100 | Pneu calibrado com medidas publicadas: a pressão quase não muda o atrito, mas atrasa a resposta em carro leve; mais carga atrasa o pico. O atrito dos compostos não mudou | Medidas da Goodyear em máquina contrariam o modelo antigo, em que encher tirava até 7% do atrito e deixava o pneu mais rígido. Com o composto 1, o modelo chega perto do carro de Stanford que faz drift sozinho (`PHYSICS_SPEC.md`, 3.1 e 7.1) | Manter o ponto ótimo em 28 psi; Magic Formula completa, com coeficientes que ninguém publica para estes pneus | Em vigor; aprovado pelo dono em 2026-12-27 |
| 101 | LSD com 60% acelerando, 42% no freio-motor e 50 N·m de pré-carga; diferencial aberto com 9% do torque + 5 N·m | Rampas de 40° e 50° na tabela da Drexler, pré-carga de carro de rua e razão de 1,2 no aberto (`PHYSICS_SPEC.md`, 5.1) | Manter 60/40, 60 N·m e aberto sem atrito | Em vigor; aprovado pelo dono em 2026-12-27 |
| 102 | As demonstrações das lições planejam o caminho longe de cones e muros. A demonstração da lição 9 termina com 1 drift bom, em vez de 2 | Os pilotos dependiam dos números antigos: o da lição 7 passava em 7 de 35 variações pequenas de aderência, e agora em 96 de 125. O piloto do teste de comparação no navegador tinha o mesmo defeito (6 de 32) e agora fecha 31 de 32, com a física nova ou a antiga. O que se pede ao jogador não mudou | Reajustar os números só para esta física | Em vigor |

## Suposições em vigor
Chrome no Windows; dono iniciante em drift; física realista com assistências ligadas; orçamento zero para assets.
