# Licenças dos assets

Todo asset entra aqui no mesmo commit que adiciona o arquivo. Sem licença clara, não entra. Uso atual: local, não comercial.

| ID | Arquivo | Título original | Autor | Origem | Licença | NC? | Data | SHA-256 do original | Modificações |
|---|---|---|---|---|---|---|---|---|---|
| car-02 | `public/assets/car.glb` (carro do jogo) | JDM style Drift Car | SpatialNeglect ([perfil](https://sketchfab.com/jeandiz)) | [Sketchfab](https://sketchfab.com/3d-models/jdm-style-drift-car-67613c6c3f8941479fb38b2c3506d319), USDZ baixado pelo dono | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode), conferida no print da página de download e gravada dentro do arquivo | não | 2026-12-25 | 12fdc37a4c29bef5462425871e740841c593cc9d981673bf06bd6939012801c6 | Marcas apagadas das texturas (rádio, bateria e lateral dos pneus); placa trocada por uma fictícia; nomes de peças trocados; 424 mil triângulos reduzidos a 144 mil; peças unidas por material; vidro e verniz refeitos; cor alterada; escala ajustada; texturas em WebP; compressão Meshopt |
| car-01 | `spikes/public/car.glb` (só nos spikes; saiu do jogo) | Car Concept | Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH; baseado em modelo CC0 de Unity Fan | [glTF-Sample-Assets](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), commit `6927e3f` | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/legalcode), conferida no `LICENSE.md` do modelo | não | 2026-12-25 | 1a2395a86bdef0a1e9b3d3875bb056f688c624c19cf27c867b6d5cde6f37722f (`glTF/CarConcept.gltf`) | Logos e marcas da Khronos removidos (não são cobertos pela licença); placa, emblema do volante, variantes e transmissão removidos; rodas alinhadas; geometria simplificada; texturas em WebP; compressão Meshopt; cores alteradas |

Crédito exibido no jogo, em Opções:

> "JDM style Drift Car", de SpatialNeglect (sketchfab.com/jeandiz), licença CC BY 4.0. Modificado: marcas removidas, geometria simplificada, cores alteradas. Sem endosso do autor.

SHA-256 do `car.glb` do jogo: `16e989b64d92d82568d71117cfb9b8a2db11597e8337c29e4966d364e73a6760`. Gerado por `tools/car-jdm/`.

**Ressalvas do car-02:** a carroceria lembra um Toyota Supra, mesmo sem emblemas; o dono aceitou para uso local. Publicar exige rever isso. O arquivo não cita outro jogo como origem, mas a descrição da página no Sketchfab não foi conferida.

## Feito por código neste projeto
Céu, piso, mar, prédios, galpões, contêineres, palmeiras, guindastes, farol, cones, fumaça, marcas de pneu e todos os sons. Nenhum arquivo de terceiros.

## Avaliados e fora do jogo por enquanto
- **Gravações de 2JZ e RB26**: só achamos pacotes pagos e mods de GTA. Nada foi baixado.
- **[Performance Cars](https://muted.io/performance-cars), muted.io**: 68 gravações, CC0 segundo a página, que não diz quais carros são nem quem gravou. O pacote é baixado pelo Ko-fi. Só analisamos o gráfico da prévia de 53 s; nada entrou no jogo.
- **ambientCG** (CC0 conferida na origem): os arquivos ficam em `acg-download.struffelproductions.com`, bloqueado na rede desta sessão. Nada foi baixado.
- **Poly Haven**: a página de licença não foi conferida. Nada foi baixado.
