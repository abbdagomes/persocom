// =====================================================================
//  ANTES / DEPOIS (item { comparar: { antes, depois, rotuloAntes, rotuloDepois } } no projetos.js)
//  Duas imagens do mesmo tamanho, uma por cima da outra: arrastar a barrinha mostra mais de uma ou de outra.
//  Quando aparece na tela, a barrinha dá uma passeada sozinha pra pessoa entender que dá pra mexer.
//  Também vale com vídeo: { comparar: { videoEmpilhado, rotuloAntes, rotuloDepois } } = UM vídeo com as duas versões
//  uma em cima da outra (em cima = "antes", embaixo = "depois"). Ele é desenhado num canvas, então as duas metades
//  ficam sempre no mesmo quadro (dois vídeos separados escorregam um do outro, principalmente no celular).
// =====================================================================
import { tr } from './idioma.js';
const escapar = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const CONFIG_COMPARAR = {
  inicio: 50,                  // onde a barrinha começa (% da largura)
  passeio: [50, 72, 28, 50],   // a passeada de quando aparece
  duracaoPasseio: 2600,        // milissegundos
};

export function montarComparar(raiz, cfg) {
  const C = CONFIG_COMPARAR;
  const ehVideo = !!cfg.videoEmpilhado;
  raiz.innerHTML = `
    <div class="comparar${ehVideo ? ' com-video' : ''}" style="--p:${C.inicio}%">
      ${ehVideo ? `<canvas class="comparar-tela" aria-hidden="true"></canvas>
      <video class="comparar-fonte" src="${escapar(cfg.videoEmpilhado)}" muted loop playsinline preload="auto" disablepictureinpicture disableremoteplayback></video>`
    : `<img class="comparar-depois" src="${escapar(cfg.depois)}" alt="${escapar(cfg.rotuloDepois)}" draggable="false">
      <img class="comparar-antes" src="${escapar(cfg.antes)}" alt="${escapar(cfg.rotuloAntes)}" draggable="false">`}
      <span class="comparar-rotulo esquerda">${escapar(cfg.rotuloAntes)}</span>
      <span class="comparar-rotulo direita">${escapar(cfg.rotuloDepois)}</span>
      <div class="comparar-barra" role="slider" tabindex="0" aria-label="${tr('comparar as duas imagens')}"
        aria-valuemin="0" aria-valuemax="100" aria-valuenow="${C.inicio}"><span></span></div>
    </div>`;
  const caixa = raiz.querySelector('.comparar');
  const barra = caixa.querySelector('.comparar-barra');

  let pAtual = C.inicio;
  function por(p) {
    p = Math.min(100, Math.max(0, p));
    pAtual = p;
    caixa.style.setProperty('--p', `${p}%`);
    barra.setAttribute('aria-valuenow', Math.round(p));
    if (ehVideo) desenhar();
    return p;
  }

  // ---------- com vídeo: o canvas mostra a metade de baixo ("depois") e, até a barrinha, a de cima ("antes") ----------
  const tela = caixa.querySelector('.comparar-tela'), fonte = caixa.querySelector('.comparar-fonte');
  const ctx = tela?.getContext('2d');
  let quadro = 0, naTela = false;
  function desenhar() {
    if (!ehVideo || fonte.readyState < 2) return;
    const w = fonte.videoWidth, h = fonte.videoHeight / 2;
    if (tela.width !== w || tela.height !== h) { tela.width = w; tela.height = h; }
    ctx.drawImage(fonte, 0, h, w, h, 0, 0, w, h);
    const corte = w * pAtual / 100;
    if (corte > 0) ctx.drawImage(fonte, 0, 0, corte, h, 0, 0, corte, h);
  }
  function rodar() {
    desenhar();
    if (naTela) quadro = requestAnimationFrame(rodar);
  }
  let obsVideo = null;
  if (ehVideo) {
    fonte.addEventListener('loadeddata', desenhar);
    obsVideo = new IntersectionObserver(([e]) => {
      naTela = e.isIntersecting;
      cancelAnimationFrame(quadro);
      if (naTela) { fonte.play().catch(() => {}); quadro = requestAnimationFrame(rodar); } else fonte.pause();
    }, { rootMargin: '100px 0px' });
    obsVideo.observe(caixa);
  }
  const pelaTela = (e) => {
    const r = caixa.getBoundingClientRect();
    por(((e.clientX - r.left) / r.width) * 100);
  };

  // ---------- arrastar (em qualquer lugar da imagem) ----------
  let arrastando = false, passeio = 0;
  const pararPasseio = () => { cancelAnimationFrame(passeio); passeio = 0; };
  caixa.addEventListener('pointerdown', (e) => {
    pararPasseio();
    arrastando = true;
    caixa.setPointerCapture(e.pointerId);
    pelaTela(e);
  });
  caixa.addEventListener('pointermove', (e) => { if (arrastando) pelaTela(e); });
  const soltar = () => { arrastando = false; };
  caixa.addEventListener('pointerup', soltar);
  caixa.addEventListener('pointercancel', soltar);
  barra.addEventListener('keydown', (e) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    pararPasseio();
    por(Number(barra.getAttribute('aria-valuenow')) + (e.key === 'ArrowLeft' ? -4 : 4));
    e.preventDefault();
    e.stopPropagation();
  });

  // ---------- a passeada de quando aparece (uma vez só) ----------
  const obs = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    obs.disconnect();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const t0 = performance.now(), P = C.passeio, trechos = P.length - 1;
    const passo = (agora) => {
      const t = Math.min(1, (agora - t0) / C.duracaoPasseio) * trechos;
      const i = Math.min(trechos - 1, Math.floor(t)), f = t - i;
      por(P[i] + (P[i + 1] - P[i]) * (f * f * (3 - 2 * f)));
      if (t < trechos) passeio = requestAnimationFrame(passo);
    };
    passeio = requestAnimationFrame(passo);
  }, { threshold: 0.6 });
  obs.observe(caixa);

  return {
    destruir() {
      obs.disconnect(); pararPasseio();
      if (ehVideo) { obsVideo.disconnect(); naTela = false; cancelAnimationFrame(quadro); fonte.pause(); fonte.removeAttribute('src'); fonte.load(); }
    },
  };
}
