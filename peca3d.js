// Uma peça solta em 3D (item { peca3d: { arquivo, nome } } no projetos.js), com as texturas que vêm no próprio .glb. Arrastar gira;
// no computador, arrastar pra cima e pra baixo inclina; + e − aproximam. O contorno preto é a mesma malha, virada e um pouco maior.
import * as THREE from 'three';
import { carregarGlb } from './carregarGlb.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { estudio } from './colar3d.js';
import { tr } from './idioma.js';

const CELULAR = matchMedia('(pointer: coarse)').matches;
const CONFIG_PECA = {
  giroSozinho: 0.35,
  sensibilidade: 0.011,
  inclinacao: 0.2, inclinacaoMin: -0.2, inclinacaoMax: 1.1,      // por baixo só tem o oco, onde entra a cabeça
  zoomMin: 0.55, zoomMax: 1.3,
  contorno: 0.28,        // grossura do contorno, com a peça medindo 100 de largura
  // pelo nome do material no .glb; os detalhes são os valores do Material.020 dela, com o estúdio bem mais fraco porque o mundo dela é quase preto
  brilho: {
    padrao: { roughness: 0.42, metalness: 0.15, envMapIntensity: 0.55 },
    detalhes: { roughness: 0.255, metalness: 0.76, envMapIntensity: 0.42 },
  },
};

export function montarPeca3d(raiz, cfg) {
  const C = CONFIG_PECA;
  const nome = cfg.nome || tr('a peça');
  raiz.innerHTML = `
    <div class="modelo-palco colar3d">
      <canvas class="modelo-cena" aria-label="${tr('{x} em 3D — arraste pra girar', { x: nome })}"></canvas>
      <div class="modelo-carregando">${tr('carregando o modelo…')}</div>
      <div class="modelo-dica">${tr('↔ arraste pra girar')}</div>
      <div class="modelo-zoom"><button type="button" data-zoom="-1" aria-label="${tr('aproximar')}">+</button><button type="button" data-zoom="1" aria-label="${tr('afastar')}">−</button></div>
      ${cfg.caras ? `<label class="peca3d-caras"><span>${tr('carinha')}</span><input type="range" min="0" max="${cfg.caras.passos - 1}" step="1" value="0" aria-label="${tr('trocar a carinha')}"></label>` : ''}
    </div>`;
  const palco = raiz.querySelector('.modelo-palco');
  const canvas = raiz.querySelector('.modelo-cena');
  const aviso = raiz.querySelector('.modelo-carregando');

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !CELULAR, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, CELULAR ? 1.5 : 2));
  renderer.toneMapping = THREE.NeutralToneMapping;
  const cena = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  // realista: luz de estúdio fotográfico (sala clara, sombra da peça nela mesma e uma sombra suave embaixo), como nos chinelos
  const REAL = !!cfg.realista;
  const ambiente = pmrem.fromScene(REAL ? new RoomEnvironment() : estudio(), REAL ? 0.04 : 0.03).texture;
  pmrem.dispose();
  const sol = new THREE.DirectionalLight(0xffffff, REAL ? 1.6 : 1);
  sol.position.set(-120, 260, 300);
  cena.add(sol);
  if (REAL) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    sol.castShadow = true;
    sol.shadow.mapSize.set(CELULAR ? 1024 : 2048, CELULAR ? 1024 : 2048);
    Object.assign(sol.shadow.camera, { left: -90, right: 90, top: 90, bottom: -90, near: 1, far: 1200 });
    sol.shadow.bias = -0.0004;
    sol.shadow.normalBias = 0.4;
    sol.shadow.radius = 6;
    cena.add(new THREE.HemisphereLight(0xffffff, 0xe6e9ef, 0.35));
  }
  // toon (sweet$asa): sombreado em dois tons, claro e sem brilho, como o cel shader do Blender dela
  // (as luzes do three r169 precisam de π pra dar a cor cheia da textura)
  const TOON = !!cfg.toon;
  let degraus = null;
  if (TOON) {
    sol.intensity = 0.62 * Math.PI;
    cena.add(new THREE.AmbientLight(0xffffff, 0.42 * Math.PI));
    degraus = new THREE.DataTexture(new Uint8Array([150, 150, 150, 255, 255, 255, 255, 255]), 2, 1);
    degraus.minFilter = degraus.magFilter = THREE.NearestFilter;
    degraus.needsUpdate = true;
  }
  const camera = new THREE.PerspectiveCamera(20, 1, 10, 6000);
  const giro = new THREE.Group();
  cena.add(giro);

  const materialContorno = new THREE.MeshBasicMaterial({ color: '#0b0a0d', side: THREE.BackSide, toneMapped: false });
  materialContorno.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normal * ${C.contorno.toFixed(3)};`);
  };
  const geometrias = [], materiais = [materialContorno], texturas = [];
  // cfg.caras (sweet$asa): o rosto é uma folha com várias expressões (colunas × linhas); a barrinha escolhe a célula
  // mexendo no deslocamento da textura, como o Value com driver fazia no Blender dela
  const rostos = [];
  function mostrarCara(i) {
    const k = cfg.caras;
    const col = i % k.colunas, lin = Math.floor(i / k.colunas);
    rostos.forEach((r) => r.map.offset.set((col - r.col) / k.colunas, (lin - r.lin) / k.linhas));
  }

  let zoom = CELULAR ? 1.1 : 1, zoomAtual = zoom;
  function enquadrar() {
    const w = palco.clientWidth, h = palco.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    const vista = Math.max(130, 130 / Math.max(camera.aspect, .01)) * zoomAtual;
    const d = (vista / 2) / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
    camera.position.set(0, 0, d);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
  }

  async function carregar() {
    const gltf = await carregarGlb(cfg.arquivo);
    if (!vivo) return;
    gltf.scene.updateMatrixWorld(true);
    const caixa = new THREE.Box3().setFromObject(gltf.scene);
    const centro = caixa.getCenter(new THREE.Vector3());
    // cfg.medirPeloMaior: os personagens do sweet$asa olham pra +X, então a "largura" em X é a grossura; mede pelo lado maior
    const tam = caixa.getSize(new THREE.Vector3());
    const esc = 100 / Math.max(cfg.medirPeloMaior ? Math.max(tam.x, tam.y, tam.z) : tam.x, 1e-6);
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry.clone().applyMatrix4(o.matrixWorld);
      g.translate(-centro.x, -centro.y, -centro.z);
      g.scale(esc, esc, esc);
      // sem textura, a cor vem do projetos.js (cfg.cor): o castelo da MAD é impresso em preto
      // materialDoArquivo: usa a borracha como está no .glb (aspereza e relevo do Blender dela), como nos chinelos TOREA FLOPS
      const doArquivo = cfg.materialDoArquivo ? {
        roughness: o.material.roughness, metalness: o.material.metalness, envMapIntensity: cfg.ambiente ?? 0.6,
        normalMap: o.material.normalMap, normalScale: o.material.normalScale,
      } : (C.brilho[o.material.name] || C.brilho.padrao);
      const m = TOON
        ? new THREE.MeshToonMaterial({ map: o.material.map, color: o.material.map ? 0xffffff : o.material.color, gradientMap: degraus, side: THREE.DoubleSide, toneMapped: false })
        : new THREE.MeshStandardMaterial({ map: o.material.map, envMap: ambiente, side: THREE.DoubleSide, ...doArquivo,
          ...(cfg.cor && !o.material.map ? { color: cfg.cor } : {}) });
      if (m.map) { m.map.anisotropy = renderer.capabilities.getMaxAnisotropy(); texturas.push(m.map); }
      if (m.normalMap) texturas.push(m.normalMap);
      // contorno: false no projetos.js tira o contorno preto (o castelo da MAD fica só com a luz)
      const ehRosto = cfg.caras && cfg.caras.materiais.some((n) => o.material.name.startsWith(n));
      if (ehRosto && m.map) {                        // em qual célula da folha o rosto está no .glb (o centro das UVs)
        const uv = o.geometry.attributes.uv;
        let su = 0, sv = 0;
        for (let i = 0; i < uv.count; i++) { su += uv.getX(i); sv += uv.getY(i); }
        rostos.push({ map: m.map, col: Math.floor((su / uv.count) * cfg.caras.colunas), lin: Math.floor((sv / uv.count) * cfg.caras.linhas) });
      }
      if (cfg.contorno !== false && !ehRosto) giro.add(new THREE.Mesh(g, materialContorno));
      const malha = new THREE.Mesh(g, m);
      malha.castShadow = malha.receiveShadow = REAL;
      giro.add(malha);
      geometrias.push(g); materiais.push(m);
    });
    if (REAL) {                                      // a sombra no "chão", embaixo da peça (gira junto com ela)
      const base = (caixa.min.y - centro.y) * esc - 0.3;
      const chao = new THREE.Mesh(new THREE.PlaneGeometry(420, 420).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.16 }));
      chao.position.y = base;
      chao.receiveShadow = true;
      giro.add(chao);
      geometrias.push(chao.geometry); materiais.push(chao.material);
    }
    if (rostos.length) mostrarCara(Number(raiz.querySelector('.peca3d-caras input').value));
    aviso.hidden = true;
    pronto = true;
    enquadrar();
  }

  raiz.querySelector('.peca3d-caras input')?.addEventListener('input', (e) => mostrarCara(Number(e.target.value)));
  raiz.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => {
    zoom = THREE.MathUtils.clamp(zoom + Number(b.dataset.zoom) * 0.15, C.zoomMin, C.zoomMax);
  }));
  // a frente da peça olha pra +Y no Blender, que no .glb vira −Z: por isso o giro de meia volta
  let angulo = cfg.angulo ?? Math.PI - 0.5, inclinacao = cfg.inclinacao ?? C.inclinacao,   // cfg.inclinacao: peça deitada (os chinelos) olha mais de cima
   velocidade = 0, arrastando = false, ultimoToque = -99, xAnt = 0, yAnt = 0;
  let visivel = false, vivo = true, pronto = false, comecou = false, raf = 0;
  const relogio = new THREE.Clock();
  canvas.addEventListener('pointerdown', (e) => {
    arrastando = true; xAnt = e.clientX; yAnt = e.clientY; velocidade = 0;
    canvas.setPointerCapture(e.pointerId);
    raiz.querySelector('.modelo-dica').classList.add('sumir');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!arrastando) return;
    const dx = e.clientX - xAnt, dy = e.clientY - yAnt; xAnt = e.clientX; yAnt = e.clientY;
    angulo += dx * C.sensibilidade; velocidade = dx * C.sensibilidade * 60; ultimoToque = relogio.elapsedTime;
    if (!CELULAR) inclinacao = THREE.MathUtils.clamp(inclinacao + dy * C.sensibilidade, C.inclinacaoMin, C.inclinacaoMax);
  });
  const soltar = () => { arrastando = false; ultimoToque = relogio.elapsedTime; };
  canvas.addEventListener('pointerup', soltar);
  canvas.addEventListener('pointercancel', soltar);

  const ro = new ResizeObserver(enquadrar);
  ro.observe(palco);
  const io = new IntersectionObserver(([en]) => {
    visivel = en.isIntersecting;
    if (visivel) relogio.getDelta();
    if (visivel && !comecou) {
      comecou = true;
      carregar().catch(() => { aviso.textContent = tr('não deu pra carregar o modelo'); });
    }
  }, { rootMargin: '300px 0px' });
  io.observe(palco);

  function quadro() {
    raf = requestAnimationFrame(quadro);
    if (!visivel || document.hidden) return;
    const dt = Math.min(relogio.getDelta(), 0.05), t = relogio.elapsedTime;
    if (!arrastando) {
      velocidade *= Math.pow(0.04, dt);
      angulo += velocidade * dt;
      if (t - ultimoToque > 3) angulo += C.giroSozinho * dt;
    }
    if (Math.abs(zoom - zoomAtual) > 0.001) {
      zoomAtual += (zoom - zoomAtual) * (1 - Math.pow(0.002, dt));
      enquadrar();
    }
    giro.rotation.set(inclinacao, angulo, 0);
    if (pronto) renderer.render(cena, camera);
  }
  enquadrar();
  quadro();

  return {
    destruir() {
      vivo = false;
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      geometrias.forEach((g) => g.dispose());
      materiais.forEach((m) => m.dispose());
      texturas.forEach((x) => x.dispose());
      ambiente.dispose();
      degraus?.dispose();
      renderer.dispose(); renderer.forceContextLoss();
    },
  };
}
