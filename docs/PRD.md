# PRD: jogo de drift com laboratório de setup

Status: **proposta do Gate 1, aguardando aprovação**. Data: 2026-12-25.
Nome de trabalho: *Porto Jaçuí Drift* (cidade fictícia; nome a aprovar).

## 1. Proposta
O jogador muda o setup do carro, sente a diferença ao dirigir e entende por que ela aconteceu.

Ciclo: **ajustar → dirigir → ver a telemetria → receber uma explicação → comparar com o setup anterior → ajustar de novo**.

Prioridade em conflitos: física correta, aprendizado claro, sensação de dirigir, gráficos, quantidade de conteúdo.

## 2. Jogador e contexto
| Item | Valor | Origem |
|---|---|---|
| Computador | "RTX 4060s", Ryzen 7, 32 GB de RAM (modelo exato da GPU a confirmar) | Resposta do dono |
| Controle principal | Teclado; gamepad também funciona | Resposta do dono |
| Uso | Só local, sem comercializar | Resposta do dono |
| Carro | Modelo realista; licenças NC aceitas | Resposta do dono |
| Navegador | Chrome desktop | Suposição |
| Experiência | Iniciante | Suposição |
| Realismo | Física realista com assistências ligadas | Suposição |
| Orçamento de assets | Zero | Suposição |

## 3. Escopo da versão 1
- 1 cupê de tração traseira.
- 2 áreas: **Pátio da Salina** (skidpad e cones) e **Volta do Farol Velho** (circuito urbano costeiro curto).
- 2 climas: seco ao entardecer e molhado à noite.
- 3 modos: Escola de Drift, Treino Livre e Desafio de Pontuação.
- Laboratório de setup, telemetria, replay de 30 s, treinador por regras e comparação A/B.
- Câmeras de perseguição, capô e aérea.

Fora do escopo: a lista da seção 3 do briefing. Ideias extras vão para `BACKLOG.md`.

## 4. Jornadas
1. **Primeira vez:** aviso de segurança → escolha do controle → pátio → lição 1. Meta: dirigir em até 60 s depois de carregar.
2. **Aprender:** lição → demonstração → prática → critério → feedback com o instante do erro → próxima lição.
3. **Entender o setup:** Laboratório → mudar **um** parâmetro → mesmo trecho → A/B com fantasma e telemetria → explicação → manter ou desfazer.
4. **Desafio:** circuito → pontuação por ângulo, velocidade, linha e transições → onde melhorar.

Mapa de telas e wireframes: `discovery/ux.md`, seções 6 e 9.

## 5. Requisitos
### Direção
| ID | Requisito | Aceite |
|---|---|---|
| D1 | Drift sustentado no teclado | Piloto só com teclas liga/desliga mantém 20° a 45° por 10 s |
| D2 | Recuperar sem assistência | Teste provoca drift com freio de mão e volta a menos de 4° sem rodar |
| D3 | Três presets de assistência, cada item desligável | Menu mostra o estado; ícone acende quando uma ajuda age |
| D4 | Teclas remapeáveis; gamepad padrão | E2E de remapeamento; checagem manual com gamepad |
| D5 | Volta rápida ao ponto anterior | Tecla `R`, menos de 1 s |

### Setup
| ID | Requisito | Aceite |
|---|---|---|
| S1 | Todos os parâmetros da seção 6 do briefing | Um teste causal por parâmetro, com 3 degraus ou mais |
| S2 | Modo Básico com 5 controles: potência, aderência traseira, ângulo de esterço, equilíbrio (barras) e firmeza (molas) | Mostra quais parâmetros reais mudaram |
| S3 | Modo Avançado com todos os controles | Explicação, diagrama, "o que você vai sentir", custo e faixa recomendada em todos |
| S4 | Comparação A/B no mesmo trecho | Fantasma, curvas por posição e diferença dos resultados. Só conclui com 3 tentativas ou mais por lado e as mesmas ajudas |
| S5 | Aviso de assistência interferindo | O Laboratório mede quanto a ajuda atuou e avisa acima do limite |
| S6 | 6 presets, incluindo Mal ajustado | Mal ajustado piora o teste do piloto de forma mensurável |
| S7 | Salvar, exportar e importar JSON | Validado, versionado e limitado às faixas |

### Ensino
| ID | Requisito | Aceite |
|---|---|---|
| E1 | 8 lições com objetivo, demonstração, prática, critério e feedback | Critérios numéricos em `discovery/setup-and-teaching.md`, 6.3 |
| E2 | Treinador por regras, sem IA generativa | Cada mensagem aponta instante e dados; sem evidência, diz que não identificou a causa |
| E3 | Efeitos simplificados marcados na interface | Selo "simplificado" ligado à lista de `PHYSICS_SPEC.md` |
| E4 | Aviso de segurança no início | Bloqueia o primeiro acesso até ser lido |

### Pontuação
`pontos = 10 × A × V × L × C × G × ds` (ângulo, velocidade, linha, combo, anti-zerinho, metros de progresso). Sem progresso não há ponto. Rodar ou bater encerra o combo. Detalhes em `discovery/ux.md`, seção 7. Usa só dados da física.

### Produto
| ID | Requisito | Aceite |
|---|---|---|
| P1 | 60 FPS em 1080p no preset recomendado; 1% low acima de 45 | Medição no PC do dono |
| P2 | Até 25 MB para começar a dirigir | Soma transferida medida no E2E |
| P3 | Acessibilidade | Reduzir tremor, blur e flashes; informação nunca só por cor |
| P4 | Sem erros no console; build, typecheck, lint e testes passam | CI local por script |

## 6. Goals e situação hoje
| Goal | Evidência do discovery | O que falta |
|---|---|---|
| G1 setup real | Potência, diferencial, aderência traseira e batente mudaram o resultado na direção esperada (spike 1) | Todos os outros parâmetros |
| G2 ensina drift | Lições e critérios escritos | Playtest com o dono |
| G3 explica o setup | Textos prontos para todos os parâmetros | Implementar e revisar com o dono |
| G4 gostoso de dirigir | Piloto de teclado sustenta o drift | Nota do dono |
| G5 desempenho | Nada medido em GPU real | Medição do dono |
| G6 identidade | Proposta em `ART_DIRECTION.md` | Aprovação no Gate 1 |
| G7 abre rápido | Carro em 2,44 MB; three e física com ~2 MB comprimidos no spike | Medir o jogo real |
