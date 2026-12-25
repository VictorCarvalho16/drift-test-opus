# Assets e arte (D4)

Acesso a todas as fontes: 2026-12-25. Fase 0, nenhum asset foi adicionado ao repositório.

## 1. Resumo executivo

- **Carro para começar: CarConcept (Khronos).** É o único candidato com licença, autoria e estrutura conferidas no próprio arquivo, e o único detalhado que baixa sem login. Tem 213.347 triângulos, interior e 4 rodas com pivô.
- **Limite do CarConcept:** a silhueta é de supercarro baixo e largo, não de cupê de drift, e o volante fica no centro. Os logos da Khronos precisam sair.
- **Segundo carro, para o dono avaliar no Gate 1: "JDM style Drift Car" (SpatialNeglect).** É o que mais combina com drift: CC-BY, 424 mil triângulos, interior e motor. Parece ser baseado no Toyota Supra. Exige login, e só vi o resumo da busca. Se passar na checagem da seção 3.5, passa a ser o favorito.
- **Plano B: carro modelado por código.** Risco legal zero, realismo menor.
- **Cenário:** cidade procedural com texturas PBR CC0 e janelas emissivas. Os packs low poly (Kenney, Quaternius) destoam do carro e ficam só para protótipo.
- **Céu:** Golden Bay e Evening Road 01 (entardecer), Shanghai Bund (noite), todos Poly Haven CC0. Asfalto molhado sai de shader, não de textura pronta.
- **Som:** motor por síntese em AudioWorklet, com gravações CC0 para pneu, batida e ambiente. Não achei um conjunto CC0 de motor real gravado em rotações fixas.
- **Tamanho:** o CarConcept caiu de 11,8 MB para 1,7 MB em teste local, então os 25 MB são viáveis. O gargalo será textura.

## 2. Regras e método

### 2.1 Licenças neste projeto

O uso é só local e sem comercialização (CONTEXT.md). Isso muda o filtro:

| Licença | Status | Condição |
|---|---|---|
| CC0 | Aceita | Crédito opcional; registrar mesmo assim |
| CC-BY | Aceita | Crédito, link da licença e indicação das mudanças |
| CC-BY-NC | Aceita, marcada `NC` | Sai se o jogo virar comercial |
| CC-BY-NC-SA, CC-BY-SA | Aceita com alerta | O modelo modificado herda a mesma licença |
| Qualquer ND | Fora | Vamos modificar os assets |
| Sem licença clara, ou extraído de jogo | Fora | A licença CC do upload não vale se quem subiu não tem os direitos |

O `LICENSE` do repositório é MIT e **não cobre assets de terceiros**. Publicar o repositório com os arquivos dentro já é distribuição, mesmo sem vender nada.

### 2.2 Como cada dado foi verificado

| Marca | Significado | Confiança |
|---|---|---|
| **[A]** | Li o arquivo ou a página na origem (GitHub, npm) | Alta |
| **[M]** | Medido por mim em cópia temporária fora do repositório | Alta |
| **[R]** | Só vi o resumo da busca sobre a página indicada. **Licença NÃO confirmada na página do arquivo** | Média ou baixa |
| **[H]** | Hipótese ou estimativa minha | Baixa |

Poly Haven e Kenney não abriram na leitura de páginas (host fora da rede permitida), então parei de tentar os outros sites bloqueados. Tudo que vem de Sketchfab, Poly Haven, Kenney, Quaternius, ambientCG, Freesound, OpenGameArt e Sonniss é **[R]**. "Sem data" quer dizer que o resumo não trouxe data confiável.

## 3. Prioridade 1: carro

### 3.1 Linha de base: CarConcept

| Campo | Valor | Marca |
|---|---|---|
| Página | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept | [A] |
| Autor e titular | Eric Chadwick; © 2024 Darmstadt Graphics Group GmbH | [A] |
| Licença | CC-BY 4.0 em `LICENSE.md`, `metadata.json` e README. "This license excludes logos and associated trademarks" | [A] |
| Origem | Concept Car 004, de Unity Fan, descrito no README como domínio público | [A] |
| Triângulos, primitivas, materiais | 213.347 / 109 / 29 | [M] |
| Tamanho | GLB de 11.778.688 bytes; versão KTX2+Draco de 10,3 MB, com 14,9 MB de memória de vídeo contra 48,8 MB | [M] / [A] |
| Rodas | 4 grupos (`WheelFrontL/R`, `WheelRearL/R`) com aro, pneu, disco e pinça. Pivôs a 0,384 m do chão, igual ao raio | [M] |
| Medidas | 4,36 m x 2,24 m x 1,15 m (sem retrovisores); entre-eixos de 2,80 m; bitola traseira de 1,96 m | [M] |
| Interior | Bancos, painel, pedais, volante e portas com pivô | [M] |
| Texturas | 14 imagens; 3 pinturas trocáveis; clearcoat, iridescência e transmissão | [M] |
| Login | Não | [M] |

Trabalho necessário antes de usar **[M]**:

1. **Tirar os logos.** `Khronos_C.png` aparece na placa e é referenciada em 7 materiais. `Tireside_C.png` traz "Khronos" e "3D Commerce" na lateral do pneu. Há também `InteriorSteeringEmblem`.
2. **Zerar a pose das rodas.** As dianteiras vêm esterçadas em 30° e todas vêm giradas.
3. **Separar a pinça do giro.** `BrakePad` é filho do grupo da roda e giraria junto.
4. **Tratar a largura.** 2,24 m é largo demais para rua estreita. Escalar o eixo X em cerca de 0,85 dá 1,90 m **[H]**.
5. **Cortar geometria inútil.** Só os limpadores têm 24.336 triângulos; os 4 aros somam 48.704.
6. **Aceitar ou esconder o volante central.** Na câmera externa quase não aparece; numa câmera interna, aparece.

Semelhança com carro real: na imagem oficial, vejo um supercarro genérico, sem emblema de montadora nem modelo que eu reconheça. É julgamento meu, feito a partir de um único ângulo **[H]**.

### 3.2 Lista A: fictícios ou genéricos

| Modelo e página | Autor | Licença exibida | Triângulos | Interior / rodas | Login | Nota |
|---|---|---|---|---|---|---|
| CarConcept (3.1) | Eric Chadwick | CC-BY 4.0 [A] | 213 mil [M] | Sim / separadas [M] | Não | **8** |
| [Generic Sport Coupé Car](https://sketchfab.com/3d-models/generic-sport-coupe-car-820a13c4831c41959ce75e6c2014e882), 2024-03-21 | MMC Works (Márcio Meireles) | CC Attribution [R] | Não informado | Interior e mecânica simples [R]; rodas separadas segundo [projeto de terceiro](https://github.com/lgm500338/velotex-3d/pull/1) [A] | Sim | **7** |
| [Sports Car Highpoly](https://sketchfab.com/3d-models/sports-car-highpoly-b7fda87c2571485c813794eb4677fa02), 2017-11-07 | Renafox | CC Attribution [R]; o [blog do desafio](https://sketchfab.com/blogs/community/sketchfab-texturing-challenge-sports-car/) cita BY-SA | 657,6 mil (a [base](https://sketchfab.com/3d-models/sketchfab-texturing-challenge-sports-car-base-63b728d04de74575bc1c8029da8946f3) tem 5,7 mil) [R] | Não informado | Sim | **6** |
| [V12 Goblin](https://sketchfab.com/3d-models/fictional-supercar-v12-goblin-0a20e49ad5774d778567cb5c3f345786), 2016-08-10 | ollitei (Olli Teittinen) | CC Attribution [R] | 86,6 mil [R] | **Sem interior** [R] | Sim | **5** |
| [Concept Car 037](https://sketchfab.com/3d-models/free-concept-car-037-public-domain-cc0-646a3a31b0224379b6e767abc34d58dd) e [033](https://sketchfab.com/3d-models/free-concept-car-033-public-domain-cc0-58f9d30f8e734de8ba05fa64e0e6584a), sem data | Unity Fan | Texto do autor diz CC0 [R] | 198,3 mil e 219,3 mil [R] | Não informado | Sim | **5** |
| [Free Low Poly Vehicles Pack](https://opengameart.org/content/free-low-poly-vehicles-pack), sem data | Não informado | CC0 [R] | Low poly | Rodas separadas [R] | Não verificado | **3** |

**Unity Fan:** nas páginas do [004](https://sketchfab.com/3d-models/free-concept-car-004-public-domain-cc0-4cba124633eb494eadc3bb0c4660ad7e) e do 050, o campo de licença mostra "Free Standard", enquanto a descrição do autor diz CC0 **[R]**. Guarde uma captura da descrição se usar um deles.

**Poly Haven e Blend Swap:** o Poly Haven só trouxe um [carro coberto por lona](https://polyhaven.com/a/covered_car) (13 mil triângulos, CC0), bom como objeto de cenário. No Blend Swap não apareceu nenhum cupê original detalhado **[R]**.

### 3.3 Lista B: realistas, inspirados em carros reais (decisão do dono no Gate 1)

Todos ficam no Sketchfab, exigem login e estão em **[R]**. A coluna "Autoria" resume os sinais de que o modelo é trabalho próprio.

| Modelo e página | Autor | Licença exibida | Triângulos | Interior | Autoria | Nota |
|---|---|---|---|---|---|---|
| [JDM style Drift Car](https://sketchfab.com/3d-models/jdm-style-drift-car-67613c6c3f8941479fb38b2c3506d319), 2020-08 | SpatialNeglect | CC Attribution | 424 mil | **Interior, motor e peças de tuning** | Razoável: a mesma conta tem o Supra de origem e o indica como versão irmã | **8** |
| [Toyota AE86 Black Limited Kouki](https://sketchfab.com/3d-models/toyota-ae86-black-limited-kouki-80854ba302034431b517f523db328129), sem data | Martin Trafas | CC Attribution | 710 mil | Sim, com portas incompletas | Razoável: o autor descreve as limitações | **7** |
| [Mazda RX-7](https://sketchfab.com/3d-models/mazda-rx-7-45cb02e634ed477a9a04bb19813443f2), sem data | wallon | CC Attribution | 361,5 mil | Não citado; marcado "exterior" | Boa: feito no Blender e Substance para praticar | **7** |
| [Nissan Silvia S13 [Updated]](https://sketchfab.com/3d-models/nissan-silvia-s13-updated-e398ad20e83d42e581ab43438d5b6e49), 2023-08-04 | Lexyc16; interior de myedsu | **CC BY-NC** | 31,5 mil | Sim | Boa: "made by me" | **6** |
| [Mazda RX-7 FC3S remake](https://sketchfab.com/3d-models/mazda-rx-7-fc3s-akagis-white-comet-remake-de2dd3c49fc8467aa8af0ec934a40c15), 2023-04 | Myedsu, sobre base de Lexyc16 | CC Attribution | 146 mil | Não informado | Boa; visual de carro de anime a remover | **6** |
| [Toyota Supra](https://sketchfab.com/3d-models/toyota-supra-16ab211659114ad1bf45095a67c0d325), 2020-08-09 | SpatialNeglect | **CC BY-NC** | 172 mil | O autor indica a versão acima para interior e motor | Razoável | **6** |
| [Nissan Silvia S15](https://sketchfab.com/3d-models/nissan-silvia-s15-484b546f73774673b78fb6376e4956bf), sem data | Mfdoom | CC Attribution | 386,6 mil | Não informado | Fraca: só diz "made by blender 3d" | **4** |

**Dá para tirar emblema e nome?**

- **Nome:** sim, em todos. Basta renomear arquivo e nós e usar o nome fictício no jogo. O crédito ao autor ainda precisa citar o título original.
- **Emblemas:** normalmente sim, se forem malha separada ou textura. Se estiverem esculpidos na carroceria, exigem edição no Blender. Não verifiquei em nenhum arquivo da Lista B.
- **Desenho da carroceria:** continua reconhecível mesmo sem emblema. Para uso local o risco prático é baixo **[H]**; para publicar, trocar faróis, grade e para-choques ou voltar para a Lista A.

### 3.4 Descartados

| Modelo | Motivo |
|---|---|
| [Alfa Romeo 33 Stradale](https://sketchfab.com/3d-models/1968-alfa-romeo-33-stradale-b8694795cdc6497fb8937f66457505a9) | A página diz que modelo e texturas vêm de Forza Motorsport 4 |
| [Cobretti GT500](https://sketchfab.com/3d-models/cobretti-gt500-26542d66454b4d6d99dd3aa7ae27bf20) | Descrito como carro do jogo Split/Second |
| [M4 G82 M Performance](https://sketchfab.com/3d-models/2021-bmw-m4-g82-coupe-m-performance-9ee2e82650614df6affaf69806973342) e [RX-7 FC3S](https://sketchfab.com/3d-models/1989-mazda-savanna-rx-7-infini-iii-fc3s-3d2746f5446344628ce1559044ca3572), Ddiaz Design | Baseados em modelos de CSR2 e de Need For Speed Mobile |
| ["coupe" e "custom coupe"](https://sketchfab.com/3d-models/coupe-burnout-2-7304491fcf0147908f26df0d59519074), amogusstrikesback2 | Extraídos da série Burnout |
| [Silvia 180SX](https://sketchfab.com/3d-models/nissan-silvia-180sx-free-eb3b4310304948ec8eaa4447080d2380), Black Snow | "The base of this model is taken from the files", sem dizer de onde |
| [Ferrari 250 GTO](https://sketchfab.com/3d-models/ferrari-250-gto-wwwvecarzcom-8cc6b4f13e5c4b179e39009a164fdcb4) | Vem de Facebook, VK e MediaFire, segundo a própria página |
| [BMW E30 (PolyNeast)](https://sketchfab.com/3d-models/bmw-e30-coupe-1990-ultra-realistic-3d-car-model-2d8db679e84b47929309f02f62ec8e56) e [BMW M4 (Sloftm_Carz)](https://sketchfab.com/3d-models/bmw-m4-g82-coupe-free-high-detail-8704e302e4214c849bc607edb294be8a) | Sem prova de rip, mas com 2,3 e 1,5 milhões de triângulos e nenhuma origem citada. O perfil da PolyNeast fala em personagens estilizados |
| [Supra (Jiaxing)](https://sketchfab.com/3d-models/toyota-supra-b7616ec43ecf4ffd8ed810d94f15eea6) | Modificação de modelo de terceiro; cadeia de licença não verificada |
| `ferrari.glb` do [exemplo do three.js](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_materials_car.html) | Baixa sem login (1,7 MB) e tem rodas separadas, mas é uma Ferrari 458 e o exemplo não declara a licença |

**Sinais de rip:** citação de jogo no texto ou nas tags; conta com dezenas de carros de marcas diferentes; texto genérico sem processo de criação; "créditos aos donos"; malha enorme sem wireframe; nomes internos de motor de jogo.

### 3.5 Decisão recomendada

| Posição | Carro | Quando usar |
|---|---|---|
| 1º, favorito | CarConcept | Agora: destrava física, câmera e materiais sem depender do dono |
| 2º | JDM style Drift Car | Se o dono baixar, gostar e o arquivo passar na checagem abaixo |
| Plano B | Cupê por código | Se nenhum passar ou se o jogo for publicado com exigência de arte 100% original |

Para o carro ser trocável, o jogo deve ler um arquivo de configuração com caminho, escala, nomes dos nós das rodas e materiais.

**Checagem do 2º (cerca de 10 itens rápidos, feita com o arquivo em mãos):** licença na página; captura da página; descrição e comentários sem menção a jogo; rodas em malhas separadas; pivô no cubo; emblemas isoláveis; texturas presentes; triângulos após simplificar abaixo de 120 mil; vidro como material separado; faróis e lanternas isoláveis.

**Plano B, em linhas gerais [H]:** carroceria por seções transversais suavizadas, arcos de roda recortados, vidros separados, rodas por revolução e pintura com clearcoat. Alvo de 15 a 30 mil triângulos e menos de 0,5 MB, ou geração em tempo de carga. Proporção de cupê 2+2 com motor dianteiro: 4,45 m x 1,82 m x 1,30 m, entre-eixos de 2,58 m.

### 3.6 Compressão medida no CarConcept [M]

Ferramenta: `@gltf-transform/cli` 4.5.1, texturas WebP limitadas a 1024 px. Não abri os resultados em um renderizador, então **a qualidade visual não foi conferida**.

| Versão | Bytes | Triângulos | Nós das rodas |
|---|---|---|---|
| Original GLB | 11.778.688 | 213.347 | 4 |
| Meshopt, sem simplificar | 2.580.420 | 213.347 | 4 |
| Meshopt, simplificado (erro 0,0005) | 1.685.252 | 92.026 | 4 |
| Draco, simplificado (erro 0,0005) | 1.099.056 | 92.026 | 4 |
| Meshopt, opções padrão do `optimize` | 2.366.904 | 213.347 | **perdidos** |

**Armadilha:** o `optimize` padrão une malhas e apaga os grupos das rodas. Use `--join false --flatten false --instance false --palette false`. O custo são 109 chamadas de desenho; depois, unir à mão só as peças fixas da carroceria.

## 4. Prioridade 2: cenário

### 4.1 Licença por site

| Site | Licença oficial | Observação | Login |
|---|---|---|---|
| [Poly Haven](https://polyhaven.com/license) | CC0 para todos os assets [R] | Não vale para logos e textos do site. HDRIs marcados como "vault" podem não estar liberados | Não verificado |
| [ambientCG](https://docs.ambientcg.com/license/) | CC0 1.0 [R] | Algumas páginas dizem só "Public Domain" | Não verificado |
| [Kenney](https://kenney.nl/support) | CC0 [R] | Low poly de cor chapada | Não verificado |
| [Quaternius](https://quaternius.com/faq.html) | **Varia por kit: CC0 ou "QAL"** [R] | QAL proíbe revenda direta. Conferir o `.txt` de cada download | Não verificado |
| [@pmndrs/assets](https://github.com/pmndrs/assets) 1.7.0 (npm) | CC0-1.0 [A] | HDRIs do Poly Haven reduzidos | Não |

### 4.2 HDRIs

| Uso | HDRI | O que o resumo descreve | Status |
|---|---|---|---|
| Seco, entardecer (1ª opção) | [Golden Bay](https://polyhaven.com/a/golden_bay), Greg Zaal, sem data | Orla à noitinha, postes dourados refletidos na água | CC0 [R], sem aviso de vault |
| Seco, sol baixo | [Evening Road 01](https://polyhaven.com/a/evening_road_01) e [Pure Sky](https://polyhaven.com/a/evening_road_01_puresky), sem data | Sol baixo, horizonte quente, estrada | CC0 [R] |
| Molhado, noite | [Shanghai Bund](https://polyhaven.com/a/shanghai_bund), sem data | Orla urbana com neon e reflexos no rio | CC0 [R]; mostra cidade real: usar borrado, só como reflexo |
| Noite chuvosa | [Vignaioli Night](https://polyhaven.com/a/vignaioli_night), sem data | Praça com chuva e pedra molhada | CC0 [R] |
| Protótipo imediato | `sunset`, `night`, `venice`, `city` do @pmndrs/assets | 512 x 256, entre 133 e 184 KB cada | CC0 [A][M] |

- **Evite por enquanto:** Noordhoek Sunset, Alkantstrand Sunset, Thompson's Bay Dawn, Festival Island Dusk e Ingwe Beach Dusk 2 aparecem como "vault" **[R]**.
- **Recomendação:** céu visível por shader (gradiente, sol, nuvens leves) e HDRI só para iluminação e reflexo. Assim, 1K basta e nenhuma cidade real aparece no fundo. Um HDR de 1K do Poly Haven ocupa cerca de 1,4 MB (`venice_sunset_1k.hdr`, 1.397.783 bytes) **[M]**.

### 4.3 Texturas PBR

| Superfície | Candidata | Licença |
|---|---|---|
| Asfalto do circuito | [Asphalt 02](https://polyhaven.com/a/asphalt_02) (Rob Tuytel) ou [Clean Asphalt](https://polyhaven.com/a/clean_asphalt) (Dimitrios Savva) | CC0 [R] |
| Asfalto do pátio | [Asphalt Track](https://polyhaven.com/a/asphalt_track) (Dimitrios Savva), 2 m de largura | CC0 [R] |
| Variação em larga escala | [Aerial Asphalt 01](https://polyhaven.com/a/aerial_asphalt_01) (Rob Tuytel), 30 m | CC0 [R] |
| Calçada | [Concrete Pavement 02](https://polyhaven.com/a/concrete_pavement_02) (Charlotte Baglioni) | CC0 [R] |
| Concreto | [Concrete 049](https://ambientcg.com/view?id=Concrete049) | CC0 pela licença do site [R] |
| Pintura de pista | [Road Lines 031 C](https://ambientcg.com/view?id=RoadLines031C) ou decalques por código | CC0 pela licença do site [R] |
| Janelas noturnas | [Facade 011](https://ambientcg.com/view?id=Facade011) e [015 a 017](https://ambientcg.com/view?id=Facade015) | CC0 ou "Public Domain" [R] |

**Asfalto molhado:** mesma textura do seco com shader que reduz a rugosidade, escurece a cor base e usa uma máscara de poças por ruído. Isso evita baixar outro conjunto e garante a mesma pista nos dois climas. O alcance do reflexo (SSR, planar ou só HDRI) depende do agente de renderização.

### 4.4 Modelos de cenário

| Item | Candidato | Licença | Decisão |
|---|---|---|---|
| Palmeira próxima | [Realistic Palm Tree 4 Free](https://sketchfab.com/3d-models/realistic-palm-tree-4-free-917c18d6b2d04d33950dea6e20bc074f), Next Spring, 8,1 mil triângulos | CC Attribution [R], login | 1ª opção |
| Palmeira sem login | Tronco por curva e folhas em cartões, por código | Própria | Plano B |
| Barreira de concreto | [Concrete Road Barrier 02](https://polyhaven.com/a/concrete_road_barrier_02), 43 mil triângulos | CC0 [R] | Simplificar para cerca de 500 e assar o normal map |
| Poste | [Street Lamp 01](https://polyhaven.com/a/street_lamp_01), 31 mil triângulos, ferro ornamentado | CC0 [R] | Estilo antigo; preferir poste moderno por código |
| Cone | [Traffic Cone Low-poly PBR](https://sketchfab.com/3d-models/traffic-cone-low-poly-pbr-05d3184730f942a3a94465b72dfc766d), MaX3Dd, 700 triângulos | CC-BY [R], login | Por código também resolve |
| Guard-rail, placas, muretas | Nada adequado encontrado | n/a | Por código, com arte própria |
| Prédios | [City Kit Commercial](https://kenney.nl/assets/city-kit-commercial), Kenney, 50 arquivos | CC0 [R] | Só protótipo |

O pack "Traffic Cones" de NotAnotherApocalypticCo mostra CC-BY, mas proíbe redistribuição no texto **[R]**. É contraditório: fora.

### 4.5 Coerência de estilo

O carro tem pintura metálica com clearcoat e interior completo. Ao lado de prédios de cor chapada, ele parece colado na cena.

| Opção | Coerência | Esforço | Tamanho | Avaliação |
|---|---|---|---|---|
| A. Só packs low poly | Baixa | Baixo | Muito pequeno | Só protótipo |
| B. Low poly com materiais PBR trocados | Média | Médio | Pequeno | Reserva; as proporções de brinquedo continuam |
| **C. Cidade procedural, PBR e janelas emissivas** | **Alta** | Médio a alto | Pequeno | **Recomendada** |
| D. Prédios realistas de autores variados | Irregular | Alto | Grande | Não recomendada |

Regras para a opção C: escala real (andar de 3 m, porta de 2,1 m); detalhe concentrado nos primeiros 6 m de altura; no máximo 6 materiais de fachada; janelas com intensidade e cor variadas por instância; mesma densidade de textura perto da pista; neblina leve para unir o fundo. À noite, luz e reflexo escondem a simplicidade das fachadas; **o entardecer seco é o teste mais difícil** e deve ser validado primeiro.

## 5. Prioridade 3: som

### 5.1 Candidatos

| Som | Fonte | Licença | Observação |
|---|---|---|---|
| Motor, loops | [racing car engine sound loops](https://opengameart.org/content/racing-car-engine-sound-loops), domasx2 | CC0 [R] | 6 WAV que diferem **só no tom**; não são rotações reais |
| Motor, aceleração | [457560](https://freesound.org/people/florianreichelt/sounds/457560/), florianreichelt | CC0 [R] | Aceleração contínua, sem rotação fixa |
| Motor, contato | [669618](https://freesound.org/people/TheLittleCrow/sounds/669618/), TheLittleCrow | Tag "cc0"; não confirmada | Mini Cooper S, quatro cilindros turbo |
| Pneu | [71736](https://freesound.org/s/71736/), [71737](https://freesound.org/s/71737/), [71738](https://freesound.org/people/audible-edge/sounds/71738/) e [71739](https://freesound.org/s/71739/), audible-edge, 2009-04-25 | CC0 [R] | 10 a 16 s em curva forte: **melhor base** |
| Pneu em loop pronto | [Car tire squeal skid loop](https://opengameart.org/content/car-tire-squeal-skid-loop), Tom Haigh, 2012-02-22 | CC-BY 3.0 [R] | Exige crédito |
| Batida | [237375](https://freesound.org/people/squareal/sounds/237375/), squareal; [332056](https://freesound.org/people/qubodup/sounds/332056/), qubodup | CC0 [R] | Evitar o 67617: a nota do autor cita fonte NC ou do YouTube |
| Mar | [531015](https://freesound.org/people/Noted451/sounds/531015/), Noted451 | CC0 [R] | Ambiente costeiro |
| Cidade à noite | [641211](https://freesound.org/people/puppetmaster685719/sounds/641211/), puppetmaster685719 | CC0 [R] | Trânsito e cães |
| Vento | Ruído filtrado por código | Própria | Volume e filtro pela velocidade |

Baixar do Freesound deve exigir conta **[H]**; confirmar na página.

**Sonniss GDC:** a [licença atual](https://sonniss.com/gdc-bundle-license/) (2.0, vigente desde 2026-08-27) permite uso em projetos sem crédito, mas proíbe repassar os sons como sons e treinar IA com eles **[R]**. O jogo pode usá-los, mas **não devem entrar soltos em repositório público**. Fica como reserva.

### 5.2 Motor: gravação ou síntese

| Critério | Loops gravados por rotação | Síntese em AudioWorklet |
|---|---|---|
| Realismo | Alto com boa gravação; **não achei uma CC0** | Médio; depende do ajuste |
| Resposta a giro, carga e corte | Boa com camadas; emendas audíveis | Contínua |
| Tamanho | 1 a 3 MB [H] | Quase zero |
| Risco | Licença e emendas | Soar artificial; estalos se o processamento atrasar |

**Recomendação:** síntese para o motor e gravações para o resto. Referência de código: [engine-sound-generator](https://github.com/Antonio-R1/engine-sound-generator), licença MIT, © 2021-2022, com versão em AudioWorklet **[A]**. Se soar artificial no playtest, somar uma camada gravada baixa como textura.

## 6. Orçamento de tamanho

Carga inicial = pátio de treino, clima seco, até poder dirigir. Fora o carro e os HDRIs, os números são metas **[H]**.

| Categoria | Inicial | Depois, em segundo plano | Formato |
|---|---|---|---|
| Código, física WASM, decodificadores | 3,0 MB | n/a | JS e WASM com Brotli |
| Carro | 3,0 MB (medido: 1,7) | n/a | GLB com Meshopt; KTX2 ou WebP |
| Luz ambiente | 1,5 MB | 1,5 MB (noite) | HDR 1K ou EXR reduzido |
| Texturas de piso e cenário | 8,0 MB | 12 MB | KTX2: UASTC em normal e rugosidade, ETC1S em cor |
| Geometria do cenário | 4,0 MB | 6 MB | GLB com Meshopt, instanciado |
| Som | 3,0 MB | 2 MB | Opus ou AAC; mono para efeitos |
| Reserva | 2,5 MB | n/a | |
| **Total** | **25,0 MB** | **21,5 MB** | |

- A divisão UASTC e ETC1S é a mesma usada no CarConcept oficial **[A]** e no [guia KTX da Khronos](https://github.com/KhronosGroup/3D-Formats-Guidelines/blob/main/KTXArtistGuide.md) **[R]**.
- KTX2 economiza memória de vídeo, não necessariamente download. Se os 25 MB apertarem, WebP nas cores e KTX2 só nos mapas grandes.
- Meshopt em vez de Draco: arquivo um pouco maior, decodificador mais leve **[H]**.
- Texturas de 2K só para asfalto e carro; 1K no resto. Nada em 4K ou 8K.

## 7. Modelo do `ASSETS_LICENSES.md`

Uma linha por asset, criada no mesmo commit que adiciona o arquivo. Sem linha, o asset não entra.

```markdown
| ID | Arquivo no projeto | Título original | Autor | URL da página | Licença (texto exato) | NC? | SA? | Baixado em | SHA-256 do original | Mudanças | Evidência |
|---|---|---|---|---|---|---|---|---|---|---|---|
| car-01 | public/models/car.glb | Car Concept | Eric Chadwick / © 2024 Darmstadt Graphics Group GmbH | https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept | CC-BY 4.0 | não | não | AAAA-MM-DD | (hash) | Logos removidos; simplificado; Meshopt; renomeado | docs/licenses/car-01.md |
```

Crédito na tela "Créditos" do jogo:

> "Car Concept", de Eric Chadwick, © 2024 Darmstadt Graphics Group GmbH, licença CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/). Modificado: logos removidos, geometria simplificada e cores alteradas. Baseado em modelo de domínio público de Unity Fan. Sem endosso dos autores.

Regras: guardar cópia ou captura da página no dia do download; nunca versionar sons da Sonniss em repositório público; antes de publicar, filtrar `NC? = sim` e rever.

## 8. Direção de arte

**Conceito:** cidade portuária tropical que respira maresia. De dia, concreto claro queimado de sol e mar no fim da rua. À noite, a chuva acabou de parar e o chão vira espelho. Nada de imitar cidade ou jogo existente.

**Cidade:** Porto Jaçuí. **Pátio:** Pátio da Salina, antigo terminal de sal. **Circuito:** Volta do Farol Velho.
**Carro:** Kaburé GT, do nome da coruja caburé. Emblema próprio: dois círculos e um traço em V.
**Neons:** Ondalume (hotel), Zumbiri (casa de som), Pixuri (lanchonete), Borrax (pneus).

| Uso | Seco, entardecer | Molhado, noite |
|---|---|---|
| Céu alto | `#3E5C8A` | `#0B1020` |
| Horizonte | `#F2A65A` | `#2A2F4F` |
| Luz principal | `#FFC98A` | `#FFB46B` (postes) |
| Sombra e ambiente | `#5B6E91` | `#16213A` |
| Asfalto | `#4A4A4D` | `#17191E` |
| Fachadas | `#E8DCC4`, `#C96F4A` | as mesmas, escurecidas |
| Destaque 1 | `#1FA3A3` (mar) | `#19E3D2` (neon) |
| Destaque 2 | `#D9483B` (faixas) | `#FF3D8B` (neon) |
| Interface | `#F7F3E9` sobre `#14171F` | igual |

**Luz.** Seco: sol a 8 a 12 graus, sombras longas apontando para a pista, contraste alto. Molhado: luz quente dos postes para leitura da pista e neon frio nas laterais; o neon nunca fica na linha de corrida, para não esconder o traçado.
**Materiais.** Asfalto com remendos e marcas de pneu; concreto manchado de maresia; metal com ferrugem leve; pintura do carro em tangerina queimada `#D9622B`, que se destaca nos dois climas.
**Fumaça de pneu.** Clara e densa no seco; no molhado, vira névoa de água.

**Checagem dos nomes:** uma busca simples para cada grupo não achou marca, carro ou cidade com esses nomes **[R]**, mas os resultados foram genéricos, o que é prova fraca. "Maréluz" foi descartado por ser próximo de Mariluz, localidade e hotel reais. Falta consultar o INPI se o jogo for publicado.

## 9. Riscos

| Risco | Chance | Impacto | Resposta |
|---|---|---|---|
| Modelo do Sketchfab ser rip com licença inválida | Média | Alto | Checagem 3.5; na dúvida, CarConcept |
| CarConcept não agradar como carro de drift | Média | Médio | Carro trocável; decisão no Gate 1 |
| Logos da Khronos ficarem no jogo | Baixa | Médio | Teste que falha se as texturas originais estiverem no build |
| Compressão apagar os nós das rodas | Alta com opções padrão | Alto | Opções da seção 3.6 e teste dos 4 nós |
| Cidade procedural parecer vazia de dia | Média | Alto | Protótipo de um quarteirão ao entardecer antes de escalar |
| Motor sintetizado soar artificial | Média | Médio | Camada gravada; playtest de 5 minutos |
| Texturas passarem de 8 MB | Média | Médio | 1K por padrão; carga em duas etapas |

## 10. TODOs de verificação

TODO-A1 a A3 são do dono, no Gate 1. Os demais são da equipe.

- [ ] TODO-A1: escolher entre CarConcept e um carro da Lista B.
- [ ] TODO-A2: se for a Lista B, criar conta no Sketchfab, baixar em glTF e guardar captura da página. Todos os da Lista B exigem login; a [documentação da API](https://sketchfab.com/developers/download-api) confirma a exigência para downloads via API [R].
- [ ] TODO-A3: aprovar nomes, paleta e cor do carro.
- [ ] TODO-A4: abrir a página de cada asset [R] escolhido e confirmar licença, autor e data.
- [ ] TODO-A5: confirmar que Golden Bay, Evening Road 01 e Shanghai Bund baixam sem apoio pago.
- [ ] TODO-A6: aplicar a checagem 3.5 ao carro da Lista B e ouvir os sons de pneu e motor para ver se dão loop.
- [ ] TODO-A7: resolver a divergência CC-BY e CC-BY-SA do modelo de Renafox, se ele for considerado.
- [ ] TODO-A8: remover os logos do CarConcept e conferir em imagem de todos os ângulos.
- [ ] TODO-A9: conferir visualmente a versão de 92 mil triângulos.
- [ ] TODO-A10: medir o CarConcept com KTX2 e geometria simplificada.
- [ ] TODO-A11: medir FPS e memória de vídeo na máquina do dono; este ambiente não tem GPU.
- [ ] TODO-A12: consultar os nomes no INPI, só se for publicar.

## 11. Fontes principais

Os links dos demais assets estão nas tabelas.

| Fonte | Data | Como foi vista | Confiança |
|---|---|---|---|
| [CarConcept: README, LICENSE.md, metadata.json, glTF](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept) | © 2024 | Lida e medida | Alta |
| [Créditos do velotex-3d](https://github.com/lgm500338/velotex-3d/blob/main/CREDITS.md), que cita MMC Works, V12 Goblin e Concept Car 050 | Sem data | Lida; fonte secundária | Média |
| [@pmndrs/assets](https://github.com/pmndrs/assets) | 2026-11-11 | Pacote npm inspecionado | Alta |
| [engine-sound-generator](https://github.com/Antonio-R1/engine-sound-generator) | 2021-2022 | README e LICENSE lidos | Alta |
| [three.js, exemplo do carro](https://github.com/mrdoob/three.js/blob/dev/examples/webgl_materials_car.html) | Sem data | Código lido | Alta |
| [Poly Haven](https://polyhaven.com/license), [ambientCG](https://docs.ambientcg.com/license/), [Kenney](https://kenney.nl/support), [Quaternius](https://quaternius.com/faq.html) | Sem data | Resumo da busca | Média |
| [Sonniss, licença 2.0](https://sonniss.com/gdc-bundle-license/) | 2026-08-27 | Resumo da busca | Média |
| Sketchfab, Freesound e OpenGameArt, páginas individuais | Nas tabelas | Resumo da busca | Média ou baixa |

## 12. Adendo do líder: conferência na origem (2026-12-25)

Feita depois que o dono liberou Poly Haven (API), Kenney, Quaternius e ambientCG na rede. **Prevalece sobre as marcas [R]** das seções 4.1 a 4.4.

| Site | O que foi aberto | Resultado |
|---|---|---|
| ambientCG | Páginas de Concrete 049, Road Lines 031 C e Facade 011 | "All assets are released under the Creative Commons CC0 license". **Confirmado.** Facade 015 e 017 abriram, mas o texto não foi lido |
| Kenney | Página de suporte e do City Kit Commercial | CC0. **Confirmado** |
| Quaternius | FAQ | "CC0 or the QAL License" por kit. **Confirmado**; conferir o kit se algum for usado |
| Poly Haven | API oficial | Autor, data e tamanho **confirmados**. A API não informa a licença; a página `polyhaven.com/license` **continua não aberta** |

| Poly Haven | Autor | Publicação | 1K |
|---|---|---|---|
| Golden Bay | Greg Zaal | 2024-01-17 | HDR 1,41 MB |
| Evening Road 01 | Sergej Majboroda | 2019-10-21 | HDR 1,58 MB |
| Evening Road 01 (Pure Sky) | Jarod Guest, Sergej Majboroda | 2023-03-04 | HDR 1,31 MB |
| Shanghai Bund | Greg Zaal | 2018-06-11 | HDR 1,64 MB |
| Vignaioli Night | Greg Zaal, Rico Cilliers | 2018-02-06 | HDR 1,70 MB |
| Asphalt 02 | Rob Tuytel | 2020-08-06 | cor 0,73, normal 1,24, ARM 0,30 MB (JPG) |
| Clean Asphalt | Dimitrios Savva | 2026-01-13 | cor 0,70, normal 0,78, ARM 0,76 MB |
| Asphalt Track | Dimitrios Savva | 2024-08-01 | cor 0,86, normal 0,83, ARM 0,53 MB |
| Aerial Asphalt 01 | Rob Tuytel | 2020-08-10 | cor 0,64, normal 0,56, ARM 0,17 MB |
| Concrete Pavement 02 | Charlotte Baglioni | 2024-03-29 | cor 1,05, normal 1,21, ARM 0,61 MB |
| Concrete Road Barrier 02 | Amal Kumar | 2023-11-17 | 42.578 polígonos |
| Street Lamp 01 | Josh Dean | 2023-10-20 | 30.610 polígonos |

A API lista um arquivo de download para todos os itens da tabela, sem marca de "vault" ou acesso antecipado na resposta. Nenhum arquivo foi baixado. Sketchfab, Freesound e OpenGameArt seguem não conferidos.
