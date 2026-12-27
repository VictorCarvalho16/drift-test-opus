# Roteiro do vídeo: teste completo do jogo

Serve para duas coisas: gravar a análise e fazer o playtest do Gate 3.

- **Gravação:** cerca de 1 hora, em blocos independentes. Pode parar entre um e outro.
- **Vídeo final:** 15 a 20 minutos depois do corte.
- **Pouco tempo?** Grave só os blocos com ★: cerca de 35 minutos.

Em cada bloco: **Faça** é a ação, **Repare** é o que analisar e **Fale** é uma sugestão de gancho. Troque pelas suas palavras. Se algo estiver ruim, diga que está ruim: é isso que ajuda.

## O que já está previsto
Não precisa gastar tempo do vídeo pedindo isto.

**Fase 3 (Acabamento), que só começa com a sua aprovação:**
- Corrigir o que vier deste teste. É a maior parte da fase.
- Ajustar o desempenho com o resultado do seu PC.
- Finalizar o README e a versão final.

**Pendências já anotadas, sem data:**
- Carro mais detalhado, com o arquivo de 309 MB que está no seu PC.
- Texturas reais no cenário.
- Achar medidas reais de semi-slick e de camber; pressão, carga e diferencial já têm fonte.

**Ideias fora da versão 1. Só entram se você decidir:** mais carros e pistas, trocar o carro pelo menu, volante com force feedback, temperatura e desgaste do pneu, chuva ao vivo, modo foto, fantasma compartilhado e exportar a telemetria. Se uma delas fizer muita falta, diga qual: isso muda a prioridade.

**Continue comentando, mesmo que pareça óbvio:** sensação de dirigir, dificuldade das lições 5 e 7, sons, força da vibração, clareza dos textos, leitura da pista à noite e qualquer defeito. Nada disso tem solução decidida: depende da sua opinião.

## Antes de gravar (15 min)

### 1. Jogo no PC
Precisa do Node 22.12 ou mais novo.

```
git clone -b claude/kind-pasteur-0to5vu https://github.com/VictorCarvalho16/drift-test-opus.git
cd drift-test-opus
npm ci
npm run build
npm run preview
```

Abra http://localhost:4173 no Chrome ou no Edge. Se já tinha baixado, rode `git pull` e repita a partir do `npm ci`.

Use essa versão, e não o link: "Medir desempenho" só aparece fora do link.

### 2. Desempenho primeiro, sem gravar ★
O programa de gravação consome a placa de vídeo e estragaria a medida.

1. Tela cheia (F11), em 1080p, com os outros programas fechados.
2. Opções → **Medir desempenho**. Leva cerca de 1 minuto. Não troque de janela.
3. **Copiar resultado completo** e cole em um arquivo de texto. Tire um print para usar no bloco 12.

### 3. Gravação
- [ ] Atalho de teclado para iniciar e parar. **O jogo pausa quando a janela perde o foco**, então não clique no gravador no meio da cena.
- [ ] 1080p a 60 quadros por segundo.
- [ ] Som do jogo e microfone em faixas separadas.
- [ ] Clique uma vez na tela do jogo: o navegador pode não liberar o som só com o controle.
- [ ] Controle ligado. Em Opções → Gamepad, veja se as barras mexem e se a vibração responde.
- [ ] Se puder, uma câmera nas mãos: ajuda a mostrar o gatilho.
- [ ] Um teste de 20 segundos, para conferir se o motor não cobre a sua voz.

### 4. Comandos
| Ação | Xbox | PlayStation | Teclado |
|---|---|---|---|
| Acelerar / frear | RT / LT | R2 / L2 | W / S |
| Virar | Analógico esquerdo | Analógico esquerdo | A / D |
| Freio de mão | A | ✕ | Espaço |
| Embreagem | LB | L1 | L |
| Câmera | Y | △ | C |
| Voltar à largada | View | Create | R |
| Ajustes do carro | Direcional ▲ | Direcional ▲ | O |
| Pausar | Menu | Options | P |

---

## Bloco 1. Abertura ★ (1 min)
**Faça:** comece com 10 segundos do seu melhor drift, gravado no fim. Depois, a tela inicial.

**Fale:**
- O que é: um jogo de drift no navegador, que ensina como cada ajuste muda o carro.
- A ideia central: ajustar, dirigir, ver os números, entender o porquê, comparar e ajustar de novo.
- O aviso da tela inicial: é educativo e simplificado, e drift de verdade só em local fechado e autorizado.

## Bloco 2. Carro e lugares ★ (4 min)
**Faça:** em Modos → Treino Livre, passe pelas quatro combinações. Em cada uma, 20 segundos andando devagar e as três câmeras.

- [ ] Pátio da Salina, seco
- [ ] Pátio da Salina, molhado
- [ ] Volta do Farol Velho, seco
- [ ] Volta do Farol Velho, molhado

**Repare:** o carro convence de perto? O molhado parece molhado, com reflexos? Dá para ler a próxima curva à noite? Algo pisca, some ou atravessa?

**Fale:** qual cena ficou mais bonita e qual parece mais inacabada.

## Bloco 3. Som ★ (4 min)
De preferência com fone. Fique em silêncio alguns segundos em cada item, para o som aparecer no vídeo.

| Faça | Repare |
|---|---|
| Parado, 10 s | A marcha lenta parece um motor? |
| Suba devagar até 4.000 rpm | Algum ponto estranho? **Anote o rpm do painel** |
| Acelere até trocar de marcha | Encorpado ou fino? |
| Solte o acelerador em giro alto | O turbo aliviando e os estalos convencem? |
| Drift no seco e no molhado | O pneu está no volume certo? |
| Encoste e depois bata no muro | A batida fraca soa diferente da forte? |
| Derrube um cone | Soa como cone? |

**Fale:** o motor e o pneu são gravações reais; o turbo do carro de fábrica é só som; o Médio e o Grande, no Laboratório, atrasam a força.

## Bloco 4. Controle e vibração ★ (3 min)
**Faça:** no Pátio, acelere com o gatilho pela metade e depois no fundo. Entre em um drift, passe do limite e bata.

**Repare:**
- Dá para dosar o acelerador melhor do que no teclado?
- A vibração do drift está fraca, boa ou forte?
- Dá para separar "traseira escorregando" de "bati", sem olhar?
- O analógico está sensível demais?

Depois ande por todas as abas do menu só com o controle.

**Fale:** compare com o teclado, fazendo a mesma manobra nos dois.

## Bloco 5. Primeiro drift e ajudas ★ (5 min)
**Faça:** no Pátio seco, repita a mesma manobra nos três níveis da aba Ajudas. Acelere até uns 50 km/h, vire, dê meio segundo de freio de mão e volte a acelerar. Três tentativas em cada nível.

| Nível | Conseguiu manter? (0 a 3) | Quem dirige: você ou o jogo? |
|---|---|---|
| Iniciante | | |
| Intermediário | | |
| Simulação | | |

**Repare:** no Iniciante, segurar os comandos não deve rodar o carro. No Simulação, deve ser difícil, mas não injusto. O painel mostra em listras o que a ajuda cortou.

**Fale:** qual nível você usaria e se a dificuldade sobe na medida certa.

## Bloco 6. Escola de Drift (15 min; ★ só as lições 1, 4 e 7)
**Faça:** em cada lição, veja a demonstração, leia "Como fazer" e pratique por até 3 minutos. Não saiu? Siga em frente e diga o que travou.

| Lição | Para concluir, em resumo | Concluiu? | Tentativas | Ficou claro? (0 a 10) |
|---|---|---|---|---|
| 1. O peso do carro ★ | 3 acertos seguidos freando, acelerando e virando | | | |
| 2. Zerinho | 2 voltas em drift no mesmo lugar | | | |
| 3. Círculo constante | 1 volta na faixa, de 18° a 40° | | | |
| 4. Freio de mão ★ | 3 entradas certas, nas últimas 5 | | | |
| 5. Oito | 2 oitos seguidos | | | |
| 6. Três jeitos de começar | 3 entradas certas de cada jeito, nas últimas 5 | | | |
| 7. Curvas ligadas ★ | Emendar as curvas do circuito pelas faixas pintadas | | | |
| 8. Laboratório | 4 de 5 perguntas, e consertar o carro | | | |

**Repare:** a demonstração mostra mesmo o que fazer? O critério é justo? O texto depois do erro ajuda a acertar?

**Atenção às lições 5 e 7.** São as que podem estar difíceis demais: um piloto automático conclui, mas não sei se uma pessoa consegue. Na 7, veja se as faixas pintadas aparecem a tempo.

**Fale:** você aprendeu alguma coisa que não sabia antes?

## Bloco 7. Laboratório ★ (4 min)
**Faça:**
1. Aba Ajustes, no Básico: mostre Potência, Aderência traseira, Ângulo de esterço, Equilíbrio e Firmeza.
2. Abra o Avançado e mostre a explicação de um ajuste.
3. Em Prontos e salvos, escolha **Mal ajustado** e toque em **Aplicar e ir à largada**. Tente um drift.
4. Volte para **Equilibrado** e repita a mesma manobra.

Use o nível Intermediário ou Simulação: no Iniciante, as ajudas escondem parte da diferença.

**Repare:** você sente o defeito antes de ler qual é? Os textos "O que você vai sentir" batem com o que sentiu?

**Fale:** explique para o público, com as suas palavras, o que o Mal ajustado faz.

## Bloco 8. Comparação A/B ★ (6 min)
É o coração do projeto: vale mostrar inteiro.

**Faça:**
1. Treino Livre, Pátio seco, ajuste Equilibrado. Escolha um nível de ajuda e não mude mais.
2. Aba Comparar → **Começar pelo lado A**. Faça 3 passadas no círculo, entrando já de lado.
3. Em Ajustes, mude **só a Potência**, de 3 para 5. Aplique.
4. **Antes de ver o resultado**, diga na gravação o que sentiu de diferente.
5. Faça 3 passadas do lado B e abra a tabela.
6. Toque em **Ver B com o fantasma de A**.

**Repare:** a tabela confirma o que você falou no passo 4? Você entende por que uma linha diz "igual"?

**Fale:** a diferença medida é a que você sentiu? Se não for, esse é o momento mais importante do vídeo.

Não recarregue a página no meio: a comparação se perde.

## Bloco 9. Replay e treinador ★ (4 min)
**Faça:** rode o carro de propósito, pause e abra a aba Replay. Toque em **Ir ao instante** e mexa na linha do tempo. Repita com outro erro: abrir demais a curva, por exemplo.

| O que você fez de propósito | O que o treinador disse | Acertou? |
|---|---|---|
| | | |
| | | |
| | | |

**Repare:** a causa bate com o que você fez? Quando ele diz "Sem causa clara", você concorda?

**Fale:** o treinador não é uma IA que conversa. São regras em cima dos números da física, e ele prefere não opinar a chutar.

## Bloco 10. Volta do Farol Velho (5 min)
**Faça:** três voltas no seco e três no molhado. No molhado, teste o ajuste pronto **Piso molhado** contra o Equilibrado.

**Repare:** dá para ligar uma curva na outra? A pista é larga o bastante? O molhado muda o jeito de dirigir ou só o visual?

## Bloco 11. Desafio de Pontuação (4 min)
**Faça:** duas voltas tentando o melhor drift. Depois tente enganar o jogo: gire parado, corte caminho e bata no meio de um combo.

**Repare:** a volta mais bonita foi a que mais pontuou? Girar parado rende pontos? Bater encerra o combo?

**Fale:** a nota premia o que você acha bonito?

## Bloco 12. Desempenho e resistência ★ (4 min)
**Faça:** mostre o print da medição. Depois, os testes chatos:

- [ ] Guarde um ajuste com nome, recarregue a página (F5) e veja se ele e as lições continuam lá.
- [ ] Troque de janela dirigindo: o jogo deve pausar.
- [ ] Desligue o controle dirigindo: o jogo deve pausar.
- [ ] Troque uma tecla em Opções → Controles e use.
- [ ] Em Ajustes → Prontos e salvos, cole um texto qualquer e toque em **Importar texto**: o jogo deve recusar e explicar.
- [ ] Mude a qualidade para Baixa e compare a imagem.

**Metas:** 60 FPS em 1080p, com o 1% mais lento acima de 45.

**Fale:** só os números que você mediu, com a sua placa de vídeo e o navegador.

## Bloco 13. Conclusão ★ (3 min)
| Item | Nota (0 a 10) | Por quê, em uma frase |
|---|---|---|
| Sensação de dirigir | | |
| Aprendizado | | |
| Diferença entre os ajustes | | |
| Som | | |
| Controle e vibração | | |
| Gráficos | | |
| Desempenho | | |
| **Nota geral (meta: 7)** | | |

**Fale:**
1. As três melhores coisas.
2. As três que mais incomodaram, em ordem.
3. O que não pode faltar na próxima fase.
4. Aprova seguir para o acabamento, aprova com correções ou ainda não?

---

## O que pode e o que não pode afirmar no vídeo
| Pode | Não pode |
|---|---|
| A física segue um modelo de pneu, suspensão e transmissão, com testes automáticos | "Simulador realista" ou "igual a um carro de verdade" |
| Mudar um ajuste muda a física, não só a animação | Que os valores servem para um carro real |
| Motor, pneu e batidas partem de gravações reais | Que o som é do carro mostrado na tela |
| O treinador acertou 97% das causas em testes com pilotos automáticos | Que ele acerta 97% com pessoas: isso não foi medido |
| O FPS que você mediu no seu PC | FPS em outros computadores |

**Limitações que vale dizer:** o atrito no molhado é uma estimativa; o pneu não esquenta nem gasta; o replay não grava o movimento dos cones; no Firefox o controle não vibra; os gatilhos do controle do PS5 não oferecem resistência.

## Se for publicar o vídeo
O jogo foi feito para uso local. Antes de publicar:

- **O carro:** o modelo não tem marcas, mas lembra um carro real. A decisão até aqui foi usar só localmente, então pense nisso antes de um vídeo público ou com anúncios. Não apresente o carro com o nome de uma montadora.
- **Créditos:** duas licenças exigem citar o autor. Cole na descrição:

> Carro: "JDM style Drift Car", de SpatialNeglect (sketchfab.com/jeandiz), CC BY 4.0, modificado.
> Som de marcha lenta: gravação 768641 do Freesound, de qopsinonstudios, CC BY 4.0, modificada.
> Outros sons: editboy23, audible-edge, goose278, squareal, RyanKingArt e SamsterBirdies (Freesound, CC0).

## Depois de gravar
Mande no chat:

1. O resultado completo de "Medir desempenho".
2. As tabelas dos blocos 5, 6, 9 e 13. Pode ser foto ou texto solto.
3. O rpm de qualquer ponto em que o motor soe estranho.
4. Os defeitos, um por linha: onde estava, o que fez e o que aconteceu.
5. A decisão do Gate 3.

O vídeo em si eu não consigo assistir. Prints dos momentos com problema ajudam muito.
