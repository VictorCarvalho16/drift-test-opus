# Conversão do carro

Gera `public/assets/car.glb` a partir do GLB original do "JDM style Drift Car" (SpatialNeglect, CC BY 4.0), de 337 MB, com texturas de até 4096 px. O original não vai para o Git: fica em `.tmp/`.

Na raiz do projeto:

```
pip install numpy pillow
(cd spikes && npm ci)
python -I tools/car-jdm/glb2gltf.py .tmp/jdm_style_drift_car.glb .tmp/jdm-gltf
node tools/car-jdm/compress.mjs .tmp/jdm-gltf/car.gltf public/assets/car.glb
```

As regiões com marcas estão na função `clean`. Com outra versão do arquivo, confira as texturas de novo: as posições podem mudar.
