# Requisitos do relatório de gameplay

Registrado em 2026-12-26. Estado: **lotes 1 e 2 testados pelo dono; lote 3 implementado, à espera do teste dele**. É a entrada da tarefa 3.1 do [plano](PLAN.md).

**Origem:** relatório crítico feito sobre uma gravação de 2min15s, em treino livre, no seco e no molhado. Quem o escreveu não teve acesso ao código, aos controles, à Escola nem ao Desafio. Aqui cada item foi confrontado com o código. A gravação não foi vista: os tempos citados vêm do relatório.

**Resultado:** 1 defeito confirmado, 13 itens que já existem em parte, 2 quase prontos e 1 novo.

## Verificações
Medidas em simulação, com scripts temporários que não ficaram no repositório.

| O quê | Resultado |
|---|---|
| Marcha 1ª→2ª→1ª→2ª em menos de 3 s | Intermediário no molhado: 24 de 72 arrancadas. Intermediário no seco e Iniciante nos dois pisos: 0 de 72 em cada |
| Inclinação da carroceria, no Intermediário | Máximo de 1,7° de lado (curva em S, seco) e 1,1° para a frente (frenagem, seco). No molhado, 0,9° e 0,6° |
| Barra de carregamento | Desenho fixo em CSS, sem ligação com o progresso |
| Raspão na pontuação | A nota lê só a contagem de batidas (`body.hits`); `body.scrape` não é usado |

**Como repetir o teste da marcha:** ajuste Equilibrado, área plana, 7 s de acelerador cheio, partindo de 0 e de 4 m/s. Um toque no volante começa em 0,3, 0,8, 1,4 ou 2 s e dura 0,3, 0,6 ou 1 s; depois vem uma correção contrária de 0, 0,3 ou 0,6 s.

## Requisitos
Prioridade: **1** primeiro lote, **2** segundo, **3** terceiro, **—** fora desta fase.

### PJ-01. Troca de marcha no molhado (1) — defeito confirmado
- **Hoje:** acima de 10° de ângulo, a 1ª sobe pelo giro do motor, mesmo com a roda patinando. Abaixo de 10°, a 2ª desce pela velocidade do carro, se ela for menor que cerca de 27 km/h. Cruzar os 10° em baixa velocidade faz a marcha ir e voltar. Já há um intervalo mínimo de 0,6 s ([assists.ts:180](../src/sim/assists.ts)).
- **Fazer:** impedir a volta à 1ª enquanto a roda patina ou logo depois de uma subida.
- **Aceite:** teste automático com a varredura acima dá 0 alternâncias nos dois pisos; a redução legítima, ao perder velocidade, continua funcionando; os testes de direção atuais passam.
- **Falta confirmar:** se a gravação usava o Intermediário com câmbio automático. Se era manual, a alternância do vídeo tem outra causa.

### PJ-02. Perfis do painel (1)
- **Hoje:** tamanho ajustável e tecla T para detalhes. Esconder blocos foi desenhado em [ux.md](discovery/ux.md), 6.1, e não foi feito.
- **Fazer:** três perfis salvos em Opções. Imersivo: velocidade, marcha e giro. Padrão: mais ângulo e objetivo. Telemetria: tudo o que existe hoje. Trocar "Boa faixa" por um texto que fale só do ângulo, como "Ângulo bom".
- **Depois:** a pedido do dono, comandos na tela e FPS viraram opções à parte, que valem em qualquer perfil (decisão 092).
- **Aceite:** o perfil sobrevive a recarregar a página, funciona por teclado, toque e controle, e nenhuma informação some do perfil Telemetria.

### PJ-05. Treinador com meta (1)
- **Hoje:** regras R1 a R24, "Ir ao instante" e, sem evidência, "Sem causa clara".
- **Fazer:** quando não houver causa, mostrar uma conquista e uma meta medidas na mesma tentativa. Separar tempo total na faixa de maior sequência contínua.
- **Cuidado:** o resumo do Laboratório soma todas as tentativas desde a última troca de ajuste, e o treinador lê só a última. A meta não pode misturar os dois; os "11 s" do relatório parecem ser essa soma.
- **Aceite:** três casos testados (sem dados, válida sem diagnóstico, erro confirmado), cada um com uma próxima ação. Continua valendo: sem evidência, não se inventa causa (E2 do [PRD](PRD.md)).

### PJ-13. Troca de clima (1 a barra, 3 o tempo)
- **Hoje:** a troca refaz a cena inteira e recompila os materiais. A barra está sempre cheia ([style.css:1564](../src/ui/style.css)).
- **Fazer no lote 1:** trocar a barra por um indicador que não sugira conclusão e registrar o tempo de cada etapa.
- **Fazer no lote 3:** reduzir a espera, conforme a medição.
- **Feito no lote 3:** quase todo o tempo era compilar materiais. Agora a compilação sai em paralelo, e a cena anterior fica guardada: voltar a ela refaz só os materiais do carro. No celular a cena não é guardada, para poupar memória.
- **Medido** em container sem placa de vídeo, cinco trocas seco e molhado no Farol, Alto em WebGL 2: mediana de 14,7 s para 5,4 s; pior caso de 15,7 s para 11,3 s; materiais compilados na volta, de 54 a 63 para 14 a 17. Os segundos não valem para um PC com placa.
- **Aceite:** cinco trocas no PC do dono, com mediana e pior tempo, antes e depois. O console mostra cada troca.

### PJ-07. Qualidade da manobra (1 o raspão, 2 a explicação)
- **Hoje:** o Desafio já dá nota por linha 35, ângulo 25, fluidez 20 e velocidade 20. Batida derruba o combo; o raspão contínuo não tem punição própria ([score.ts:168](../src/modes/score.ts)).
- **Fazer no lote 1:** o raspão contínuo deixa de render.
- **Fazer no lote 2:** explicar a nota por curva no replay.
- **Não fazer:** trocar os pesos pelos do relatório nem criar "estilo". Os atuais vêm da pesquisa em [ux.md](discovery/ux.md), 7.
- **Aceite:** com ângulos parecidos, a passagem limpa supera a apoiada no muro.

### PJ-03. Câmera (2)
- **Hoje:** segue 60% do movimento, campo de visão de 58° a 65° conforme a velocidade e opção "Menos movimento". Olha 2 m à frente do carro, sem conhecer a pista.
- **Fazer:** variante que antecipa a curva, com intensidade em Opções.
- **Aceite:** o dono compara as duas na mesma curva e na mesma transição; sem giro brusco na troca de lado; dá para desligar. Aproveitar o TODO-V7.

### PJ-04. Transferência de peso (2)
- **Hoje:** a inclinação vem da física, mas é pequena (ver Verificações).
- **Fazer:** ampliação só visual da inclinação, com opção de desligar.
- **Aceite:** direção correta em frenagem, aceleração e S; a carroceria não atravessa as rodas; a trajetória do replay não muda.

### PJ-06. Transições (2)
- **Hoje:** o Desafio exige 20° de cada lado por 0,7 s e 15 m, e espera 1,5 s antes de fechar o combo. O Treino Livre não mostra nada disso.
- **Fazer:** mostrar a transição reconhecida no Treino Livre e no replay.
- **Não fazer:** baixar a tolerância para 0,6 a 1,0 s; seria mais rígido que hoje.
- **Aceite:** a troca controlada mantém a sequência; reta longa, rodada e zigue-zague curto não contam.

### PJ-12. Referências na curva (2)
- **Hoje:** só a faixa interna é pintada, na lição 7 e no Desafio. A lição cita apenas a pior curva.
- **Fazer:** marcar entrada, zona externa, ponto interno, transição e saída em uma curva, com retorno por setor.
- **Aceite:** o aluno diz a ordem das zonas; as marcas não aparecem no Treino Livre, ou podem ser ocultadas.

### PJ-08. Sons da pilotagem (3)
- **Hoje:** camadas separadas para motor com e sem carga, pneu por eixo, água, raspão e batidas. O motor é dominante de propósito (decisão 049).
- **Fazer:** destacar o começo da perda de aderência.
- **Aceite:** teste sem imagem com o dono: reta, início de drift e drift sustentado, nos dois pisos.

### PJ-09. Fumaça e névoa (3)
- **Hoje:** saem por roda, conforme o deslizamento, com versões para seco e molhado. Não consideram a carga nem a direção da roda.
- **Fazer:** incluir as duas coisas e aliviar a densidade atrás do carro.
- **Aceite:** o piso é reconhecível pelo efeito e a traseira continua visível.

### PJ-10. Contatos (3)
- **Hoje:** batida, raspão e cone são distintos no som; a vibração segue a força.
- **Fazer:** faíscas ou poeira conforme a força. Impulso de câmera só como opção, desligado por padrão, como manda a [direção de arte](ART_DIRECTION.md), 5.
- **Aceite:** passar rente não dispara nada; raspão e impacto são distinguíveis.

### PJ-11. Asfalto e placas (3)
- **Hoje:** poças, remendos, borracha, rugosidade variável e placas de seta que brilham à noite.
- **Fazer:** conferir o ofuscamento do sol e ajustar só o que atrapalhar.
- **Feito:** setas com luz própria também no seco (VIS-01); legíveis em captura nas duas curvas contra o sol, o Cotovelo do Farol e a Volta do Cais.
- **Aceite:** a direção das setas é legível nos trechos de 00:12, 00:48 e 01:20.

### PJ-14 e PJ-15. Fachadas e setores (3)
- **Hoje:** três famílias de prédio, com cor, janela e cortina sorteadas por prédio. Há farol, quiosques, letreiros e palmeiras. Nada muda por quadra.
- **Fazer:** paleta e temperatura de luz por quadra; toldos, fiação e um marco por setor.
- **Feito:** quatro trechos, cada um com paleta, cor de poste e janela: orla (pastéis), mercado (ocre, toldos listrados, torre do relógio), sobrados (caiado e azul, varal de lâmpadas, igreja) e porto (tijolo e zinco, luz branca, guindaste). Fiação nos três da cidade, menos no Baixo. Posição e colisão dos prédios não mudaram. Capturas: [seco](evidence/pj14-seco.jpg) e [molhado](evidence/pj14-molhado.jpg), antes em cima. São 3 a 12 desenhos a mais por quadro.
- **Aceite:** duas quadras vizinhas se distinguem em captura sem painel, de dia e à noite, dentro da meta de FPS.
- **Depende de:** medir o FPS no Farol molhado, a cena mais pesada. O Pátio seco já cumpre a meta no PC do dono ([GATE3.md](GATE3.md)). Conversa com o TODO-E11.

### PJ-16. Garagem
**Feito** depois da Fase 3, a pedido do dono (decisões 094 e 095). Em Ajustes, o carro aparece ao lado do painel com o ajuste da tela, e a peça escolhida brilha através da lataria. Dá para girar e para esconder o carro. [Captura](evidence/pj16-garagem.jpg). O que segue é o registro original.

O Laboratório já tem desenho, benefício, custo, faixa recomendada, comparação, desfazer e navegação pelo controle. Falta a prévia 3D da peça, de esforço alto.

### PJ-17. Vento na orla (—)
**Feito** a pedido do dono em 2026-12-27 (decisões 105 e 106): palmeiras, bandeiras e toldos ao vento, e público atrás da barreira. [Captura](evidence/pj17-orla.jpg). Medido aqui por software, sem placa de vídeo, o quadro ficou de 3 a 6% mais lento. Falta medir no PC e no celular do dono.

## Ordem
| Lote | Itens | Critério para fechar |
|---|---|---|
| 1. Correções rápidas | PJ-01, PJ-02, PJ-05, barra do PJ-13, raspão do PJ-07 | Testes automáticos e conferência no navegador |
| 2. Sensação e leitura | PJ-03, PJ-04, PJ-06, PJ-12, explicação do PJ-07 | O dono compara antes e depois |
| 3. Acabamento | PJ-08, PJ-09, PJ-10, PJ-11, PJ-14, PJ-15, tempo do PJ-13 | Medição de FPS e avaliação do dono |

## Depende do dono
- [x] Aprovar o Gate 3. Aprovado em 2026-12-26.
- [x] Medir o FPS no Farol molhado. Medido em 2026-12-26, antes dos trechos novos: 60 FPS, 1% low 55,8.
- [ ] Repetir a medição com o cenário e a sombra novos, e anotar cinco trocas de clima (PJ-13).
- [ ] Dizer o nível de ajuda e o câmbio usados na gravação (PJ-01).
- [ ] Confirmar o que ficou de fora: a troca dos pesos da nota.
