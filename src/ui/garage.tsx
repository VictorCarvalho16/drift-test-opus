import { useRef, useState } from 'preact/hooks';
import type { SetupParams } from '../contracts';
import { changesBetween, describeSetup } from './setup-info';
import type { MenuActions, MenuState } from './state';

/** Ajustes prontos, guardados com nome, e a troca entre aparelhos por texto ou arquivo. */
export function Garage({ s, a }: { s: MenuState; a: MenuActions }) {
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [shown, setShown] = useState<{ name: string; text: string } | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [copied, setCopied] = useState('');
  const area = useRef<HTMLTextAreaElement>(null);
  const show = (index: number | null, title: string): void => {
    setShown({ name: title, text: a.exportText(index) });
    setCopied('');
  };
  const copy = async (): Promise<void> => {
    area.current?.focus();
    area.current?.select();
    setCopied(
      (await a.copy(shown!.text))
        ? 'Copiado.'
        : 'O navegador não deixou copiar sozinho. O texto está selecionado: use Copiar do aparelho.',
    );
  };
  const same = (p: SetupParams): boolean => changesBetween(p, s.draft).length === 0;
  return (
    <>
      <h3>Ajustes prontos</h3>
      <div class="cards">
        {s.presets.map((p) => (
          <button
            key={p.id}
            aria-pressed={same(p.params)}
            class="card"
            onClick={() => a.draft({ ...p.params })}
          >
            <b>{p.name}</b>
            <span>{p.purpose}</span>
            {p.weather === 'molhado' && <span class="badge">para o molhado</span>}
          </button>
        ))}
      </div>
      <h3>Meus ajustes</h3>
      <form
        class="inline"
        onSubmit={(e) => {
          e.preventDefault();
          a.saveSetup(name);
          setName('');
        }}
      >
        <label>
          Nome do ajuste
          <input type="text" maxLength={60} value={name} onInput={(e) => setName(e.currentTarget.value)} />
        </label>
        <button type="submit" disabled={!name.trim()}>
          Guardar o ajuste da tela
        </button>
      </form>
      {s.garage.length === 0 ? (
        <p class="simplified">Você ainda não guardou nenhum. Eles ficam só neste navegador.</p>
      ) : (
        <ul class="garage">
          {s.garage.map((d, i) => (
            <li key={d.name}>
              <div>
                <b>{d.name}</b>
                <span>{describeSetup(d.params)}</span>
              </div>
              {asking === d.name ? (
                <>
                  <button
                    class="danger"
                    onClick={() => {
                      a.removeSetup(i);
                      setAsking(null);
                    }}
                  >
                    Apagar mesmo
                  </button>
                  <button onClick={() => setAsking(null)}>Não apagar</button>
                </>
              ) : (
                <>
                  <button
                    aria-label={`Usar ${d.name}`}
                    disabled={same(d.params)}
                    onClick={() => a.draft({ ...d.params })}
                  >
                    {same(d.params) ? 'Na tela' : 'Usar'}
                  </button>
                  <button aria-label={`Exportar ${d.name}`} onClick={() => show(i, d.name)}>
                    Exportar
                  </button>
                  <button aria-label={`Apagar ${d.name}`} onClick={() => setAsking(d.name)}>
                    Apagar
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      <h3>Levar para outro aparelho</h3>
      <div class="actions">
        <button onClick={() => show(null, 'Ajuste da tela')}>Exportar o ajuste da tela</button>
      </div>
      {shown && (
        <div class="transfer">
          <label>
            Texto de “{shown.name}”
            <textarea ref={area} id="export-text" readOnly rows={4} value={shown.text} />
          </label>
          <div class="actions">
            <button onClick={() => void copy()}>Copiar texto</button>
            <button onClick={() => a.download(shown.name, shown.text)}>Baixar arquivo</button>
            <button onClick={() => setShown(null)}>Fechar</button>
          </div>
          <p class="simplified" role="status">
            {copied || 'Se o arquivo não baixar, copie o texto e mande para você mesmo.'}
          </p>
        </div>
      )}
      <div class="transfer">
        <label>
          Importar: cole o texto aqui
          <textarea
            id="import-text"
            rows={3}
            value={text}
            onInput={(e) => setText(e.currentTarget.value)}
          />
        </label>
        <div class="actions">
          <button disabled={!text.trim()} onClick={() => a.importText(text)}>
            Importar texto
          </button>
          <label class="file">
            Escolher arquivo
            <input
              type="file"
              accept=".json,application/json,text/plain"
              onChange={(e) => {
                const input = e.currentTarget;
                void input.files?.[0]?.text().then((t) => {
                  a.importText(t);
                  input.value = '';
                });
              }}
            />
          </label>
        </div>
      </div>
    </>
  );
}
