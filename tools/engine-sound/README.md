# Som do motor, dos pneus e das batidas

`build.py` gera `public/assets/sound.mp3` e `src/audio/bank.json` a partir de sete gravações do Freesound. Autores e licenças em `ASSETS_LICENSES.md`.

```
python -I tools/engine-sound/build.py <pasta com os originais> .
```

Precisa de Python 3 com NumPy e do `ffmpeg`. Os originais ficam fora do Git: são as prévias em MP3 das páginas, com o nome que o site dá (`496171_1784475.mp3` etc.).

O que ele faz com o motor:
1. Segue a nota das explosões ao longo da gravação e descobre a rotação em cada instante.
2. Reamostra trechos curtos para rotação constante e emenda ciclos inteiros, em fase, até 1,5 s.
3. Separa o que se repete a cada ciclo (motor) do resto (ventilador do dinamômetro) e baixa o resto.
4. Reforça graves e médios, corta chiado e satura de leve.

Os pneus (`squeal` no seco, `water` no molhado) são laços de ruído contínuo com volume igualado; o jogo muda afinação e volume.

As batidas são cortes curtos. A pancada surda (`thump`) e o cone são sintetizados.

**Simplificações:** abaixo de 2.100 rpm o som vem de outro motor Toyota de 6 cilindros em linha, sem turbo. A rotação é deduzida da nota (três explosões por volta), não medida.
