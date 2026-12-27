# Texturas das superfícies

Gera `public/assets/textures/*.ktx2` a partir de fotos do [Poly Haven](https://polyhaven.com) (CC0). Autores e hashes em `ASSETS_LICENSES.md`. Os originais não vão para o Git: ficam em `.tmp/`.

Precisa de `ffmpeg` e do `ktx`, do [KTX-Software](https://github.com/KhronosGroup/KTX-Software/releases) 4.4.2.

1. Baixe, em JPG de 2K, os mapas Diffuse, nor_gl e Rough de `asphalt_track`, `painted_plaster_wall` e `concrete_wall_008`. O endereço de cada um está em `https://api.polyhaven.com/files/<nome>`.
2. Salve como `<nome>_Diffuse.jpg`, `<nome>_nor_gl.jpg` e `<nome>_Rough.jpg` em `.tmp/textures/`.
3. Na raiz do projeto: `node tools/textures/build.mjs .tmp/textures [caminho do ktx]`

**O que sai.** Uma textura por superfície, em vez de três:

| Canal | Conteúdo |
|---|---|
| R e G | Inclinação para a direita e para baixo |
| B | Rugosidade |
| A | Tom: claro e escuro, sem a cor |

Tudo é relativo à média (0,5). A cor continua vindo do material, então a mesma foto de reboco serve a todos os prédios. As manchas largas da foto saem, porque são elas que denunciam a repetição.

A força do efeito é ajustada em `src/world/surface.ts` (`LOOK`), sem gerar nada de novo.
