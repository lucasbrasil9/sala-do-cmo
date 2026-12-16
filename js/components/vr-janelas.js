/* Janelas de trabalho no VR, no padrão das janelas nativas do Quest.
   Cada painel HTML da sala (painel lateral, Baú, Calendário, doca, bandeja) vira uma janela,
   desenhada com html-canvas.js e atualizada quando o HTML muda. As telas da parede também
   podem vir para perto como janela.

   Disposição (docs: janelas-vr.md, decisões de 03/12):
   - até 3 janelas num arco a ~1 m da cadeira; a nova entra no centro e empurra as outras;
     a quarta fecha a mais antiga;
   - a janela nasce do objeto que a abriu e volta para ele ao fechar.

   Barra embaixo de cada janela (como no Quest):
   - × fecha; a alça move (com a alça segura, a alavanca aproxima e afasta);
   - Trazer põe a janela na sua frente; Teatro manda a janela para a tela de projeção e
     escurece a sala; Fixar deixa uma cópia na parede da direita.
   Cantos: aparecem com o raio por perto; segure e arraste para mudar o tamanho.
   Conteúdo: gatilho ou pinça clicam; segurar e arrastar rola; alavanca rola e dá zoom. */
import * as THREE from 'three';
import { renderDOM, elementAt, scrollableAt } from './html-canvas.js';

const CORAL = '#ff6f5e', INK = '#1b2026';
const CLICKABLE = 'button, a, input, select, textarea, label, summary, [data-act], [data-chg]';
const SMIN = .45, SMAX = 4.5, ANIM_MS = 320, ARC_R = .95, MAX_ARC = 3;
const ease = t => 1 - Math.pow(1 - t, 3);
const dummy = new THREE.Object3D();
const faceTo = (pos, target, out) => { dummy.position.copy(pos); dummy.lookAt(target); return out.copy(dummy.quaternion); };

function canvasTexture(c) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  return t;
}
function drawTex(draw, w = 128, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h); return canvasTexture(c);
}
// ícones da barra, no traço dos ícones do Quest
const GLYPH = {
  close: (x, a) => { x.moveTo(64 - a, 64 - a); x.lineTo(64 + a, 64 + a); x.moveTo(64 + a, 64 - a); x.lineTo(64 - a, 64 + a); },
  bring: (x, a) => { x.moveTo(64, 64 - a - 4); x.lineTo(64, 64 + a - 6); x.moveTo(64 - a * .7, 64 + a * .1); x.lineTo(64, 64 + a - 4); x.lineTo(64 + a * .7, 64 + a * .1); x.moveTo(64 - a, 64 + a + 6); x.lineTo(64 + a, 64 + a + 6); },
  theater: (x, a) => { x.rect(64 - a - 4, 64 - a * .75, 2 * a + 8, a * 1.5); x.moveTo(64 - a * .5, 64 + a * 1.15); x.lineTo(64 + a * .5, 64 + a * 1.15); },
  pin: (x, a) => { x.moveTo(64 - a * .6, 64 - a); x.lineTo(64 + a * .6, 64 - a); x.moveTo(64 - a * .4, 64 - a); x.lineTo(64 - a * .5, 64 + a * .1); x.lineTo(64 + a * .5, 64 + a * .1); x.lineTo(64 + a * .4, 64 - a); x.moveTo(64 - a * .9, 64 + a * .1); x.lineTo(64 + a * .9, 64 + a * .1); x.moveTo(64, 64 + a * .1); x.lineTo(64, 64 + a * 1.2); },
};
function chipTex(name, on) {
  return drawTex(x => {
    x.fillStyle = on ? CORAL : 'rgba(255,255,255,.96)'; x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.fill();
    if (!on) { x.strokeStyle = 'rgba(27,32,38,.18)'; x.lineWidth = 3; x.stroke(); }
    x.strokeStyle = on ? '#1b1b1b' : INK; x.lineWidth = 8; x.lineCap = 'round'; x.lineJoin = 'round'; x.beginPath(); GLYPH[name](x, 24); x.stroke();
  });
}
const T = {};
function tex() {
  if (T.bar) return T;
  for (const n of Object.keys(GLYPH)) T[n] = [chipTex(n, false), chipTex(n, true)];
  T.bar = [false, true].map(on => drawTex((x, w, h) => { x.fillStyle = on ? CORAL : 'rgba(255,255,255,.95)'; x.beginPath(); x.roundRect(6, 6, w - 12, h - 12, (h - 12) / 2); x.fill(); if (!on) { x.strokeStyle = 'rgba(27,32,38,.18)'; x.lineWidth = 3; x.stroke(); } }, 256, 48));
  // Área de acerto alta com uma alça visual mais fina para mover a bancada.
  T.spaceBar = [false, true].map(on => drawTex((x, w, h) => {
    x.fillStyle = on ? CORAL : '#ffffff';
    x.strokeStyle = 'rgba(27,32,38,.36)'; x.lineWidth = 3;
    x.beginPath(); x.roundRect(8, 29, w - 16, h - 58, 30); x.fill(); x.stroke();
    x.fillStyle = INK;
    for (const dx of [-20, 0, 20]) { x.beginPath(); x.arc(w / 2 + dx, h / 2, 5, 0, Math.PI * 2); x.fill(); }
  }, 460, 120));
  // canto em L, por fora do canto inferior direito; o esquerdo é o mesmo girado
  T.corner = [false, true].map(on => drawTex(x => { x.strokeStyle = on ? CORAL : 'rgba(255,255,255,.95)'; x.lineWidth = 12; x.lineCap = 'round'; x.beginPath(); x.moveTo(84, 22); x.lineTo(84, 64); x.arcTo(84, 84, 64, 84, 20); x.lineTo(22, 84); x.stroke(); }));
  T.shadow = drawTex(x => { x.filter = 'blur(16px)'; x.fillStyle = 'rgba(20,16,10,.5)'; x.beginPath(); x.roundRect(36, 36, 184, 184, 10); x.fill(); }, 256, 256);
  return T;
}

// ShapeGeometry usa as coordenadas da forma como UV. Desenhar no quadrado
// unitário e só depois centralizar mantém o raio alinhado ao conteúdo HTML.
function contornoJanela() {
  const forma = new THREE.Shape(), r = .04;
  forma.moveTo(r, 0);
  forma.lineTo(1 - r, 0); forma.quadraticCurveTo(1, 0, 1, r);
  forma.lineTo(1, 1 - r); forma.quadraticCurveTo(1, 1, 1 - r, 1);
  forma.lineTo(r, 1); forma.quadraticCurveTo(0, 1, 0, 1 - r);
  forma.lineTo(0, r); forma.quadraticCurveTo(0, 0, r, 0);
  return forma;
}

class Janela {
  constructor(desk, key, o) {
    this.desk = desk; this.key = key; this.o = o;
    this.mode = o.mode || 'arc'; this.shown = false; this.anim = null; this.hoverT = 0;
    this.cur = { pos: new THREE.Vector3(), quat: new THREE.Quaternion(), s: 1 };
    this.tpos = new THREE.Vector3(); this.tquat = new THREE.Quaternion(); this.ts = 1;
    this.dirty = true; this.last = 0;
    const X = tex();
    this.group = new THREE.Group(); this.group.visible = false; this.group.name = `vr-janela-${key}`;
    if (o.el) {
      this.canvas = document.createElement('canvas'); this.tex = canvasTexture(this.canvas);
      const mark = () => { this.dirty = true; };
      new MutationObserver(mark).observe(o.el, { attributes: true, childList: true, subtree: true, characterData: true });
      ['scroll', 'load', 'transitionend'].forEach(ev => o.el.addEventListener(ev, mark, true));
      document.fonts?.ready.then(mark);
    }
    // prancha: placa branca fosca com espessura, sombra macia e moldura coral quando em foco
    this.shadow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: X.shadow, transparent: true, depthWrite: false, toneMapped: false }));
    this.shadow.position.z = -.03; this.shadow.renderOrder = -1;
    const forma = o.el && contornoJanela();
    const face = () => forma ? new THREE.ShapeGeometry(forma, 6).translate(-.5, -.5, 0) : new THREE.PlaneGeometry(1, 1);
    const placa = forma
      ? new THREE.ExtrudeGeometry(forma, { depth: 1, bevelEnabled: false, curveSegments: 6 }).translate(-.5, -.5, -.5)
      : new THREE.BoxGeometry(1, 1, 1);
    this.slab = new THREE.Mesh(placa, new THREE.MeshStandardMaterial({ color: '#fbfaf7', roughness: .9 }));
    this.slab.position.z = -.008;
    this.frame = new THREE.Mesh(face(), new THREE.MeshBasicMaterial({ color: CORAL, toneMapped: false }));
    this.frame.position.z = -.0005; this.frame.visible = false;
    this.content = new THREE.Mesh(face(), new THREE.MeshBasicMaterial({ map: o.el ? this.tex : o.tex, toneMapped: false }));
    this.content.position.z = .0005; this.content.userData.part = 'content';
    this.hl = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: CORAL, transparent: true, opacity: .22, depthWrite: false, toneMapped: false }));
    this.hl.position.z = .002; this.hl.visible = false;
    this.group.add(this.shadow, this.slab, this.frame, this.content, this.hl);
    this.parts = [this.content];
    this.chrome = new THREE.Group(); this.group.add(this.chrome);
    const part = (name, w, h, x, t, parent = this.chrome) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t[0], transparent: true, toneMapped: false, depthWrite: false }));
      m.position.x = x; m.renderOrder = 2; m.userData = { part: name, t, hover: false }; parent.add(m); this.parts.push(m); return m;
    };
    if (o.onMoveSpace) this.spaceBar = part('bar', .23, .06, 0, X.spaceBar);
    else if (o.movable !== false) part('bar', .15, .044, -.05, X.bar);
    if (o.onClose) part('close', .05, .05, -.17, X.close);
    let x = .073;
    for (const n of ['bring', 'theater', 'pin']) if (o[n] !== false) { part(n, .05, .05, x, X[n]); x += .063; }
    if (o.resizable !== false) {
      this.corners = ['cornerL', 'cornerR'].map(n => { const m = part(n, .05, .05, 0, X.corner, this.group); m.position.z = .003; if (n === 'cornerL') m.rotation.z = -Math.PI / 2; m.visible = false; return m; });
    } else this.corners = [];
    this.size(o.w || .5, o.h || .4);
    desk.space.add(this.group);
  }
  size(w, h) {
    this.w = w; this.h = h;
    this.content.scale.set(w, h, 1); this.slab.scale.set(w + .003, h + .003, .014);
    this.frame.scale.set(w + .005, h + .005, 1); this.shadow.scale.set(w * 1.25 + .06, h * 1.25 + .06, 1);
    this.chrome.position.set(0, -h / 2 - .047, .004);
    this.corners.forEach(c => c.position.set((c.userData.part === 'cornerR' ? 1 : -1) * w / 2, -h / 2, .003));
  }
  render() {
    const el = this.o.el; if (!el) return;
    const { W, H } = renderDOM(el, this.canvas, { scale: this.o.dpr || 2, base: '#ffffff' });
    const k = (this.o.mmPerPx || 1) / 1000;
    if (this.W !== W || this.H !== H) { this.tex.dispose(); this.W = W; this.H = H; this.size(W * k, H * k); if (this.mode === 'arc') this.desk.layoutArc(); }
    this.tex.needsUpdate = true; this.dirty = false; this.last = performance.now();
  }
  client(uv) {
    const b = this.o.el.getBoundingClientRect();
    return [b.left + uv.x * b.width, b.top + (1 - uv.y) * b.height];
  }
  highlight(target) {
    if (!target) { this.hl.visible = false; return; }
    const b = this.o.el.getBoundingClientRect(), r = target.getBoundingClientRect();
    const x0 = Math.max(r.left, b.left), x1 = Math.min(r.right, b.right);
    let y0 = Math.max(r.top, b.top), y1 = Math.min(r.bottom, b.bottom);
    const sc = scrollableAt(this.o.el, target);
    if (sc) {
      const clip = sc.getBoundingClientRect();
      y0 = Math.max(y0, clip.top); y1 = Math.min(y1, clip.bottom);
    }
    if (x1 <= x0 || y1 <= y0) { this.hl.visible = false; return; }
    const sx = this.w / b.width, sy = this.h / b.height;
    this.hl.scale.set((x1 - x0) * sx, (y1 - y0) * sy, 1);
    this.hl.position.set(((x0 + x1) / 2 - b.left) * sx - this.w / 2, this.h / 2 - ((y0 + y1) / 2 - b.top) * sy, .002);
    this.hl.visible = true;
  }
  snap() { this.cur.pos.copy(this.tpos); this.cur.quat.copy(this.tquat); this.cur.s = this.ts; }
}

export class MesaVR {
  /* base(): { head: Vector3, yaw } da cadeira; theater: { pos, normal, w, h, onChange(on) };
     pins: [{ pos, look }] lugares da parede para fixar */
  constructor({ scene, space = scene, camera, onClick = () => {}, onWindow = () => {}, base, theater, pins = [] }) {
    Object.assign(this, { scene, space, camera, onClick, onWindow, base, theaterCfg: theater, pinSpots: pins });
    this.wins = new Map(); this.arc = []; this.pins = []; this.focused = null; this.inTheater = null;
    this.ray = new THREE.Raycaster(); this.ray.far = 6;
    this.movingSpace = false; this.press = new Map(); this.hover = new Map(); this.toasts = []; this.lastOrigin = null; this.nPin = 0;
  }
  add(key, o) { const j = new Janela(this, key, o); this.wins.set(key, j); return j; }
  get(key) { return this.wins.get(key); }
  // ponto de onde a próxima janela vai nascer (o objeto ou o botão acionado)
  origin(p) { if (p) this.lastOrigin = { p: this.space.worldToLocal(p.clone()), t: performance.now() }; }
  head() { return this.camera.getWorldPosition(new THREE.Vector3()); }

  openCanvas(key, { tex: t, aspect, w = .9, onClick, onHover, onClose, onScroll, place }) {
    let j = this.wins.get(key);
    if (!j) j = this.add(key, { tex: t, w, h: w * aspect, onClick, onHover, onScroll, place, onClose: () => { this.hide(j); onClose?.(); } });
    else if (j.shown && j.content.material.map === t) { Object.assign(j.o, { onClick, onScroll }); this.focus(j); return j; }
    else { j.content.material.map = t; j.content.material.needsUpdate = true; Object.assign(j.o, { onClick, onHover, onScroll }); j.size(w, w * aspect); }
    if (j.shown) { this.layoutArc(); this.focus(j); } else this.show(j);
    return j;
  }
  show(j) {
    if (!j.shown && j.mode !== 'fixed') this.onWindow('abrir');
    const now = performance.now();
    j.shown = true; j.group.visible = true;
    if (j.o.el) j.render();
    if (j.mode === 'fixed') { j.tpos.copy(j.o.fixed.pos); faceTo(j.tpos, j.o.fixed.look, j.tquat); j.ts = j.o.scale || 1; j.snap(); }
    else if (j.mode === 'below') this.placeBelow(j);
    else if (j.o.place) {
      // janela com lugar próprio, fora do arco (a missão): nasce ao lado e fica onde a pessoa deixar
      if (!j.placed) { const b = this.base(); j.tpos.copy(j.o.place(b)); faceTo(j.tpos, b.head, j.tquat); j.snap(); j.placed = true; }
      j.mode = 'free'; this.layoutArc();
    }
    else { j.mode = 'arc'; this.arc = [j, ...this.arc.filter(x => x !== j)]; this.trimArc(); this.layoutArc(); j.snap(); }
    const o = this.lastOrigin && now - this.lastOrigin.t < 1500 ? this.lastOrigin.p : null;
    j.anim = { t0: now, dir: 1, from: o }; j.from = o;
    if (j.mode !== 'fixed' && j.mode !== 'below') this.focus(j);
  }
  hide(j) {
    if (!j.shown) return;
    if (j.o.onClose) this.onWindow('fechar');
    j.shown = false; j.hl.visible = false;
    if (this.inTheater === j) this.exitTheater(j, true);
    this.arc = this.arc.filter(x => x !== j); this.layoutArc();
    if (this.focused === j) this.focus(this.arc[0] || null);
    j.anim = { t0: performance.now(), dir: -1, from: j.from };
    if (j.mode !== 'fixed') j.mode = j.o.mode || 'arc';
  }
  trimArc() {
    while (this.arc.length > MAX_ARC) {
      const old = this.arc.pop();
      if (old.o.onClose) old.o.onClose(); else this.hide(old);
    }
  }
  // A missão ocupa a direita. Primeiro usamos o espaço livre à esquerda.
  layoutArc() {
    if (!this.arc.length && !this.get('missao')?.shown) return;
    const { head, yaw, limiteInferior } = this.base(), gap = .07;
    const meio = j => Math.atan((j.w * j.ts / 2 + gap / 2) / ARC_R);
    const centro = this.arc.length ? meio(this.arc[0]) : 0;
    const missao = this.get('missao');
    this.arc.forEach((j, i) => {
      const a = yaw + (i === 0 ? 0 : (i === 1 ? 1 : -1) * (centro + meio(j)));
      j.tpos.set(head.x - Math.sin(a) * ARC_R, 0, head.z - Math.cos(a) * ARC_R);
      // Deixa espaço para a alça acima do tampo.
      j.tpos.y = Math.max(head.y - .045, limiteInferior + j.h * j.ts / 2);
      faceTo(j.tpos, head, j.tquat);
    });
    if (missao?.shown && missao.mode === 'free' && !missao.movida) {
      const pos = missao.o.place({ head, yaw, ocupada: this.visible().some(j => j !== missao && j.mode !== 'fixed') });
      const dir = this.arc[2];
      if (dir) {
        const d = Math.hypot(pos.x - head.x, pos.z - head.z);
        const a = yaw - centro - 2 * meio(dir) - Math.atan((missao.w * missao.ts + gap) / (2 * d));
        pos.x = head.x - Math.sin(a) * d; pos.z = head.z - Math.cos(a) * d;
      }
      missao.tpos.copy(pos); faceTo(pos, head, missao.tquat);
    }
  }
  placeBelow(j) {
    const { head, yaw } = this.base(), d = j.o.slot?.d || .7;
    j.tpos.set(head.x - Math.sin(yaw) * d, head.y + (j.o.slot?.y ?? -.36), head.z - Math.cos(yaw) * d);
    faceTo(j.tpos, head, j.tquat); j.ts = 1; j.snap();
  }
  focus(j) {
    this.focused = j;
    for (const w of this.wins.values()) w.frame.visible = w === j && w.mode !== 'fixed';
  }
  free(j) { if (j.mode === 'arc') { this.arc = this.arc.filter(x => x !== j); this.layoutArc(); } if (j.mode !== 'fixed') j.mode = 'free'; }
  bring(j) {
    j.movida = true;
    if (this.inTheater === j) this.exitTheater(j, true);
    this.free(j);
    const head = this.space.worldToLocal(this.head());
    const dir = this.camera.getWorldDirection(new THREE.Vector3()).applyQuaternion(this.space.quaternion.clone().invert());
    dir.y = 0;
    if (dir.lengthSq() < 1e-4) dir.set(0, 0, -1); dir.normalize();
    j.tpos.copy(head).addScaledVector(dir, .8); j.tpos.y = head.y - .08;
    faceTo(j.tpos, head, j.tquat); this.focus(j);
  }
  // modo teatro = Projetor: a janela vai para a tela da parede e a sala escurece
  toggleTheater(j) {
    if (this.inTheater === j) { this.exitTheater(j); return; }
    if (this.inTheater) this.exitTheater(this.inTheater, true);
    const c = this.theaterCfg; if (!c) return;
    j.saved = { mode: j.mode, pos: j.tpos.clone(), quat: j.tquat.clone(), s: j.ts };
    if (j.mode === 'arc') { this.arc = this.arc.filter(x => x !== j); this.layoutArc(); }
    j.mode = 'theater'; this.inTheater = j;
    j.tpos.copy(c.pos).addScaledVector(c.normal, .04);
    faceTo(j.tpos, j.tpos.clone().add(c.normal), j.tquat);
    j.ts = Math.min(c.w / j.w, c.h / (j.h + .07)) * .96;
    c.onChange?.(true); this.focus(j);
  }
  exitTheater(j, silent) {
    const sv = j.saved; this.inTheater = null; this.theaterCfg?.onChange?.(false);
    if (!sv) return;
    j.mode = sv.mode === 'arc' ? 'arc' : sv.mode; j.ts = sv.s; j.tpos.copy(sv.pos); j.tquat.copy(sv.quat); j.saved = null;
    if (j.mode === 'arc' && j.shown) { this.arc = [j, ...this.arc.filter(x => x !== j)]; if (!silent) this.trimArc(); this.layoutArc(); }
  }
  // fixar: deixa uma cópia na parede (como uma prancha presa no mural); a janela continua aberta
  pin(j) {
    if (!this.pinSpots.length) return;
    const src = j.o.el ? j.canvas : j.content.material.map.image;
    const c = document.createElement('canvas'); c.width = src.width; c.height = src.height; c.getContext('2d').drawImage(src, 0, 0);
    let spot = this.pinSpots.find(s => !this.pins.some(p => p.spot === s));
    if (!spot) { const old = this.pins.shift(); spot = old.spot; this.removePin(old.j); }
    const key = `fixo-${++this.nPin}`, w = j.w, h = j.h;
    const s = Math.min(1 / w, 1.05 / h);
    const pj = this.add(key, { tex: canvasTexture(c), w, h, mode: 'fixed', fixed: spot, scale: s, pin: false, theater: true, bring: true, onClose: () => this.removePin(pj) });
    pj.content.material.needsUpdate = true;
    this.pins.push({ j: pj, spot });
    this.origin(j.group.getWorldPosition(new THREE.Vector3())); this.show(pj);
    this.toast('Fixado na parede da direita');
  }
  removePin(pj) {
    this.pins = this.pins.filter(p => p.j !== pj);
    this.hide(pj); pj.removeAfter = true;
  }
  visible() { return [...this.wins.values()].filter(j => j.shown && j.group.visible); }
  pick(rc) {
    const objs = [];
    for (const j of this.visible()) for (const p of j.parts) { p.userData.win = j; objs.push(p); }
    if (!objs.length) return null;
    const h = rc.intersectObjects(objs, false)[0];
    return h ? { win: h.object.userData.win, part: h.object.userData.part, uv: h.uv, point: h.point, distance: h.distance } : null;
  }
  pointer(id, ui, axes, dt) {
    const prev = this.hover.get(id);
    let target = null;
    if (ui) ui.win.hoverT = performance.now();
    if (ui?.part === 'content' && ui.win.o.el) {
      const el = elementAt(ui.win.o.el, ...ui.win.client(ui.uv));
      target = el?.closest(CLICKABLE);
      if (target && (target.disabled || !ui.win.o.el.contains(target))) target = null;
    }
    // janela de canvas nativo (painel da missão): o próprio dono resolve o hover pela uv
    if (prev?.win.o.onHover && (prev.win !== ui?.win || ui?.part !== 'content')) prev.win.o.onHover(id, null);
    if (ui?.part === 'content' && ui.win.o.onHover) ui.win.o.onHover(id, ui.uv);
    if (prev && (prev.win !== ui?.win || prev.part !== ui?.part || prev.target !== target)) {
      const m = prev.win.parts.find(p => p.userData.part === prev.part); if (m) m.userData.hover = false;
      if (prev.win !== ui?.win || !target) prev.win.highlight(null);
    }
    if (ui) {
      const m = ui.win.parts.find(p => p.userData.part === ui.part); if (m && ui.part !== 'content') m.userData.hover = true;
      if (ui.part === 'content' && ui.win.o.el && (!prev || prev.target !== target || ui.win.dirty)) ui.win.highlight(target);
      this.hover.set(id, { win: ui.win, part: ui.part, target });
    } else this.hover.delete(id);
    const p = this.press.get(id), ax = axes?.[2] || 0, ay = axes?.[3] || 0;
    if (p?.part === 'bar') { if (Math.abs(ay) > .15) p.dist = THREE.MathUtils.clamp(p.dist - ay * dt * 1.1, .3, 3); return; }
    if (!ui || ui.part !== 'content') return;
    if (!ui.win.o.el && ui.win.o.onScroll) { // janela de canvas (cópia de uma tela da parede): rola por linhas
      const j = ui.win; j.acc = (j.acc || 0) + (Math.abs(ay) > .3 ? ay * dt * 4 : 0);
      if (Math.abs(j.acc) >= 1) { j.o.onScroll(Math.sign(j.acc)); j.acc = 0; }
      return;
    }
    if (Math.abs(ay) > .2 && Math.abs(ay) > Math.abs(ax) && ui.win.o.el) {
      const sc = scrollableAt(ui.win.o.el, elementAt(ui.win.o.el, ...ui.win.client(ui.uv)));
      // o redesenho é marcado aqui: durante o VR, o navegador do Quest não dispara o evento 'scroll'
      if (sc) { sc.scrollTop += ay * dt * 900; ui.win.dirty = true; }
    } else if (Math.abs(ax) > .3 && ui.win.o.resizable !== false) {
      const j = ui.win; j.ts = THREE.MathUtils.clamp(j.ts * Math.exp(ax * dt * 1.2), SMIN, SMAX); j.cur.s = j.ts; if (j.mode === 'arc') this.layoutArc();
    }
  }
  isBusy(id) { const p = this.press.get(id)?.part; return p === 'bar' || p === 'cornerL' || p === 'cornerR'; }
  start(id, ui, ctl) {
    if (!ui || this.movingSpace) return;
    const j = ui.win, p = { win: j, part: ui.part, uv: ui.uv.clone(), ctl, moved: false };
    if (j.mode !== 'fixed') this.focus(j);
    if (ui.part === 'bar') {
      if (this.inTheater === j) this.exitTheater(j, true);
      if (j.o.onMoveSpace && this.press.size) return;
      j.movida = true; this.free(j); p.dist = ui.distance;
      p.start = ui.point.clone();
      p.grab = this.space.worldToLocal(ui.point.clone());
      p.off = j.group.position.clone().sub(p.grab);
      if (j.o.onMoveSpace) {
        this.movingSpace = true;
        const head = this.head();
        p.yawOffset = this.space.rotation.y - Math.atan2(head.x - ui.point.x, head.z - ui.point.z);
      }
    }
    if (ui.part === 'cornerL' || ui.part === 'cornerR') {
      const n = new THREE.Vector3(0, 0, 1).applyQuaternion(j.group.getWorldQuaternion(new THREE.Quaternion()));
      p.center = j.group.getWorldPosition(new THREE.Vector3());
      p.plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, p.center); p.d0 = Math.max(.02, ui.point.distanceTo(p.center)); p.s0 = j.ts;
    }
    if (ui.part === 'content' && j.o.el) {
      p.sc = scrollableAt(j.o.el, elementAt(j.o.el, ...j.client(ui.uv)));
      p.scroll0 = p.sc?.scrollTop || 0;
    }
    this.press.set(id, p);
  }
  end(id) {
    const p = this.press.get(id);
    if (p?.part === 'bar' && p.moved) this.onWindow('pousar');
    if (p?.part === 'bar' && p.win.o.onMoveSpace) this.movingSpace = false;
    this.press.delete(id);
  }
  click(id, ui) {
    const p = this.press.get(id);
    if (p?.moved || !ui || (p && (p.win !== ui.win || p.part !== ui.part))) return;
    const j = ui.win;
    this.origin(ui.point);
    switch (ui.part) {
      case 'close': j.o.onClose(); return;
      case 'bring': this.onClick(); this.bring(j); return;
      case 'theater': this.onClick(); this.toggleTheater(j); return;
      case 'pin': this.onWindow('pousar'); this.pin(j); return;
      case 'content': break;
      default: return;
    }
    if (!j.o.el) { this.onClick(); j.o.onClick?.(ui.uv, ui.point); return; }
    const [x, y] = j.client(ui.uv), el = elementAt(j.o.el, x, y), t = el?.closest(CLICKABLE);
    if (!t || t.disabled || !j.o.el.contains(t)) return;
    this.onClick();
    if (t instanceof HTMLSelectElement) {
      t.selectedIndex = (t.selectedIndex + 1) % t.options.length;
      t.dispatchEvent(new Event('input', { bubbles: true })); t.dispatchEvent(new Event('change', { bubbles: true }));
    } else if (t instanceof HTMLInputElement && t.type === 'range') {
      const r = t.getBoundingClientRect(), k = THREE.MathUtils.clamp((x - r.left) / r.width, 0, 1);
      t.value = +t.min + k * (t.max - t.min);
      t.dispatchEvent(new Event('input', { bubbles: true })); t.dispatchEvent(new Event('change', { bubbles: true }));
    } else if ((t instanceof HTMLInputElement && !['checkbox', 'radio', 'button', 'submit'].includes(t.type)) || t instanceof HTMLTextAreaElement) {
      t.focus(); this.toast('Campo de texto: no VR, use as opções prontas. Para digitar, saia do VR.');
    } else t.click();
    j.dirty = true;
  }
  tick(now, dt, rayOf) {
    const head = this.head();
    for (const p of this.press.values()) {
      rayOf(p.ctl, this.ray);
      const j = p.win;
      if (p.part === 'bar') {
        const point = this.ray.ray.at(p.dist, new THREE.Vector3());
        if (point.distanceTo(p.start) > .015) p.moved = true;
        if (j.o.onMoveSpace) { j.o.onMoveSpace(p.grab, point, head, p.yawOffset); continue; }
        j.tpos.copy(this.space.worldToLocal(point)).add(p.off);
        faceTo(j.tpos, this.space.worldToLocal(head.clone()), j.tquat); j.cur.pos.copy(j.tpos); j.cur.quat.copy(j.tquat);
      } else if (p.plane) {
        const q = this.ray.ray.intersectPlane(p.plane, new THREE.Vector3());
        if (q) { j.ts = THREE.MathUtils.clamp(p.s0 * q.distanceTo(p.center) / p.d0, SMIN, SMAX); j.cur.s = j.ts; if (j.mode === 'arc') this.layoutArc(); }
      } else if (p.part === 'content' && !j.o.el && j.o.onScroll) {
        const h = this.ray.intersectObject(j.content, false)[0];
        if (h) {
          const dv = h.uv.y - p.uv.y, passo = .22; // um quarto da altura arrastado = uma linha de cartões
          if (Math.abs(dv) > .04) p.moved = true;
          if (Math.abs(dv) >= passo) { j.o.onScroll(dv > 0 ? 1 : -1); p.uv.y += Math.sign(dv) * passo; }
        }
      } else if (p.part === 'content' && p.sc) {
        const h = this.ray.intersectObject(j.content, false)[0];
        if (h) {
          const dy = (h.uv.y - p.uv.y) * j.o.el.getBoundingClientRect().height;
          if (Math.abs(dy) > 10) p.moved = true;
          if (p.moved) { p.sc.scrollTop = p.scroll0 + dy; j.dirty = true; }
        }
      }
    }
    const k = 1 - Math.exp(-dt * 12);
    let drew = false;
    for (const j of [...this.wins.values()]) {
      if (j.o.el) {
        const open = j.o.isOpen();
        if (open && !j.shown) this.show(j); else if (!open && j.shown) this.hide(j);
        if (!drew && j.shown && j.dirty && now - j.last > 80) { j.render(); drew = true; }
      }
      if (!j.group.visible) continue;
      j.cur.pos.lerp(j.tpos, k); j.cur.quat.slerp(j.tquat, k); j.cur.s += (j.ts - j.cur.s) * k;
      let f = 1, from = null;
      if (j.anim) {
        const q = Math.min(1, (now - j.anim.t0) / ANIM_MS); f = j.anim.dir > 0 ? ease(q) : 1 - ease(q); from = j.anim.from;
        if (q >= 1) {
          if (j.anim.dir < 0) { j.group.visible = false; if (j.removeAfter) this.dispose(j); j.anim = null; continue; }
          j.anim = null;
        }
      }
      if (from) j.group.position.lerpVectors(from, j.cur.pos, f); else j.group.position.copy(j.cur.pos);
      j.group.quaternion.copy(j.cur.quat); j.group.scale.setScalar(j.cur.s * Math.max(.03, f));
      // cantos aparecem com o raio por perto; botões acendem sob o raio (teatro fica aceso no teatro)
      const near = now - j.hoverT < 300 || [...this.press.values()].some(p => p.win === j && p.plane);
      j.corners.forEach(c => { c.visible = near; });
      for (const m of j.parts) if (m.userData.t) {
        const active = m.userData.hover || (m === j.spaceBar && this.movingSpace) || (m.userData.part === 'theater' && this.inTheater === j);
        m.material.map = m.userData.t[active ? 1 : 0];
        if (m === j.spaceBar) j.o.highlightSpace(active);
      }
    }
    this.toasts = this.toasts.filter(t => {
      const age = now - t.t0;
      if (age > 3600) { this.scene.remove(t.m); t.m.material.map.dispose(); t.m.material.dispose(); return false; }
      t.m.material.opacity = Math.min(1, (3600 - age) / 400);
      return true;
    });
  }
  dispose(j) {
    this.space.remove(j.group); this.wins.delete(j.key);
    j.group.traverse(o => { if (o.isMesh) { o.geometry.dispose(); if (o === j.content) o.material.map?.dispose(); o.material.dispose(); } });
  }
  // ao sair do VR: tudo some e as cópias fixadas são descartadas
  reset() {
    if (this.inTheater) this.exitTheater(this.inTheater, true);
    for (const p of this.pins) this.dispose(p.j);
    this.pins = []; this.arc = []; this.focused = null; this.press.clear(); this.hover.clear();
    this.movingSpace = false; this.lastOrigin = null;
    for (const j of this.wins.values()) {
      j.movida = false; j.highlight(null);
      for (const part of j.parts) part.userData.hover = false;
      j.shown = false; j.placed = false; j.group.visible = false; j.anim = null; j.mode = j.o.mode || 'arc';
    }
  }
  toast(msg) {
    const c = document.createElement('canvas'), ctx = c.getContext('2d'), fs = 34;
    ctx.font = `600 ${fs}px Jost, Inter, system-ui, sans-serif`;
    const w = Math.min(1400, Math.ceil(ctx.measureText(msg).width) + 64); c.width = w; c.height = 72;
    ctx.font = `600 ${fs}px Jost, Inter, system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(27,32,38,.94)'; ctx.beginPath(); ctx.roundRect(0, 0, w, 72, 36); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle'; ctx.fillText(msg, 32, 37);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w / 72 * .036, .036), new THREE.MeshBasicMaterial({ map: canvasTexture(c), transparent: true, toneMapped: false, depthTest: false }));
    m.renderOrder = 997;
    const head = this.head(), dir = this.camera.getWorldDirection(new THREE.Vector3());
    this.toasts.forEach(t => { t.m.position.y += .045; });
    m.position.copy(head).addScaledVector(dir, .75); m.position.y = head.y + .2; m.lookAt(head);
    this.scene.add(m); this.toasts.push({ m, t0: performance.now() });
  }
}
