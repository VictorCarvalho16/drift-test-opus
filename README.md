# AFTERGRIP

**GRIP ENDS. SKILL BEGINS.**

**[Jogar no navegador](https://victorcarvalho16.github.io/drift-test-opus/)** · [Enviar feedback](https://github.com/VictorCarvalho16/drift-test-opus/issues/new?template=playtest.md) · [Créditos e licenças](https://victorcarvalho16.github.io/drift-test-opus/creditos.html)

Versão pública de testes. O feedback pelo GitHub é público e exige uma conta. O código do jogo usa a licença MIT. Os modelos, sons, texturas e fontes seguem as [licenças dos respectivos autores](ASSETS_LICENSES.md).

Aprenda drift em 3D nas ruas de Porto Jaçuí. Ajuste o carro, faça uma volta e compare a telemetria com a tentativa anterior. Jogue no navegador com teclado, controle ou toque.

![Abertura de AFTERGRIP em Porto Jaçuí](docs/evidence/aftergrip-desktop.jpg)

O carro das capturas é uma adaptação de [JDM style Drift Car](https://sketchfab.com/3d-models/jdm-style-drift-car-67613c6c3f8941479fb38b2c3506d319), de SpatialNeglect ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

- **Escola de Drift:** 9 lições. **Treino Livre:** sem regras. **Desafio:** pontos por ângulo, velocidade e linha.
- **Duas áreas:** Pátio da Salina e o circuito Volta do Farol Velho, no seco ao entardecer ou molhado à noite.
- **Laboratório:** 5 controles no Básico, 30 no Avançado, seis ajustes prontos, ajustes salvos e troca por arquivo.
- **Depois de dirigir:** replay de 30 s com o movimento dos cones, desfoque de movimento opcional, gráficos, treinador por regras e comparação A/B com carro fantasma. A comparação fica salva no navegador e pode ser retomada depois de recarregar a página.
- **Modo foto:** congela a cena, solta a câmera, esconde o painel e salva a imagem em PNG.

> Jogo educativo e simplificado. Não substitui instrutor nem mecânico. Drift real só em local fechado e autorizado, com equipamento de segurança.

## Rodar localmente
Precisa do [Node.js](https://nodejs.org) 22 ou mais novo e do Chrome.
```
npm ci
npm run dev
```
Abra o endereço que aparecer, normalmente http://localhost:5173.

| Tecla | Ação |
|---|---|
| W, S, A, D ou setas | Acelerar, frear e ré, virar |
| E | Meio acelerador |
| Espaço ou N | Freio de mão |
| L | Embreagem (LB/L1 no controle) |
| R | Voltar à largada |
| C | Trocar câmera |
| O | Ajustes do carro |
| T | Detalhes dos pneus |
| P ou Esc | Pausar |
| M | Som |
| F | Modo foto |

As teclas podem ser trocadas em Opções. Também funciona por toque no celular e com controle de Xbox ou PlayStation, com vibração e menus pelo próprio controle. A lista de botões está em Opções.

**Modo foto:** funciona dirigindo, no menu e no replay. W, S, A, D andam, E sobe, Q desce, arrastar ou as setas giram, a roda do mouse dá zoom, G salva, H esconde a barra e Esc sai. No celular, um dedo gira e dois levam a câmera.

**Primeiro drift:** W até uns 50 km/h, segure A, meio segundo de Espaço, volte ao W. A aumenta o ângulo, D diminui, soltar as duas mantém.

**Clutch kick na lição 6** — No simulador, entre em 2ª a cerca de 65 km/h, vire e mantenha o acelerador pressionado. Segure a embreagem por até meio segundo e solte rapidamente. O giro sobe e o tranco pode fazer as rodas traseiras patinarem. No celular, use um terceiro dedo no botão Embreagem. O indicador “Auto” mostra quando só o freio de mão acionou a embreagem.

[Ver a demonstração em celular emulado](docs/evidence/clutch-kick.webm) · [Conferir o painel](docs/evidence/clutch-kick.png)

## Desenvolver
| Comando | O que faz |
|---|---|
| `npm run check` | Tipos, lint, testes e build |
| `npm run build:artifact` | Versão para artifact do Claude, em `dist-artifact/` |
| `npm run e2e` | Gera o build e roda os testes no navegador. `E2E_PORT` troca a porta |
| `npm run dev`, depois `/dev/world.html` | Página para fotografar as áreas |

- [Identidade visual do AFTERGRIP](docs/aftergrip/README.md)
- [docs/PLAN.md](docs/PLAN.md): situação, próximos passos e o que falta validar
- [docs/VIDEO_SCRIPT.md](docs/VIDEO_SCRIPT.md): roteiro do vídeo e do teste completo
- [docs/SESSION_REPORT.md](docs/SESSION_REPORT.md): tokens, tempo de trabalho e loops gastos até aqui
- [docs/PHYSICS_SPEC.md](docs/PHYSICS_SPEC.md): física, com o que é fato, hipótese e simplificação
- [docs/VISUAL_SPEC.md](docs/VISUAL_SPEC.md): melhorias visuais, com requisitos, evidências e o que falta
- [ASSETS_LICENSES.md](ASSETS_LICENSES.md): origem de cada arquivo
- [spikes/](spikes/README.md): protótipos descartáveis da Fase 0
