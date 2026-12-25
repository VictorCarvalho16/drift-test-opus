/** Baixa um arquivo de `public/assets`. Na versão para artifact, ele vem como texto em base64. */
export async function fetchAsset(name: string): Promise<ArrayBuffer> {
  const text = import.meta.env.VITE_ASSETS_AS_JSON === 'sim';
  const r = await fetch(`${import.meta.env.BASE_URL}assets/${name}${text ? '.json' : ''}`);
  if (!r.ok) throw new Error(`${name} não baixou (${r.status})`);
  if (!text) return r.arrayBuffer();
  const [data] = (await r.json()) as [string];
  return Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer;
}
