/** Entrega um arquivo ao navegador, que o guarda na pasta de downloads. */
export function download(name: string, data: Blob): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(data);
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}

const two = (n: number): string => String(n).padStart(2, '0');
/** Nome com data e hora locais: ordena sozinho e não se repete. */
export const photoName = (d: Date): string =>
  `porto-jacui-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-` +
  `${two(d.getHours())}h${two(d.getMinutes())}m${two(d.getSeconds())}.png`;

export const toPng = (image: HTMLCanvasElement): Promise<Blob> =>
  new Promise((done, fail) =>
    image.toBlob((b) => (b ? done(b) : fail(new Error('o navegador não gerou a imagem'))), 'image/png'),
  );

/** No celular abre a folha de compartilhar, que é o caminho até a galeria; nos outros, baixa o arquivo. */
export async function deliver(
  name: string,
  png: Blob,
  touch: boolean,
): Promise<'baixou' | 'enviou' | 'desistiu'> {
  const files = [new File([png], name, { type: png.type })];
  if (touch && typeof navigator.canShare === 'function' && navigator.canShare({ files }))
    try {
      await navigator.share({ files });
      return 'enviou';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'desistiu';
      // Sem permissão para compartilhar aqui: baixa
    }
  download(name, png);
  return 'baixou';
}
