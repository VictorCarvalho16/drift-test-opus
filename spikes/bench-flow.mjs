// Verifica só o FLUXO do medidor (5 configurações em sequência) em resolução mínima. Os números daqui não valem como desempenho.
import { createRequire } from 'node:module'; const { chromium } = createRequire('/')('playwright');
const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--disable-gpu-sandbox', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader'] });
const p = await b.newPage({ viewport: { width: 640, height: 400 } }); await p.goto('http://localhost:5179/02-render/index.html?bench=1&backend=webgpu&q=alto&w=96&h=54');
for (let i = 0; i < 100; i++) { await p.waitForTimeout(5000); const t = await p.evaluate(() => document.getElementById('t')?.textContent ?? '').catch(() => ''); if (t.startsWith('Pronto')) { console.log(t); break; } if (i % 6 === 0) console.log(i*5, 's', t.replace(/\n/g, ' | ').slice(0, 200)); } await b.close();
