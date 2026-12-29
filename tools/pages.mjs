// A tabela do repositório é a fonte única dos créditos completos da publicação.
import { copyFileSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';

// O preview compartilhado usa a própria captura do README, fora do download inicial do jogo.
copyFileSync('docs/evidence/aftergrip-desktop.jpg', 'dist/aftergrip.jpg');

const read = (path) => readFileSync(path, 'utf8');
const rows = read('ASSETS_LICENSES.md')
  .split('\n')
  .filter((line) => /^\| (car|som|tex|font|brand)-/.test(line))
  .map((line) =>
    line
      .split('|')
      .slice(1, -1)
      .map((field) => field.trim()),
  );
for (const file of readdirSync('public', { recursive: true, encoding: 'utf8' })) {
  if (!/^(assets|brand)\//.test(file) || !/\.[^/]+$/.test(file)) continue;
  const path = 'public/' + file;
  if (
    !rows.some(
      ([, source]) =>
        source.includes('`' + path + '`') ||
        source.includes('`' + path.replace(/-\d+\.ktx2$/, '-*.ktx2') + '`'),
    )
  )
    throw new Error('Asset sem crédito: ' + path);
}
const html = (text) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replace(/\[([^\]]+)\]\(((?:https:\/\/|brand\/fonts\/)[^)"\s]+)\)/g, '<a href="$2">$1</a>')
    .replace('CC0 1.0', '<a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0</a>');
const cards = rows.map(([id, , title, author, source, license, , , , changes]) => {
  if (!title || !author || !source || !license || !changes) throw new Error('Crédito incompleto: ' + id);
  const terms = license
    .replace(/^MIT$/, '[MIT](https://github.com/VictorCarvalho16/drift-test-opus/blob/main/LICENSE)')
    .replace('](public/brand/fonts/', '](brand/fonts/');
  return `<article><h2>${html(title)}</h2><strong>${html(author)}</strong> · ${id === 'car-01' ? 'Somente protótipo · ' : ''}${html(source)}<p>${html(terms)}</p><p>${html(changes)}</p></article>`;
});
writeFileSync(
  'dist/creditos.html',
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Créditos · AFTERGRIP</title>
<link rel="icon" type="image/svg+xml" href="brand/assets/favicon.svg">
<style>
@font-face{font-family:Inter;src:url(brand/fonts/inter-latin-500-normal.woff2);font-weight:500;font-display:swap}
@font-face{font-family:Barlow;src:url(brand/fonts/barlow-condensed-latin-900-italic.woff2);font-weight:900;font-style:italic;font-display:swap}
body{background:#090b14;color:#d5e0ec;max-width:46rem;margin:auto;padding:2rem 6%;font:500 1rem/1.6 Inter,system-ui;overflow-wrap:anywhere}a{color:#52e5ff}article{border-top:1px solid #384758;padding:1rem 0}a:focus-visible{outline:3px solid #52e5ff;outline-offset:4px}h1{font:italic 900 clamp(2rem,7vw,3.5rem)/1.1 Barlow,sans-serif;text-transform:uppercase}h1,h2{line-height:1.2;color:white}h2{font-size:1.25rem}strong{color:#92e8d4}</style>
<a href="./"><img src="brand/assets/aftergrip.svg" alt="Jogar AFTERGRIP" width="208" height="30"></a><h1>Créditos e licenças</h1><p>O carro do jogo e da prévia de compartilhamento é uma adaptação de JDM style Drift Car, de SpatialNeglect. Agradecemos aos artistas que criaram os modelos, sons, texturas e fontes. As adaptações são do projeto AFTERGRIP. Os créditos não indicam endosso dos autores.</p>
<p><a href="licencas.txt">Código, fontes e bibliotecas</a> · <a href="https://github.com/VictorCarvalho16/drift-test-opus/blob/main/ASSETS_LICENSES.md">Inventário dos arquivos</a></p>${cards.join('\n')}</html>`,
);
const notices = [
  'LICENSE',
  ...readdirSync('dist/brand/fonts')
    .filter((file) => file.endsWith('.txt'))
    .map((file) => 'dist/brand/fonts/' + file),
  'node_modules/three/LICENSE',
  'node_modules/preact/LICENSE',
  'node_modules/valibot/LICENSE.md',
  'node_modules/@dimforge/rapier3d-deterministic-compat/LICENSE',
].map((path) => path + '\n' + read(path));
notices.push(
  'Basis Universal transcoder — Binomial LLC, Apache 2.0 (texto acima). https://github.com/BinomialLLC/basis_universal',
  'meshoptimizer — Copyright (C) 2016-2026, by Arseny Kapoulkine. MIT License (mesmos termos do código do jogo).',
);
writeFileSync('dist/licencas.txt', notices.join('\n\n'));
