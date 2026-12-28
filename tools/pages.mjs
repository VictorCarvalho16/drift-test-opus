// A tabela do repositório é a fonte única dos créditos completos da publicação.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';

const read = (path) => readFileSync(path, 'utf8');
const rows = read('ASSETS_LICENSES.md')
  .split('\n')
  .filter((line) => /^\| (car|som|tex)-/.test(line))
  .map((line) =>
    line
      .split('|')
      .slice(1, -1)
      .map((field) => field.trim()),
  );
for (const file of readdirSync('public/assets', { recursive: true, encoding: 'utf8' })) {
  if (!/\.[^/]+$/.test(file)) continue;
  const path = 'public/assets/' + file;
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
    .replace(/\[([^\]]+)\]\((https:\/\/[^)"\s]+)\)/g, '<a href="$2">$1</a>')
    .replace('CC0 1.0', '<a href="https://creativecommons.org/publicdomain/zero/1.0/">CC0 1.0</a>');
const cards = rows.map(([id, , title, author, source, license, , , , changes]) => {
  if (!title || !author || !source || !license || !changes) throw new Error('Crédito incompleto: ' + id);
  return `<article><h2>${html(title)}</h2><strong>${html(author)}</strong> · ${id === 'car-01' ? 'Somente protótipo · ' : ''}${html(source)}<p>${html(license)}</p><p>${html(changes)}</p></article>`;
});
writeFileSync(
  'dist/creditos.html',
  `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Créditos · Porto Jaçuí</title>
<style>body{background:#101924;color:#d5e0ec;max-width:46rem;margin:auto;padding:2rem 6%;font:1rem/1.6 system-ui}a{color:#ffb979}article{border-top:1px solid #384758;padding:1rem 0}h1,h2{line-height:1.2;color:white}h2{font-size:1.25rem}strong{color:#92e8d4}</style>
<a href="./">← Porto Jaçuí</a><h1>Créditos e licenças</h1><p>Agradecemos aos artistas que criaram os modelos, sons e texturas. As adaptações são do projeto Porto Jaçuí. Os créditos não indicam endosso dos autores.</p>
<p><a href="licencas.txt">Código e bibliotecas</a> · <a href="https://github.com/VictorCarvalho16/drift-test-opus/blob/main/ASSETS_LICENSES.md">Inventário dos arquivos</a></p>${cards.join('\n')}</html>`,
);
const notices = [
  'LICENSE',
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
