// Junta os mapas de cada superfície em uma textura só e grava em KTX2. Uso: ver README.md
// Canais: R e G = inclinação (direita e para baixo na imagem); B = rugosidade; A = tom. Todos centrados em 0,5.
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const [from, ktx = 'ktx', out = 'public/assets/textures'] = process.argv.slice(2);
if (!from) throw new Error('Informe a pasta com os JPG do Poly Haven.');
// `keep`: a maior mancha que fica, em fração do lado da foto
const SURFACES = [
  { name: 'asphalt', source: 'asphalt_track', sizes: [2048, 1024], keep: 1 / 5 },
  { name: 'plaster', source: 'painted_plaster_wall', sizes: [1024], keep: 1 / 2 },
  { name: 'concrete', source: 'concrete_wall_008', sizes: [1024], keep: 1 / 2 },
];

const read = (file, size) =>
  execFileSync(
    'ffmpeg',
    ['-v', 'error', '-i', file, '-vf', `scale=${size}:${size}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
    { maxBuffer: 1 << 28 },
  );
const linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const byte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));

/** Média em volta de cada ponto, dando a volta nas bordas: três passadas de caixa, quase uma gaussiana. */
function blur(src, n, radius) {
  let a = src;
  for (let pass = 0; pass < 6; pass++) {
    const [step, line] = pass % 2 ? [n, 1] : [1, n];
    const b = new Float32Array(a.length);
    for (let l = 0; l < n; l++) {
      const at = (i) => a[l * line + ((i + n) % n) * step];
      let sum = 0;
      for (let i = -radius; i <= radius; i++) sum += at(i);
      for (let i = 0; i < n; i++) {
        b[l * line + i * step] = sum / (radius * 2 + 1);
        sum += at(i + radius + 1) - at(i - radius);
      }
    }
    a = b;
  }
  return a;
}

mkdirSync(out, { recursive: true });
for (const { name, source, sizes, keep } of SURFACES)
  for (const n of sizes) {
    const map = (m) => read(join(from, `${source}_${m}.jpg`), n);
    const [color, normal, rough] = [map('Diffuse'), map('nor_gl'), map('Rough')];
    const px = n * n;
    const light = new Float32Array(px);
    const matte = new Float32Array(px);
    for (let i = 0; i < px; i++) {
      const c = (k) => linear(color[i * 3 + k] / 255);
      light[i] = 0.2126 * c(0) + 0.7152 * c(1) + 0.0722 * c(2);
      matte[i] = rough[i * 3] / 255;
    }
    // As manchas largas saem: são elas que denunciam a repetição. As do jogo entram pelo material
    const radius = Math.round((n * keep) / 2);
    const wide = blur(light, n, radius);
    const flat = blur(matte, n, radius);
    const data = Buffer.alloc(px * 4);
    let spread = 0;
    for (let i = 0; i < px; i++) {
      const tone = light[i] / wide[i];
      spread += (tone - 1) ** 2;
      data[i * 4] = normal[i * 3];
      data[i * 4 + 1] = 255 - normal[i * 3 + 1];
      data[i * 4 + 2] = byte(matte[i] - flat[i] + 0.5);
      data[i * 4 + 3] = byte(tone / 2);
    }
    const png = join(out, `${name}-${n}.png`);
    const file = join(out, `${name}-${n}.ktx2`);
    execFileSync(
      'ffmpeg',
      ['-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${n}x${n}`, '-i', '-', png],
      { input: data },
    );
    execFileSync(ktx, [
      'create', '--format', 'R8G8B8A8_UNORM', '--assign-tf', 'linear', '--assign-primaries', 'none',
      '--generate-mipmap', '--mipmap-wrap', 'wrap',
      '--encode', 'uastc', '--uastc-quality', '3', '--uastc-rdo', '--uastc-rdo-l', '0.5', '--uastc-rdo-m',
      '--zstd', '20', png, file,
    ]); // prettier-ignore
    rmSync(png);
    console.log(`${file}: ${(statSync(file).size / 1048576).toFixed(2)} MB, contraste ${Math.sqrt(spread / px).toFixed(3)}`);
  }
