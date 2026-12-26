# Spikes da Fase 0

Código **descartável**. Nada daqui entra no jogo automaticamente. Ambiente das medições: container Linux, Node 22.24, 4 vCPUs, **sem GPU**.

```bash
npm ci
npm run test:physics   # spike 1, sem tela
npm run dev            # /01-physics/index.html (dirigir) e /02-render/index.html (medir)
```

## Resumo
| Spike | Resultado |
|---|---|
| 1. Física | **Passou** |
| 2. Renderização | **Parcial:** a cena funciona em WebGPU e WebGL 2, mas **não há FPS medido em GPU real** |
| 3. Asset | **Passou**, com ressalvas de estilo e largura |

## 1. Física
Carro de caixas: Rapier no chassi; pneu, suspensão, embreagem, diferencial e motor próprios. O piloto usa **só teclas liga/desliga**, decide 10 vezes por segundo e reage com 150 ms de atraso.

| Verificação | Resultado |
|---|---|
| Soma das cargas em repouso | 1,0000 do peso; velocidade residual 1,3e-5 m/s |
| Iniciar com freio de mão | 8° em 0,7 s |
| Manter, assistência total | 10,1 s, média 27,5°, faixa de 21 a 35°, 100% entre 20 e 45° |
| Variação do atraso, 100 a 250 ms | 100% em todos |
| Alvo de 28° / 33° / 38° | 72% / 100% / 100% |
| Recuperar **sem assistência** | 6 de 6, com picos de 19 a 58°, em 1,5 a 2,8 s |
| Manter **sem assistência** | **Não conseguiu:** o piloto rodou |
| Determinismo; 30, 60 e 144 FPS | Idênticos |
| 10 min com entradas aleatórias | 0 NaN, 0 força acima do limite |
| Custo | 25 a 29 µs por passo de 1/240 s |

Efeito do setup **sem assistência**, mesmas entradas (`node 01-physics/openloop.mjs`):

| Mudança | Efeito |
|---|---|
| Potência 150 / 280 / 450 cv | Não solta a traseira / 15° em 1,32 s / 15° em 0,68 s |
| Diferencial aberto / LSD | Diferença de giro traseiro de 9,3 / 0,0 rad/s |
| Aderência traseira 0,85 / 1,0 / 1,15 | 15° em 1,04 / 1,32 / 1,99 s |
| Batente 30° / 60° | Ângulo máximo em equilíbrio de 37° / 66° (calculado) |
| Camber dianteiro -8° a 0° | Quase nenhum: **modelo a melhorar** |

O que aprendemos:
1. Três leis de teclado oscilaram entre 0° e 60° antes de achar a atual (decisão 006).
2. **Com assistência total, trocar o setup quase não muda o resultado do piloto.** Assistência parcial por mistura é pior que total.
3. Sustentar 20 a 40° pede só 45 a 121 cv na roda.
4. `addForceAtPoint` do Rapier acumula torque; é preciso zerar força e torque.

## 2. Renderização
Cena: carro com cerca de 111 mil triângulos (a versão final tem 146 mil), 90 prédios, 36 palmeiras, reflexo planar, sombras, até 600 partículas de fumaça, neon e bloom. Cerca de 380 draw calls e 380 mil triângulos por quadro.

- Renderizou nos dois backends, em software: `evidence/`. O FPS por software (2,5 em 960x540) **não é medição de desempenho**.
- A primeira execução em WebGPU perdeu o dispositivo e mesmo assim mostrava "60 FPS". O medidor agora marca **MEDIÇÃO INVÁLIDA**. A causa era o sandbox da GPU deste Chromium; até uma tela vazia falhava.
- "Medir tudo" roda 5 configurações e gera um JSON para copiar. O fluxo inteiro foi executado aqui em 96x54, só para provar que termina e gera o resultado.

## 3. Asset
CarConcept, da Khronos, CC-BY 4.0 (`../ASSETS_LICENSES.md`).

| Item | Resultado |
|---|---|
| Rodas separadas | 4 grupos com pivô no cubo |
| Escala | Metros; 4,36 m de comprimento, 2,80 m entre-eixos, cerca de 2,2 m de largura (largo demais) |
| Triângulos | 213.347 para 146.060 |
| Tamanho | 11,8 MB para 2,44 MB |
| Marcas | Texturas, placa e emblema da Khronos removidos por `03-asset/process.mjs`; conferido em 4 vistas |

![Carro processado](evidence/asset-carro.jpg)

- **Não simplificar a carroceria:** a simplificação automática destruiu as normais e criou manchas nas portas. Só limpadores, rodas e interior foram reduzidos.
- A pinça de freio está no grupo da roda. No jogo, girar só aro, disco e pneu.

Reproduzir: clonar `KhronosGroup/glTF-Sample-Assets` e rodar `node 03-asset/process.mjs <CarConcept.gltf> public/car.glb`.
