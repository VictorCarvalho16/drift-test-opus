# Porto Jaçuí

**[Jogar no navegador](https://victorcarvalho16.github.io/drift-test-opus/)** · [Enviar feedback](https://github.com/VictorCarvalho16/drift-test-opus/issues/new?template=playtest.md) · [Créditos e licenças](https://victorcarvalho16.github.io/drift-test-opus/creditos.html)

Versão pública de testes. O feedback pelo GitHub é público e exige uma conta. O código do jogo usa a licença MIT. Os modelos, sons e texturas seguem as [licenças dos respectivos autores](ASSETS_LICENSES.md).

Jogo de drift 3D para navegador que ensina setup de carro: ajustar, dirigir, ver a telemetria, receber uma explicação, comparar e ajustar de novo.

![Volta do Farol Velho no molhado, em drift](docs/evidence/vis00-percurso-molhado.jpg)

- **Escola de Drift:** 9 lições. **Treino Livre:** sem regras. **Desafio:** pontos por ângulo, velocidade e linha.
- **Duas áreas:** Pátio da Salina e o circuito Volta do Farol Velho, no seco ao entardecer ou molhado à noite.
- **Laboratório:** 5 controles no Básico, 30 no Avançado, seis ajustes prontos, ajustes salvos e troca por arquivo.
- **Depois de dirigir:** replay de 30 s com o movimento dos cones, desfoque de movimento opcional, gráficos, treinador por regras e comparação A/B com carro fantasma. A comparação fica salva no navegador e pode ser retomada depois de recarregar a página.
- **Modo foto:** congela a cena, solta a câmera, esconde o painel e salva a imagem em PNG.

> Jogo educativo e simplificado. Não substitui instrutor nem mecânico. Drift real só em local fechado e autorizado, com equipamento de segurança.

## Jogar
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

## Desenvolver
| Comando | O que faz |
|---|---|
| `npm run check` | Tipos, lint, testes e build |
| `npm run build:artifact` | Versão para artifact do Claude, em `dist-artifact/` |
| `npm run e2e` | Gera o build e roda os testes no navegador. `E2E_PORT` troca a porta |
| `npm run dev`, depois `/dev/world.html` | Página para fotografar as áreas |

- [docs/PLAN.md](docs/PLAN.md): situação, próximos passos e o que falta validar
- [docs/VIDEO_SCRIPT.md](docs/VIDEO_SCRIPT.md): roteiro do vídeo e do teste completo
- [docs/SESSION_REPORT.md](docs/SESSION_REPORT.md): tokens, tempo de trabalho e loops gastos até aqui
- [docs/PHYSICS_SPEC.md](docs/PHYSICS_SPEC.md): física, com o que é fato, hipótese e simplificação
- [docs/VISUAL_SPEC.md](docs/VISUAL_SPEC.md): melhorias visuais, com requisitos, evidências e o que falta
- [ASSETS_LICENSES.md](ASSETS_LICENSES.md): origem de cada arquivo
- [spikes/](spikes/README.md): protótipos descartáveis da Fase 0
