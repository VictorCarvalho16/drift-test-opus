# Conversão do carro

Gera `public/assets/car.glb` a partir do USDZ do "JDM style Drift Car" (SpatialNeglect, CC BY 4.0). O original não vai para o Git.

```
unzip JDM_style_Drift_Car.usdz -d /tmp/jdm
pip install usd-core numpy pillow
python -I usdz2gltf.py /tmp/jdm /tmp/jdm-gltf
(cd ../../spikes && npm ci)
node compress.mjs /tmp/jdm-gltf/car.gltf ../../public/assets/car.glb
```

As regiões com marcas estão na função `clean`. Com outra versão do arquivo, confira as texturas de novo: as posições podem mudar.
