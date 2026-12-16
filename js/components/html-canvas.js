/* Desenha um elemento HTML num canvas, para mostrar os painéis da sala dentro do VR.
   O navegador continua montando o HTML normalmente; aqui só lemos a posição de cada caixa
   e de cada palavra e pintamos no canvas. Cobre o que os painéis usam: fundo, borda,
   cantos arredondados, texto quebrado em linhas, imagens, canvas, campos e rolagem.
   Não cobre sombra, pseudo-elementos (::before/::after) nem gradiente (usa a 1ª cor). */

const SKIP = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'svg', 'SVG', 'OPTION']);
const range = document.createRange();
const transparent = c => !c || c === 'transparent' || c === 'rgba(0, 0, 0, 0)';

function radius(style, w, h) {
  const r = parseFloat(style.borderTopLeftRadius) || 0;
  return Math.min(r, w / 2, h / 2);
}
function rrect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (r > 0) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h);
}
function firstColor(bgImage) {
  const m = /rgba?\([^)]+\)|#[0-9a-f]{3,8}/i.exec(bgImage || '');
  return m ? m[0] : null;
}

/** Pinta `root` em `canvas` com `scale` pixels de canvas por pixel CSS.
    Devolve o tamanho CSS do elemento, para a janela 3D acertar a proporção. */
export function renderDOM(root, canvas, { scale = 2, base = '#f6f7f8' } = {}) {
  const box = root.getBoundingClientRect();
  const W = Math.max(1, Math.ceil(box.width)), H = Math.max(1, Math.ceil(box.height));
  if (canvas.width !== W * scale || canvas.height !== H * scale) { canvas.width = W * scale; canvas.height = H * scale; }
  const ctx = canvas.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const rootStyle = getComputedStyle(root);
  const R = radius(rootStyle, W, H);
  ctx.save();
  rrect(ctx, 0, 0, W, H, R); ctx.clip();
  // fundo opaco: o vidro fosco do desktop não existe no VR
  ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
  const ox = box.left, oy = box.top;
  const clips = [{ x: 0, y: 0, w: W, h: H }];
  const visible = (x, y, w, h) => { const c = clips[clips.length - 1]; return x < c.x + c.w && x + w > c.x && y < c.y + c.h && y + h > c.y; };

  function text(node, style, alpha) {
    const raw = node.nodeValue; if (!raw || !raw.trim()) return;
    const up = style.textTransform === 'uppercase', low = style.textTransform === 'lowercase';
    const tx = s => (up ? s.toUpperCase() : low ? s.toLowerCase() : s);
    ctx.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ctx.fillStyle = style.color; ctx.globalAlpha = alpha; ctx.textBaseline = 'middle';
    try { ctx.letterSpacing = style.letterSpacing === 'normal' ? '0px' : style.letterSpacing; } catch { /* navegador sem letterSpacing */ }
    range.selectNodeContents(node);
    const rects = range.getClientRects();
    if (!rects.length) return;
    if (rects.length === 1) {
      const r = rects[0]; if (!visible(r.left - ox, r.top - oy, r.width, r.height)) return;
      ctx.fillText(tx(raw.replace(/\s+/g, ' ').trim()), r.left - ox, r.top - oy + r.height / 2);
      return;
    }
    // texto quebrado em várias linhas: uma palavra por vez, na posição que o navegador deu
    const re = /\S+/g; let m;
    while ((m = re.exec(raw))) {
      range.setStart(node, m.index); range.setEnd(node, m.index + m[0].length);
      const r = range.getBoundingClientRect();
      if (!r.width || !visible(r.left - ox, r.top - oy, r.width, r.height)) continue;
      ctx.fillText(tx(m[0]), r.left - ox, r.top - oy + r.height / 2);
    }
  }

  function border(style, x, y, w, h, r) {
    const sides = ['Top', 'Right', 'Bottom', 'Left'].map(s => ({ s, w: parseFloat(style[`border${s}Width`]) || 0, c: style[`border${s}Color`], st: style[`border${s}Style`] }));
    const on = sides.filter(b => b.w > 0 && b.st !== 'none' && !transparent(b.c));
    if (!on.length) return;
    if (on.length === 4 && on.every(b => b.w === on[0].w && b.c === on[0].c)) {
      const bw = on[0].w; rrect(ctx, x + bw / 2, y + bw / 2, w - bw, h - bw, Math.max(0, r - bw / 2));
      ctx.strokeStyle = on[0].c; ctx.lineWidth = bw; ctx.setLineDash(on[0].st === 'dashed' ? [4, 3] : on[0].st === 'dotted' ? [1.5, 2.5] : []); ctx.stroke(); ctx.setLineDash([]);
      return;
    }
    for (const b of on) {
      ctx.fillStyle = b.c;
      if (b.s === 'Top') ctx.fillRect(x, y, w, b.w);
      if (b.s === 'Bottom') ctx.fillRect(x, y + h - b.w, w, b.w);
      if (b.s === 'Left') ctx.fillRect(x, y, b.w, h);
      if (b.s === 'Right') ctx.fillRect(x + w - b.w, y, b.w, h);
    }
  }

  function image(el, style, x, y, w, h, r) {
    if (el instanceof HTMLImageElement && !(el.complete && el.naturalWidth)) return;
    const iw = el.naturalWidth || el.width, ih = el.naturalHeight || el.height;
    let sx = 0, sy = 0, sw = iw, sh = ih;
    if (style.objectFit === 'cover' && iw && ih) {
      const k = Math.max(w / iw, h / ih); sw = w / k; sh = h / k; sx = (iw - sw) / 2; sy = (ih - sh) / 2;
    }
    ctx.save(); rrect(ctx, x, y, w, h, r); ctx.clip();
    try { ctx.drawImage(el, sx, sy, sw, sh, x, y, w, h); } catch { /* imagem de outra origem */ }
    ctx.restore();
  }

  function field(el, style, x, y, w, h) {
    const pl = parseFloat(style.paddingLeft) || 4;
    ctx.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`; ctx.textBaseline = 'middle';
    if (el.type === 'checkbox' || el.type === 'radio') {
      ctx.strokeStyle = '#8a949e'; ctx.lineWidth = 1.2; rrect(ctx, x + .5, y + .5, w - 1, h - 1, el.type === 'radio' ? w / 2 : 3); ctx.stroke();
      if (el.checked) { ctx.fillStyle = '#257de0'; rrect(ctx, x + 3, y + 3, w - 6, h - 6, el.type === 'radio' ? w / 2 : 2); ctx.fill(); }
      return;
    }
    if (el.type === 'range') {
      const k = (el.value - el.min) / ((el.max - el.min) || 1);
      ctx.fillStyle = '#d5dbe1'; ctx.fillRect(x, y + h / 2 - 2, w, 4);
      ctx.fillStyle = '#257de0'; ctx.fillRect(x, y + h / 2 - 2, w * k, 4);
      ctx.beginPath(); ctx.arc(x + w * k, y + h / 2, 7, 0, Math.PI * 2); ctx.fill();
      return;
    }
    let v, color = style.color;
    if (el instanceof HTMLSelectElement) v = (el.options[el.selectedIndex]?.text || '') + '  ▾';
    else { v = el.value; if (!v) { v = el.placeholder || ''; color = '#8a949e'; } }
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.fillStyle = color;
    if (el instanceof HTMLTextAreaElement) {
      const lh = parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.35; let yy = y + (parseFloat(style.paddingTop) || 4) + lh / 2, line = '';
      for (const word of v.split(/\s+/)) {
        const t = line ? line + ' ' + word : word;
        if (ctx.measureText(t).width > w - 2 * pl && line) { ctx.fillText(line, x + pl, yy); yy += lh; line = word; } else line = t;
      }
      ctx.fillText(line, x + pl, yy);
    } else ctx.fillText(v, x + pl, y + h / 2);
    ctx.restore();
  }

  function walk(el, inherited, alpha) {
    if (el.nodeType === Node.TEXT_NODE) { text(el, inherited, alpha); return; }
    if (el.nodeType !== Node.ELEMENT_NODE || SKIP.has(el.tagName)) return;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return;
    const a = el === root ? 1 : alpha * (parseFloat(style.opacity) || 0); if (a < .02) return; // a opacidade do próprio painel é coisa do desktop
    const rc = el.getBoundingClientRect();
    const x = rc.left - ox, y = rc.top - oy, w = rc.width, h = rc.height;
    const r = radius(style, w, h);
    if (el !== root && w && h && visible(x, y, w, h)) {
      ctx.globalAlpha = a;
      const bg = transparent(style.backgroundColor) ? firstColor(style.backgroundImage) : style.backgroundColor;
      if (bg && !transparent(bg)) { ctx.fillStyle = bg; rrect(ctx, x, y, w, h, r); ctx.fill(); }
      border(style, x, y, w, h, r);
      if (el instanceof HTMLImageElement || el instanceof HTMLCanvasElement) { image(el, style, x, y, w, h, r); ctx.globalAlpha = 1; return; }
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement) { field(el, style, x, y, w, h); ctx.globalAlpha = 1; return; }
    } else if (el !== root && !visible(x, y, w, h) && style.overflow !== 'visible') return;
    const clipped = el !== root && (style.overflowX !== 'visible' || style.overflowY !== 'visible');
    if (clipped) {
      const c = clips[clips.length - 1];
      const nx = Math.max(c.x, x), ny = Math.max(c.y, y);
      clips.push({ x: nx, y: ny, w: Math.max(0, Math.min(c.x + c.w, x + w) - nx), h: Math.max(0, Math.min(c.y + c.h, y + h) - ny) });
      ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    }
    for (const ch of el.childNodes) walk(ch, style, a);
    // O canvas não herda a barra de rolagem do navegador. Marque a parte visível da lista.
    if (style.overflowY === 'auto' && el.scrollHeight > el.clientHeight + 2 && h > 0) {
      const trilho = h - 16, altura = Math.max(22, trilho * el.clientHeight / el.scrollHeight);
      const pos = el.scrollTop / (el.scrollHeight - el.clientHeight);
      ctx.fillStyle = '#8a979b'; ctx.globalAlpha = 1;
      rrect(ctx, x + w - 10, y + 8 + (trilho - altura) * pos, 5, altura, 2.5); ctx.fill();
    }
    if (clipped) { clips.pop(); ctx.restore(); }
  }

  walk(root, rootStyle, 1);
  ctx.restore();
  ctx.globalAlpha = 1;
  return { W, H };
}

/** O elemento de `root` que está no ponto (x, y) da tela, mesmo coberto por outro painel. */
export function elementAt(root, x, y) {
  // O jeito rápido só enxerga o que está dentro da tela da página e por cima de tudo. No Quest,
  // durante o VR, a página 2D fica escondida e o painel pode estar fora da tela dela; aí a busca
  // segue pela geometria do próprio painel, que não depende da página estar à vista.
  if (x >= 0 && y >= 0 && x < innerWidth && y < innerHeight) {
    for (const el of document.elementsFromPoint(x, y)) if (root.contains(el)) return el;
  }
  return geometricAt(root, x, y);
}
/** Para o teste no computador: força o caminho geométrico, como no Quest. */
export function elementAtGeometrico(root, x, y) {
  return geometricAt(root, x, y);
}

/** O elemento mais interno e mais à frente (último na ordem do documento) sob o ponto,
 *  respeitando o recorte de quem rola ou esconde o que transborda. */
function geometricAt(root, x, y) {
  let best = null;
  const dentro = (r, c) => x >= Math.max(r.left, c.l) && x <= Math.min(r.right, c.r) && y >= Math.max(r.top, c.t) && y <= Math.min(r.bottom, c.b);
  const walk = (el, clip) => {
    for (const ch of el.children) {
      const cs = getComputedStyle(ch);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      const r = ch.getBoundingClientRect();
      if (cs.display !== 'contents' && dentro(r, clip) && cs.pointerEvents !== 'none') best = ch;
      const corta = cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
      walk(ch, corta ? { l: Math.max(clip.l, r.left), r: Math.min(clip.r, r.right), t: Math.max(clip.t, r.top), b: Math.min(clip.b, r.bottom) } : clip);
    }
  };
  const r = root.getBoundingClientRect(), clip = { l: r.left, r: r.right, t: r.top, b: r.bottom };
  if (!dentro(r, clip)) return null;
  best = root; walk(root, clip);
  return best;
}

/** O ancestral de `el` (dentro de `root`) que rola na vertical. */
export function scrollableAt(root, el) {
  for (let e = el; e && root.contains(e); e = e.parentElement) {
    const oy = getComputedStyle(e).overflowY;
    if ((oy === 'auto' || oy === 'scroll') && e.scrollHeight > e.clientHeight + 2) return e;
  }
  return null;
}
