import { PHOTO_ZOOM } from '../contracts';
import { nf } from './setup-info';
import type { MenuActions, PhotoState } from './state';

/** Barra do modo foto. Escondida, não sobra nada sobre a imagem. */
export function PhotoBar({ p, touch, a }: { p: PhotoState; touch: boolean; a: MenuActions }) {
  if (p.hidden) return null;
  return (
    <div class="photo-bar" role="group" aria-label="Modo foto">
      <div class="photo-row">
        <button class="primary" disabled={p.busy} onClick={() => a.photo('save')}>
          {p.busy ? 'Salvando…' : 'Salvar foto'}
        </button>
        <label>
          Zoom
          {/* Escala logarítmica: cada passo muda o quadro na mesma proporção */}
          <input
            type="range"
            min={Math.log2(PHOTO_ZOOM[0])}
            max={Math.log2(PHOTO_ZOOM[1])}
            step={0.01}
            value={Math.log2(p.zoom)}
            aria-valuetext={`${nf(p.zoom, 1)} vezes`}
            onInput={(e) => a.photoZoom(Math.pow(2, Number(e.currentTarget.value)))}
          />
          <span>{nf(p.zoom, 1)}×</span>
        </label>
        <button onClick={() => a.photo('hide')}>{touch ? 'Esconder' : 'Esconder barra'}</button>
        <button onClick={() => a.photo('exit')}>
          {touch ? 'Sair' : p.driving ? 'Voltar a dirigir' : 'Voltar ao menu'}
        </button>
      </div>
      {touch ? (
        !p.moved &&
        !p.note && (
          <p class="photo-keys">
            Um dedo gira, dois dedos levam a câmera. Com a barra escondida, um toque na tela a traz de volta.
          </p>
        )
      ) : (
        <p class="photo-keys">
          <kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd> andam · <kbd>E</kbd> sobe, <kbd>Q</kbd> desce ·
          arrastar ou setas giram · roda do mouse dá zoom · <kbd>G</kbd> salva · <kbd>H</kbd> ou um clique
          mostra a barra escondida · <kbd>Esc</kbd> sai
        </p>
      )}
      <p class="pad-tips">
        Analógicos andam e giram · <kbd>LT</kbd> <kbd>RT</kbd> descem e sobem · <kbd>LB</kbd> <kbd>RB</kbd>{' '}
        zoom · <kbd>A</kbd> ou <kbd>✕</kbd> salva · <kbd>Y</kbd> ou <kbd>△</kbd> esconde · <kbd>B</kbd> ou{' '}
        <kbd>○</kbd> sai
      </p>
      <div class="photo-result" role="status">
        {p.note && p.shot && <img src={p.shot} alt="Última foto" />}
        {p.note && <span class={p.failed ? 'bad' : ''}>{p.note}</span>}
      </div>
    </div>
  );
}
