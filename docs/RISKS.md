# Riscos

| # | Risco | Chance | Impacto | Sinal de alerta | Plano B |
|---|---|---|---|---|---|
| R1 | O drift no teclado passa no teste, mas é ruim de dirigir | Média | Alto | Nota abaixo de 7 no Gate 2; toques constantes de A e D | Expor ganhos ajustáveis no protótipo e recalibrar com o dono; meio acelerador; gamepad |
| R2 | A assistência esconde o efeito do setup | **Alta, observada no spike** | Alto | A/B com ajuda total dá resultados iguais | Medidor de interferência, aviso, preset Intermediário no Laboratório e testes sem ajuda |
| R3 | Desempenho desconhecido em GPU real | Média | Alto | Menos de 60 FPS no medidor; engasgos | Cortar na ordem do briefing; WebGL 2; reflexo por probe |
| R4 | Engasgo por compilação de shader durante a corrida | Média | Médio | 1% low baixo com média alta | Aquecer materiais na carga; pools fixos |
| R5 | Carro sem o visual que o dono quer | Média | Médio | Reprovação no Gate 1 | Carro trocável; dono baixa um da lista B |
| R6 | Modelo do Sketchfab extraído de jogo, com licença inválida | Média | Alto | Conta com dezenas de marcas; texto genérico; nomes de motor de jogo | Checagem 3.5 de `assets.md`; na dúvida, CarConcept |
| R7 | Parâmetros do pneu sem dados reais acima de 20° | Alta | Médio | Contraesterço ou potência fora do esperado por quem conhece | Declarar como simplificado; comparado com um carro real em drift, a 40° (`PHYSICS_SPEC.md`, 7.1); falta playtest |
| R8 | Three.js r188 tem poucos dias e muda a API | Média | Médio | Regressão visual | Versão fixa; pós isolado; voltar à 0.187 |
| R9 | Cidade procedural vazia de dia | Média | Alto | Captura de um quarteirão ao entardecer reprovada | Prédios CC0 mais detalhados; menos área, mais acabamento |
| R10 | Escopo grande para uma só pessoa validar | Média | Médio | Gates atrasam | Cortar o circuito antes do Laboratório; prioridades do briefing |
| R11 | Fontes técnicas vistas só em resumo de busca | Alta | Médio | Valor contestado | Valores marcados [H]; abrir as fontes quando houver acesso |
| R12 | Efeito do camber fraco no modelo | Reduzida | Médio | Teste causal deixa de variar mais de 5% | Fórmula refeita na Fase 1; efeito de 10% na aderência dianteira. Se o dono não sentir nada, rever o fator [H] |
