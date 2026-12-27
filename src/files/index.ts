/** Baixa um arquivo do build pelo endereço. Na versão para artifact, ele vem como texto em base64. */
export async function fetchFile(url: string): Promise<ArrayBuffer> {
  const text = import.meta.env.VITE_ASSETS_AS_JSON === 'sim';
  const r = await fetch(`${url}${text ? '.json' : ''}`);
  if (!r.ok) throw new Error(`${url} não baixou (${r.status})`);
  if (!text) return r.arrayBuffer();
  const [data] = (await r.json()) as [string];
  return Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer;
}

/** Baixa um arquivo de `public/assets`. */
export const fetchAsset = (name: string): Promise<ArrayBuffer> =>
  fetchFile(`${import.meta.env.BASE_URL}assets/${name}`);
