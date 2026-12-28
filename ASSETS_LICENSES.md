# Licenças dos assets

Todo asset entra aqui no mesmo commit que adiciona o arquivo. Sem licença clara, não entra. Uso atual em teste público não comercial. As licenças dos assets são independentes da licença MIT do código. [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) · [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

| ID | Arquivo | Título original | Autor | Origem | Licença | NC? | Data | SHA-256 do original | Modificações |
|---|---|---|---|---|---|---|---|---|---|
| car-02 | `public/assets/car.glb` (carro do jogo) | JDM style Drift Car | SpatialNeglect ([perfil](https://sketchfab.com/jeandiz)) | [Sketchfab](https://sketchfab.com/3d-models/jdm-style-drift-car-67613c6c3f8941479fb38b2c3506d319), GLB original baixado pelo dono | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode), conferida no print da página de download e gravada dentro do arquivo | não | 2026-12-25 | 1cfc4c01eb82a55195f7a51b44ca2d9334861771eaa9514851a91cc2d7b4ab19 | Marcas apagadas das texturas (rádio, bateria e lateral dos pneus); placa trocada por uma fictícia; nomes de peças trocados; 424 mil triângulos reduzidos a 144 mil; peças unidas por material; vidro e verniz refeitos; cor alterada; escala ajustada; texturas reduzidas de 4096 px para 1024 ou 512 px e gravadas em WebP; compressão Meshopt |
| car-01 | `spikes/public/car.glb` (só nos spikes; saiu do jogo) | Car Concept | Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH; baseado em modelo CC0 de Unity Fan | [glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), commit `6927e3f` | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode), conferida no `LICENSE.md` do modelo | não | 2026-12-25 | 1a2395a86bdef0a1e9b3d3875bb056f688c624c19cf27c867b6d5cde6f37722f (`glTF/CarConcept.gltf`) | Logos e marcas da Khronos removidos (não são cobertos pela licença); placa, emblema do volante, variantes e transmissão removidos; rodas alinhadas; geometria simplificada; texturas em WebP; compressão Meshopt; cores alteradas |
| som-01 | `public/assets/sound.mp3` | Import car revs on Chassis Dyno with Turbo | editboy23 | [Freesound](https://freesound.org/people/editboy23/sounds/496171/), prévia em MP3 | CC0 1.0, conferida na página | não | 2026-12-25 | 911e96ceaaa27885… | Motor de 1.800 rpm para cima: trechos em rotação constante, ruído reduzido, filtro e saturação; timbre igualado abaixo de 3.000 rpm |
| som-02 | `public/assets/sound.mp3` | Toyota Altezza Lexus IS200 1G-FE from idle to accelerate to idle and turn off | qopsinonstudios | [Freesound](https://freesound.org/people/qopsinonstudios/sounds/768641/), prévia em MP3 | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/), conferida na página | não | 2026-12-25 | d65e25d3a96f3d2f… | Motor em 900 e 1.300 rpm (marcha lenta): mesmo tratamento, com timbre igualado ao da som-01 |
| som-03 | `public/assets/sound.mp3` | Car Crash | squareal | [Freesound](https://freesound.org/people/squareal/sounds/237375/), prévia em MP3 | CC0 1.0, conferida na página | não | 2026-12-25 | 6587ffc83281ecea… | Corte de 1,2 s e filtro |
| som-04 | `public/assets/sound.mp3` | Metal Impact | RyanKingArt | [Freesound](https://freesound.org/people/RyanKingArt/sounds/620077/), prévia em MP3 | CC0 1.0, conferida na página | não | 2026-12-25 | 7e402e1a3c7394e3… | Dois cortes e filtro |
| som-05 | `public/assets/sound.mp3` | Scrap metal dropping / crashing | SamsterBirdies | [Freesound](https://freesound.org/people/SamsterBirdies/sounds/587443/), prévia em MP3 | CC0 1.0, conferida na página | não | 2026-12-25 | 81f7685390fe1e17… | Corte de 1 s e filtro |
| som-06 | `public/assets/sound.mp3` | Chrysler LHS tire squeal 04 (04-25-2009).wav | audible-edge | [Freesound](https://freesound.org/people/audible-edge/sounds/71739/), prévia em MP3 | CC0 1.0, conferida na página | não | 2026-12-25 | 9e64108df59e561f… | Pneu no seco: laço de 6 s, motor filtrado, volume igualado |
| som-07 | `public/assets/sound.mp3` | cars passing close by wet road.WAV | goose278 | [Freesound](https://freesound.org/people/goose278/sounds/174820/), prévia em MP3 | CC0 1.0, conferida na página | não | 2026-12-25 | 619365cca38cf963… | Pneu no molhado: laço de 1,9 s, filtro, volume igualado |
| tex-01 | `public/assets/textures/asphalt-*.ktx2` | Asphalt Track | Dimitrios Savva | [Poly Haven](https://polyhaven.com/a/asphalt_track), mapas Diffuse, nor_gl e Rough em JPG de 2K | CC0 1.0, conferida na [página de licença](https://polyhaven.com/license) | não | 2026-12-27 | 742d1d79…, d9c63586…, b934fb6f… | Asfalto da rua e do pátio: três mapas juntados em uma textura, cor reduzida a claro e escuro, manchas largas retiradas, compressão KTX2 (UASTC) |
| tex-02 | `public/assets/textures/plaster-1024.ktx2` | Painted Plaster Wall | Amal Kumar | [Poly Haven](https://polyhaven.com/a/painted_plaster_wall), mapas Diffuse, nor_gl e Rough em JPG de 2K | CC0 1.0, conferida na [página de licença](https://polyhaven.com/license) | não | 2026-12-27 | 6fd812ed…, 2d601a46…, 35aad595… | Reboco das fachadas: três mapas juntados em uma textura, cor reduzida a claro e escuro, manchas largas retiradas, compressão KTX2 (UASTC) |
| tex-03 | `public/assets/textures/concrete-1024.ktx2` | Concrete Wall 008 | Dario Barresi e Charlotte Baglioni | [Poly Haven](https://polyhaven.com/a/concrete_wall_008), mapas Diffuse, nor_gl e Rough em JPG de 2K | CC0 1.0, conferida na [página de licença](https://polyhaven.com/license) | não | 2026-12-27 | a3eb7b24…, 58ce9b81…, f88aab6f… | Muretas e muros: três mapas juntados em uma textura, cor reduzida a claro e escuro, manchas largas retiradas, compressão KTX2 (UASTC) |

Os sete sons são juntados por `tools/engine-sound/`. As texturas são geradas por `tools/textures/`.

Crédito exibido no jogo, em Opções (o dos sons está em `src/audio/sound.ts`; o das texturas, em `src/render/surfaces.ts`):

> "JDM style Drift Car", de SpatialNeglect (sketchfab.com/jeandiz), licença CC BY 4.0. Modificado: marcas removidas, geometria simplificada, cores alteradas. Sem endosso do autor.

SHA-256 do `car.glb` do jogo: `d740d9df70aae0c272319829191d5ce4495fa23123acd08a183cbadabc28d45f`. Gerado por `tools/car-jdm/`.

**Ressalva do som-01:** o autor diz que é um Toyota Supra com turbo, mas não informa o motor. O nome da marca aparece só no crédito, que repete o título original.

**Modelo car-02.** A [ficha do Sketchfab](https://api.sketchfab.com/v3/models/67613c6c3f8941479fb38b2c3506d319) identifica SpatialNeglect e CC BY 4.0. A descrição do autor não indica outro jogo como origem. A carroceria lembra um Toyota Supra. O projeto é independente, sem vínculo com montadoras ou endosso dos autores.

As capturas e amostras em `docs/evidence/` e `spikes/evidence/` documentam versões do projeto. Os créditos dos modelos, sons e texturas utilizados nelas permanecem os da tabela acima.

## Feito por código neste projeto
Céu, mar, a cor e o desenho do piso e das fachadas, prédios, galpões, contêineres, palmeiras, guindastes, farol, cones, fumaça, marcas de pneu e os sons de turbo, vento, mar, raspão e cone. O grão do asfalto, do reboco e do concreto vem das texturas acima.

## Avaliados e fora do jogo por enquanto
- **Outras gravações de 2JZ e RB26**: pacotes pagos e mods de jogos. Nada foi baixado.
- **[Performance Cars](https://muted.io/performance-cars), muted.io**: 68 gravações, CC0 segundo a página, que não diz quais carros são nem quem gravou. O pacote é baixado pelo Ko-fi. Só analisamos o gráfico da prévia de 53 s; nada entrou no jogo.
- **ambientCG** (CC0 conferida na origem): os arquivos ficam em `acg-download.struffelproductions.com`, bloqueado na rede desta sessão. Nada foi baixado.
- **[Asphalt 02](https://polyhaven.com/a/asphalt_02), Poly Haven** (CC0): tem uma rachadura grande que se repetiria a cada 3 m. Não foi baixada.
