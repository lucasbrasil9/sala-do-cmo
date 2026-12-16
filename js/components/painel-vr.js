/* Painel nativo do VR: um canvas numa placa 3D, com regiões de toque próprias.
   Não depende do HTML da página: o toque chega como coordenada na textura (uv), convertida em
   pixel do canvas e comparada com as regiões que o desenho registrou. Assim funciona igual no
   Quest e no computador. A moldura (mover, fechar, aproximar) é da janela do VR que mostra
   esta textura (vr-janelas.js, openCanvas).

   Uso: painel.desenhar(ui => { ui.texto(...); ui.botao('ok', ...); });
        painel.pickUV(uv) -> { id, dados } | null
        painel.apontar(origem, id) marca o hover; painel.tick() redesenha se mudou. */
import * as THREE from 'three';

export const COR = {
  papel: '#fbf8f1', tinta: '#1b2026', suave: '#5d6772', linha: 'rgba(27,32,38,.14)',
  coral: '#ff6f5e', coralEsc: '#e4513e', coralClaro: '#ffe3de', verde: '#2f8a5a', verdeClaro: '#e3f2e9',
  ambar: '#8a5a00', ambarClaro: '#fbefd6', chip: '#f0ebe0',
};

export class PainelVR {
  constructor({ largura = .64, W = 1600, H = 1000, fonte = 'system-ui, sans-serif' }) {
    this.W = W; this.H = H; this.fonte = fonte; this.largura = largura; this.altura = largura * H / W;
    this.canvas = document.createElement('canvas'); this.canvas.width = W; this.canvas.height = H;
    this.ctx = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 8;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.magFilter = THREE.LinearFilter;
    this.ativo = false; // só redesenha enquanto a janela que mostra a textura está aberta
    this.regioes = []; this.hovers = new Map(); this.sujo = true; this.render = null; this.flash = null;
    this.ui = this.criarUI();
  }
  mostrar(on) { if (on && !this.ativo) this.sujo = true; this.ativo = on; }
  desenhar(fn) { this.render = fn; this.sujo = true; }
  invalidar() { this.sujo = true; }
  hover(id) { for (const v of this.hovers.values()) if (v === id) return true; return false; }
  apontar(origem, id) {
    const antes = this.hovers.get(origem) ?? null;
    if (antes === (id ?? null)) return false;
    if (id == null) this.hovers.delete(origem); else this.hovers.set(origem, id);
    this.sujo = true; return true;
  }
  // feedback de toque: a região pisca em coral por um instante
  piscar(id) { this.flash = { id, ate: performance.now() + 220 }; this.sujo = true; }
  tick(now = performance.now()) {
    if (this.flash && now > this.flash.ate) { this.flash = null; this.sujo = true; }
    if (!this.sujo || !this.render || !this.ativo) return;
    this.regioes = [];
    const x = this.ctx;
    x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, this.W, this.H);
    x.fillStyle = COR.papel; x.beginPath(); x.roundRect(0, 0, this.W, this.H, 36); x.fill();
    this.render(this.ui);
    this.tex.needsUpdate = true; this.sujo = false;
  }
  pickUV(uv) {
    if (!uv) return null;
    const px = uv.x * this.W, py = (1 - uv.y) * this.H;
    for (let k = this.regioes.length - 1; k >= 0; k--) {
      const r = this.regioes[k];
      if (!r.desabilitado && px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h) return { id: r.id, dados: r.dados };
    }
    return null;
  }

  criarUI() {
    const p = this, x = this.ctx;
    const fonte = (tam, peso = 500) => `${peso} ${tam}px ${p.fonte}`;
    const rr = (X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
    const quebrar = (txt, larg, max = 99) => {
      const linhas = []; let atual = '';
      for (const palavra of String(txt).split(/\s+/)) {
        const t = atual ? atual + ' ' + palavra : palavra;
        if (x.measureText(t).width > larg && atual) { linhas.push(atual); atual = palavra; } else atual = t;
      }
      if (atual) linhas.push(atual);
      if (linhas.length > max) { const l = linhas.slice(0, max); let u = l[max - 1]; while (x.measureText(u + '…').width > larg && u.length) u = u.slice(0, -1); l[max - 1] = u + '…'; return l; }
      return linhas;
    };
    const ui = {
      W: p.W, H: p.H, ctx: x, fonte, rr, quebrar,
      hover: id => p.hover(id),
      flash: id => p.flash?.id === id,
      regiao(id, X, Y, w, h, dados, desabilitado = false) { p.regioes.push({ id, x: X, y: Y, w, h, dados, desabilitado }); },
      // texto com quebra; devolve a altura ocupada
      texto(txt, X, Y, { tam = 34, peso = 500, cor = COR.tinta, larg = 2000, max = 99, alinhar = 'left', entre = 1.3 } = {}) {
        x.font = fonte(tam, peso); x.fillStyle = cor; x.textAlign = alinhar; x.textBaseline = 'top';
        const linhas = quebrar(txt, larg, max);
        linhas.forEach((l, k) => x.fillText(l, X, Y + k * tam * entre));
        x.textAlign = 'left';
        return linhas.length * tam * entre;
      },
      caixa(X, Y, w, h, { fundo = '#fff', borda = COR.linha, esp = 2, raio = 22 } = {}) {
        rr(X, Y, w, h, raio); if (fundo) { x.fillStyle = fundo; x.fill(); }
        if (borda) { x.strokeStyle = borda; x.lineWidth = esp; x.stroke(); }
      },
      // botão grande: primario (coral cheio), secundario (contorno) ou chip (opção marcável)
      botao(id, X, Y, w, h, rotulo, { tipo = 'secundario', marcado = false, desabilitado = false, tam = 36, dados, sub } = {}) {
        const hv = !desabilitado && ui.hover(id), fl = ui.flash(id);
        let fundo = '#fff', borda = 'rgba(27,32,38,.28)', cor = COR.tinta, esp = 3;
        if (tipo === 'primario') { fundo = desabilitado ? '#e6e1d7' : hv ? COR.coralEsc : COR.coral; borda = null; cor = desabilitado ? '#9a938a' : '#fff'; }
        else if (tipo === 'chip') { fundo = marcado ? COR.coralClaro : hv ? '#fff' : COR.chip; borda = marcado ? COR.coral : hv ? 'rgba(27,32,38,.4)' : null; esp = marcado ? 5 : 3; }
        else { fundo = hv ? COR.chip : '#fff'; borda = hv ? COR.tinta : 'rgba(27,32,38,.28)'; }
        if (desabilitado && tipo !== 'primario') { cor = '#9a938a'; }
        if (fl) { fundo = COR.coral; cor = '#fff'; }
        if (hv && !fl) { rr(X - 6, Y - 6, w + 12, h + 12, h / 2 + 6); x.strokeStyle = 'rgba(255,111,94,.45)'; x.lineWidth = 6; x.stroke(); }
        rr(X, Y, w, h, Math.min(h / 2, 28)); x.fillStyle = fundo; x.fill();
        if (borda) { x.strokeStyle = borda; x.lineWidth = esp; x.stroke(); }
        x.font = fonte(tam, tipo === 'primario' || marcado ? 700 : 600); x.fillStyle = cor; x.textBaseline = 'middle';
        if (tipo === 'chip') {
          // marca de rádio à esquerda: o estado fica legível sem depender só da cor
          const cx = X + 34, cy = Y + h / 2;
          x.beginPath(); x.arc(cx, cy, 13, 0, Math.PI * 2); x.strokeStyle = marcado ? COR.coralEsc : 'rgba(27,32,38,.45)'; x.lineWidth = 4; x.stroke();
          if (marcado) { x.beginPath(); x.arc(cx, cy, 7, 0, Math.PI * 2); x.fillStyle = COR.coralEsc; x.fill(); }
          x.fillStyle = cor; x.textAlign = 'left';
          if (sub) {
            x.textBaseline = 'alphabetic'; x.fillText(quebrar(rotulo, w - 76, 1)[0], X + 62, Y + h / 2 - 4);
            x.font = fonte(tam * .72, 500); x.fillStyle = COR.suave; x.fillText(quebrar(sub, w - 76, 1)[0], X + 62, Y + h / 2 + tam * .72);
          } else x.fillText(quebrar(rotulo, w - 76, 1)[0], X + 62, Y + h / 2 + 2);
        } else { x.textAlign = 'center'; x.fillText(rotulo, X + w / 2, Y + h / 2 + 2); }
        x.textAlign = 'left'; x.textBaseline = 'top';
        ui.regiao(id, X - 4, Y - 4, w + 8, h + 8, dados, desabilitado);
      },
      /* cartão tocável (persona, post): sombra que sobe sob o raio, halo coral, pisca ao toque.
         Desenha só o fundo e registra a região; o conteúdo vem depois. Devolve { hv, on, fl }. */
      cartao(id, X, Y, w, h, { marcado = false, desabilitado = false, dados, raio = 24 } = {}) {
        const hv = !desabilitado && ui.hover(id), fl = ui.flash(id);
        x.save();
        x.shadowColor = 'rgba(40,30,20,' + (hv ? .22 : desabilitado ? 0 : .08) + ')'; x.shadowBlur = hv ? 28 : 10; x.shadowOffsetY = hv ? 10 : 3;
        rr(X, Y, w, h, raio); x.fillStyle = fl ? COR.coralClaro : marcado ? '#fff4f1' : desabilitado ? '#f3efe7' : '#fff'; x.fill();
        x.restore();
        rr(X, Y, w, h, raio); x.strokeStyle = marcado ? COR.coral : hv ? COR.tinta : COR.linha; x.lineWidth = marcado ? 6 : hv ? 4 : 3; x.stroke();
        if (hv && !marcado) { rr(X - 8, Y - 8, w + 16, h + 16, raio + 8); x.strokeStyle = 'rgba(255,111,94,.45)'; x.lineWidth = 6; x.stroke(); }
        ui.regiao(id, X, Y, w, h, dados, desabilitado);
        return { hv, on: marcado, fl };
      },
      // etiqueta arredondada; devolve a largura
      pilula(txt, X, Y, { tam = 22, fundo = COR.chip, cor = COR.tinta, peso = 800, alinhar = 'left', alt = tam * 1.6 } = {}) {
        x.font = fonte(tam, peso); const w = x.measureText(txt).width + tam * 1.2, X0 = alinhar === 'right' ? X - w : alinhar === 'center' ? X - w / 2 : X;
        rr(X0, Y, w, alt, alt / 2); x.fillStyle = fundo; x.fill();
        x.fillStyle = cor; x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillText(txt, X0 + w / 2, Y + alt / 2 + 1);
        x.textAlign = 'left'; x.textBaseline = 'top';
        return w;
      },
      // selo redondo com número ou ✓ (seleção e ordem)
      selo(txt, cx, cy, { r = 26, fundo = COR.coral, cor = '#fff', tam = 30 } = {}) {
        x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.fillStyle = fundo; x.fill();
        x.lineWidth = 4; x.strokeStyle = '#fff'; x.stroke();
        x.font = fonte(tam, 800); x.fillStyle = cor; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(txt, cx, cy + 2);
        x.textAlign = 'left'; x.textBaseline = 'top';
      },
    };
    return ui;
  }
}
