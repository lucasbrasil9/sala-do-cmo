/* Missão do VR: a decisão de pauta da semana, como uma janela que acompanha a sala.
   Público → 2 posts reais como evidência → pedido ao Baú → revisão (aprovar ou ajustar)
   → responsável, data e métrica do teste real → pauta no Calendário.

   A missão não manda na sala. Ela lê o estado da sala (filtro de persona nas janelas, posts
   selecionados, pedidos do Baú, entregas) e mostra em que passo a pessoa está, venha o passo
   do painel ou dos objetos. Os atalhos do painel mexem na mesma sala. A janela se move,
   fecha e volta pela pasta da missão, na mesa.

   Desenho de interação (aula 4, Bruno):
   - golfo de execução: cada passo diz o que fazer em uma frase e tem o atalho no painel;
     uma plaquinha sobre o objeto da sala diz o passo que se faz ali;
   - golfo de avaliação: a régua no topo mostra onde a pessoa está e quais passos já foram;
     cada toque pisca, faz clique e vibra o controle, e a sala responde;
   - nada é trilho: os passos feitos na régua podem ser revistos, e depois de agendar a sala
     segue aberta para outra pauta.

   A cena entra por `app` (index.html): leitura do estado, efeitos na sala e registro. */
import { COR } from './painel-vr.js';

const PASSOS = ['Público', 'Evidência', 'Pedido', 'Revisão', 'Agenda'];
const NOMES = ['persona', 'evidencia', 'pedido', 'revisao', 'agenda'];
const REGUA = { persona: 0, evidencia: 1, pedido: 2, trabalhando: 2, revisao: 3, agenda: 4, fim: 5 };
const PEDIDOS = [
  ['Sugerir uma pauta a partir destes posts', 'Ideia central, objetivo e por que agir agora'],
  ['Adaptar o gancho para o público', 'O que aproveitar e o que trocar em cada post'],
  ['Cruzar estes posts com o pilar da semana', 'Aprendizagem por projetos'],
];
const AJUSTES = ['Mais curta', 'Mais perto do aluno', 'Outro gancho'];
const METRICAS = [['Salvamentos', '≥ 2% de quem viu'], ['Retenção aos 3 s', '≥ 60% no Reel'], ['Comentários', '≥ 20 no primeiro dia']];
const mmss = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const DIAS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const fmtDia = d => `${DIAS[d.getDay()]} ${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
const ESPERA_MS = 650; // depois de um passo concluído, o painel mostra o resultado antes de seguir

export class FluxoPauta {
  constructor({ painel, app }) {
    this.painel = painel; this.app = app;
    Object.assign(this, { passo: 'persona', auto: 'persona', ver: null, trocaEm: 0, aviso: '', pedido: 0, ajustando: false,
      t0: 0, fim: 0, tEnvio: 0, resp: 0, data: 0, metrica: 0, ultimoSeg: -1, agenda: null, rAgendado: null, chave: '' });
    this.logados = new Set();
    this.seed = new Set(app.pedidos().map(r => r.id)); // pedidos de exemplo não contam como da missão
    this.datas = this.proximasDatas();
    this.sincronizar(performance.now());
    painel.desenhar(ui => this.desenhar(ui));
  }
  proximasDatas() {
    const out = [], d = new Date(this.app.hoje()); d.setHours(12, 0, 0, 0);
    while (out.length < 3) { d.setDate(d.getDate() + 1); if ([1, 3, 5].includes(d.getDay())) out.push(new Date(d)); }
    return out;
  }
  log(atividade, detalhe = '', objeto = 'missão') { this.app.registrar(atividade, { objeto, detalhe }); }

  /* ---------- leitura da sala ---------- */
  get persona() { return this.app.personaAtiva(); }
  get posts() { return this.app.postsSelecionados(); }
  // o pedido da missão: a sugestão de pauta mais recente feita nesta sessão, já enviada
  get r() { return this.app.pedidos().find(r => !this.seed.has(r.id) && r.formato === 'Sugestão de pauta' && r.status !== 'rascunho') || null; }
  get e() { const r = this.r; return r ? [...r.entregas].reverse().find(x => x.status === 'validar' || x.status === 'aprovada') || null : null; }
  calcular() {
    const r = this.r, e = this.e;
    if (r && this.rAgendado === r.id) {
      // depois de agendar, a sala segue aberta: mexer na seleção começa outra pauta
      if (this.posts.join() === this.agenda.posts.join()) return 'fim';
    } else {
      if (e?.status === 'aprovada') return 'agenda';
      if (e?.status === 'validar') return 'revisao';
      if (r?.status === 'execucao') return 'trabalhando';
    }
    if (!this.persona) return 'persona';
    if (this.posts.length < 2) return 'evidencia';
    return 'pedido';
  }
  sincronizar(now) {
    const auto = this.calcular();
    if (auto !== this.auto) {
      const ia = REGUA[this.auto], ib = REGUA[auto];
      if (!this.t0 && ib > 0) { this.t0 = now; this.log('Início da missão'); }
      if (ib > ia && !this.logados.has(ia)) { this.logados.add(ia); this.log('Passo concluído', PASSOS[ia] || ''); }
      if (auto === 'trabalhando') this.tEnvio = now;
      if (auto === 'fim' && !this.fim) this.fim = now;
      if (this.auto === 'fim' && auto !== 'fim') { this.fim = 0; this.t0 = now; this.logados.clear(); this.log('Início de outra pauta'); }
      this.auto = auto; this.ver = null; this.aviso = ''; this.ajustando = false;
      // passo que avança espera um instante para a pessoa ver o que fez; trabalho do Baú muda na hora
      this.trocaEm = ib > ia && !['trabalhando', 'revisao'].includes(auto) ? now + ESPERA_MS : now;
    }
    const alvo = this.ver || (now >= this.trocaEm ? this.auto : this.passo);
    if (alvo !== this.passo) { this.passo = alvo; this.painel.invalidar(); }
    this.app.farol?.(this.app.missaoAberta?.() ? { persona: 'persona', evidencia: 'janela', pedido: 'bau', revisao: 'bau', agenda: 'calendario' }[this.passo] || null : null, this.passo);
    // a sala mudou por fora do painel (filtro, seleção, entrega): redesenha
    const r = this.r, chave = [this.persona, this.posts.join(','), r?.id, r?.status, this.e?.id, this.e?.status].join('|');
    if (chave !== this.chave) { this.chave = chave; this.painel.invalidar(); }
  }

  /* ---------- ações do painel (mexem na mesma sala que os objetos) ---------- */
  escolherPersona(id) {
    this.app.escolherPersona(id);
    const p = this.app.personas.find(x => x.id === id);
    this.aviso = `A janela 1 agora mostra os posts de ${p.curto}.`;
    this.log('Escolheu público', p.nome, 'persona'); this.ver = null; this.painel.invalidar();
  }
  alternarPost(id) {
    const tem = this.posts.includes(id);
    if (!tem && this.posts.length >= 2) { this.aviso = 'Já são 2. Toque num escolhido para trocar.'; this.app.som?.('errar'); this.painel.invalidar(); return; }
    this.app.alternarPost(id); this.aviso = '';
    this.log(tem ? 'Desmarcou post' : 'Escolheu post', this.app.post(id).titulo, 'janela 1');
    this.painel.invalidar();
  }
  enviar() {
    const p = this.app.personas.find(x => x.id === this.persona), [titulo] = PEDIDOS[this.pedido];
    this.app.enviarPedido({ persona: this.persona, posts: this.posts, pedido: `${titulo} para ${(p?.nome || 'o público').toLowerCase()}.` });
    this.log('Enviou pedido', titulo, 'Baú Mágico');
  }
  aprovar() { this.app.aprovar(this.r, this.e); }
  ajustar(k) { this.app.ajustar(this.r, this.e, AJUSTES[k]); this.log('Pediu ajuste', AJUSTES[k], 'Baú Mágico'); }
  agendar() {
    const r = this.r, e = this.e, data = this.datas[this.data], resp = this.app.responsaveis[this.resp], [met, alvo] = METRICAS[this.metrica];
    const revisao = new Date(data); revisao.setDate(revisao.getDate() + 7);
    this.agenda = { data, resp, metrica: `${met} ${alvo}`, revisao, titulo: e.titulo, persona: this.persona, posts: this.posts.slice() };
    this.app.agendar(r, e, this.agenda); this.rAgendado = r.id;
    this.log('Agendou e encaminhou', `${fmtDia(data)} · ${resp} · ${met} ${alvo}`, 'Calendário');
    this.log('Missão concluída', `${Math.round((performance.now() - this.t0) / 1000)} s`);
    this.app.som?.('carimbo');
  }

  /* Toque no painel */
  clicar(alvo) {
    if (!alvo?.id) return;
    const [id, arg] = String(alvo.id).split(':');
    this.painel.piscar(alvo.id); this.app.clique?.();
    switch (id) {
      case 'regua': this.ver = NOMES[+arg] === this.auto ? null : NOMES[+arg]; this.aviso = ''; break;
      case 'persona': this.escolherPersona(arg); break;
      case 'post': this.alternarPost(arg); break;
      case 'pedido': this.pedido = +arg; break;
      case 'resp': this.resp = +arg; break;
      case 'data': this.data = +arg; break;
      case 'metrica': this.metrica = +arg; break;
      case 'ajuste': this.ajustar(+arg); break;
      case 'nav':
        if (arg === 'enviar') this.enviar();
        else if (arg === 'aprovar') this.aprovar();
        else if (arg === 'abrirAjuste') this.ajustando = true;
        else if (arg === 'fecharAjuste') this.ajustando = false;
        else if (arg === 'agendar') this.agendar();
        else if (arg === 'calendario') this.app.abrirCalendario?.();
        else if (arg === 'bau') this.app.abrirBau?.();
        else if (arg === 'fechar') this.app.fecharMissao?.();
        else if (arg === 'seguir') this.ver = null;
        else if (NOMES.includes(arg)) this.ver = arg === this.auto ? null : arg;
        break;
    }
    this.sincronizar(performance.now());
    this.painel.invalidar();
  }
  tick(now) {
    if (now - (this._sync || 0) > 150) { this._sync = now; this.sincronizar(now); }
    if (this.passo === 'trabalhando' && now - (this._anim || 0) > 120) { this._anim = now; this.painel.invalidar(); }
    if (this.t0 && !this.fim) { const s = Math.floor((now - this.t0) / 1000); if (s !== this.ultimoSeg) { this.ultimoSeg = s; this.painel.invalidar(); } }
  }

  /* ---------- desenho ---------- */
  // passos da régua que a pessoa pode rever tocando: os já feitos antes de enviar ao Baú
  revisavel(k) {
    const a = this.auto;
    if (a === 'fim') return k <= 1;
    if (['trabalhando', 'revisao', 'agenda'].includes(a)) return false;
    return k <= REGUA[a];
  }
  desenhar(ui) {
    const { W, H } = ui;
    this.cabecalho(ui);
    // rodapé: o que fazer agora, sempre no mesmo lugar
    ui.ctx.fillStyle = COR.linha; ui.ctx.fillRect(48, H - 118, W - 96, 2);
    this['tela_' + this.passo](ui);
    if (this.ver) ui.botao('nav:seguir', W - 476, H - 102, 420, 84, `Voltar a ${PASSOS[REGUA[this.auto]] || 'o fim'} →`, { tipo: 'primario', tam: 32 });
  }
  cabecalho(ui) {
    const { ctx: x, W } = ui, at = REGUA[this.passo];
    ui.texto('MISSÃO', 56, 38, { tam: 24, peso: 700, cor: COR.coralEsc });
    ui.texto('Pauta da semana', 56, 68, { tam: 34, peso: 700 });
    // régua de passos
    const x0 = 470, passo = 196;
    PASSOS.forEach((nome, k) => {
      const cx = x0 + k * passo, cy = 62, feito = k < at, atual = k === REGUA[this.passo];
      if (k) { x.fillStyle = k <= at ? COR.coral : 'rgba(27,32,38,.18)'; x.fillRect(cx - passo + 24, cy - 2, passo - 48, 4); }
      x.beginPath(); x.arc(cx, cy, 20, 0, Math.PI * 2);
      x.fillStyle = feito ? COR.coral : atual ? '#fff' : '#ece6da'; x.fill();
      if (atual) { x.strokeStyle = COR.coral; x.lineWidth = 6; x.stroke(); }
      x.font = ui.fonte(22, 800); x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillStyle = feito ? '#fff' : atual ? COR.coralEsc : '#9a938a'; x.fillText(feito ? '✓' : String(k + 1), cx, cy + 1);
      x.font = ui.fonte(22, atual ? 700 : 500); x.textBaseline = 'top'; x.fillStyle = atual ? COR.tinta : COR.suave; x.fillText(nome, cx, cy + 30);
      x.textAlign = 'left';
      if (this.revisavel(k) && !atual) {
        if (ui.hover('regua:' + k)) { x.beginPath(); x.arc(cx, cy, 27, 0, Math.PI * 2); x.strokeStyle = 'rgba(255,111,94,.5)'; x.lineWidth = 5; x.stroke(); }
        ui.regiao('regua:' + k, cx - 90, 20, 180, 100);
      }
    });
    if (this.t0) {
      const s = Math.floor(((this.fim || performance.now()) - this.t0) / 1000);
      ui.texto(mmss(s), W - 56, 48, { tam: 40, peso: 700, cor: this.fim ? COR.verde : COR.suave, alinhar: 'right' });
    }
    x.fillStyle = COR.linha; x.fillRect(48, 132, W - 96, 2);
  }
  titulo(ui, t, sub) {
    ui.texto(t, 56, 162, { tam: 50, peso: 700, larg: ui.W - 112, max: 1 });
    if (sub) ui.texto(sub, 56, 230, { tam: 30, cor: COR.suave, larg: ui.W - 112, max: 1 });
  }
  rodape(ui, dica, { aviso } = {}) {
    const y = ui.H - 92;
    if (aviso) ui.texto(aviso, 56, y + 6, { tam: 30, peso: 700, cor: COR.coralEsc, larg: 820, max: 2, entre: 1.15 });
    else ui.texto(dica, 56, y + 6, { tam: 28, cor: COR.suave, larg: 820, max: 2, entre: 1.2 });
  }
  miniatura(ui, p, X, Y, w, h) {
    const x = ui.ctx; x.save(); ui.rr(X, Y, w, h, 14); x.clip(); this.app.miniatura(x, p, X, Y, w, h); x.restore();
  }

  tela_persona(ui) {
    this.titulo(ui, 'Para quem é a pauta desta semana?', 'Toque num público aqui ou numa miniatura sobre a mesa: a ficha dela filtra a janela.');
    const { ctx: x } = ui;
    this.app.personas.forEach((p, k) => {
      const X = 56 + (k % 2) * 752, Y = 290 + Math.floor(k / 2) * 262, w = 732, h = 242, id = 'persona:' + p.id, on = this.persona === p.id, hv = ui.hover(id);
      ui.caixa(X, Y, w, h, { fundo: on ? COR.coralClaro : hv ? '#fff' : '#fffdf8', borda: on ? COR.coral : hv ? COR.tinta : COR.linha, esp: on ? 6 : 3 });
      // a cor da miniatura da mesa, para ligar o cartão ao objeto
      x.beginPath(); x.arc(X + 88, Y + 92, 46, 0, Math.PI * 2); x.fillStyle = p.cor; x.fill();
      x.beginPath(); x.arc(X + 88, Y + 74, 16, 0, Math.PI * 2); x.fillStyle = 'rgba(255,255,255,.85)'; x.fill();
      x.beginPath(); x.roundRect(X + 64, Y + 96, 48, 30, 14); x.fill();
      ui.texto(p.nome.replace(/^Estudantes do /, '').replace(/ do EM$/, ' do ensino médio'), X + 160, Y + 40, { tam: 36, peso: 700, larg: w - 230, max: 1 });
      ui.texto(p.descricao, X + 160, Y + 90, { tam: 28, cor: COR.suave, larg: w - 200, max: 2, entre: 1.2 });
      const n = this.app.postsDaPersona(p.id, 999).length;
      ui.texto(`${n} ${n === 1 ? 'post real' : 'posts reais'} com esse público`, X + 160, Y + 176, { tam: 26, peso: 600, cor: n >= 2 ? COR.verde : COR.ambar, larg: w - 200, max: 1 });
      if (on) { x.beginPath(); x.arc(X + w - 44, Y + 44, 24, 0, Math.PI * 2); x.fillStyle = COR.coral; x.fill(); ui.texto('✓', X + w - 44, Y + 27, { tam: 32, peso: 800, cor: '#fff', alinhar: 'center' }); }
      ui.regiao(id, X, Y, w, h, null, n < 2);
    });
    this.rodape(ui, 'A missão segue sozinha quando você escolhe. Feche esta janela no × para explorar a sala.', { aviso: this.aviso });
  }
  tela_evidencia(ui) {
    const p = this.app.personas.find(x => x.id === this.persona) || { curto: 'o público' };
    this.titulo(ui, `Escolha 2 posts que funcionaram com ${p.curto}`, 'Os mais curtidos do @inteli_edu com esse público. Também dá para escolher nos cartões das janelas.');
    const { ctx: x } = ui, lista = this.app.postsDaPersona(this.persona, 6);
    lista.forEach((post, k) => {
      const X = 56 + (k % 3) * 500, Y = 284 + Math.floor(k / 3) * 300, w = 480, h = 282, id = 'post:' + post.id;
      const ordem = this.posts.indexOf(post.id), on = ordem >= 0, hv = ui.hover(id);
      ui.caixa(X, Y, w, h, { fundo: on ? COR.coralClaro : '#fff', borda: on ? COR.coral : hv ? COR.tinta : COR.linha, esp: on ? 6 : 3 });
      this.miniatura(ui, post, X + 18, Y + 18, 170, 246);
      ui.texto(post.titulo, X + 206, Y + 24, { tam: 27, peso: 700, larg: w - 270, max: 4, entre: 1.18 });
      ui.texto(post.formato, X + 206, Y + 168, { tam: 24, cor: COR.suave, larg: w - 226, max: 1 });
      ui.texto(`♥ ${this.app.fmtNum(post.m.curtidas || 0)}`, X + 206, Y + 204, { tam: 28, peso: 700, larg: w - 226, max: 1 });
      if (post.real) { x.fillStyle = COR.verdeClaro; x.beginPath(); x.roundRect(X + 206, Y + 242, 78, 30, 8); x.fill(); ui.texto('REAL', X + 245, Y + 246, { tam: 20, peso: 800, cor: COR.verde, alinhar: 'center' }); }
      if (on) { x.beginPath(); x.arc(X + w - 36, Y + 36, 26, 0, Math.PI * 2); x.fillStyle = COR.coral; x.fill(); ui.texto(String(ordem + 1), X + w - 36, Y + 18, { tam: 32, peso: 800, cor: '#fff', alinhar: 'center' }); }
      ui.regiao(id, X, Y, w, h);
    });
    const n = this.posts.length;
    this.rodape(ui, `${n} de 2 escolhidos. ${n < 2 ? 'Toque nos cartões.' : 'Pronto para levar ao Baú.'}`, { aviso: this.aviso });
  }
  tela_pedido(ui) {
    this.titulo(ui, 'O que o Baú deve fazer com esses posts?', 'O Baú é a sua equipe de agentes: recebe o pedido, trabalha e devolve para você validar.');
    ui.texto('Insumos', 56, 290, { tam: 28, peso: 700, cor: COR.suave });
    this.posts.forEach((id, k) => {
      const post = this.app.post(id), Y = 334 + k * 250;
      ui.caixa(56, Y, 520, 230, { fundo: '#fff' });
      this.miniatura(ui, post, 74, Y + 18, 140, 194);
      ui.texto(post.titulo, 232, Y + 24, { tam: 27, peso: 700, larg: 326, max: 4, entre: 1.18 });
      ui.texto(`♥ ${this.app.fmtNum(post.m.curtidas || 0)}`, 232, Y + 176, { tam: 26, peso: 600, cor: COR.suave });
    });
    ui.texto('Pedido', 640, 290, { tam: 28, peso: 700, cor: COR.suave });
    PEDIDOS.forEach(([a, b], k) => ui.botao('pedido:' + k, 640, 334 + k * 160, 904, 136, a, { tipo: 'chip', marcado: this.pedido === k, sub: b, tam: 34 }));
    this.rodape(ui, 'Também dá para abrir o Baú, na mesa (seta coral), e enviar por lá.');
    if (!this.ver) ui.botao('nav:enviar', ui.W - 416, ui.H - 102, 360, 84, 'Enviar ao Baú', { tipo: 'primario', tam: 38 });
  }
  tela_trabalhando(ui) {
    const { ctx: x } = ui, t = (performance.now() - this.tEnvio) / 1000;
    const pc = this.app.personas.find(p => p.id === this.persona)?.curto || 'escolhido';
    this.titulo(ui, 'O Baú está montando a sugestão', `Agente de pauta trabalhando com os posts escolhidos e o público ${pc}. Dá para mexer na sala enquanto isso.`);
    const k = Math.min(.94, 1 - Math.exp(-t / 2.2));
    ui.caixa(56, 360, 1488, 40, { fundo: '#ece6da', borda: null, raio: 20 });
    x.fillStyle = COR.coral; x.beginPath(); x.roundRect(56, 360, Math.max(40, 1488 * k), 40, 20); x.fill();
    const etapas = ['Lendo os 2 posts e as métricas públicas', 'Comparando o gancho com a média do perfil', 'Escrevendo a ideia central e o objetivo'];
    etapas.forEach((s, j) => {
      const feito = t > 1.2 * (j + 1), atual = !feito && t > 1.2 * j;
      ui.texto(`${feito ? '✓' : atual ? '•' : '○'}  ${s}${atual ? '.'.repeat(1 + Math.floor(t * 3) % 3) : ''}`, 72, 450 + j * 64, { tam: 32, peso: atual ? 700 : 500, cor: feito ? COR.verde : atual ? COR.tinta : '#9a938a' });
    });
    this.rodape(ui, 'Leva alguns segundos. A tampa do Baú fica aberta enquanto ele trabalha.');
  }
  tela_revisao(ui) {
    const { ctx: x } = ui, e = this.e;
    ui.texto(`A VALIDAR · VERSÃO ${e.versao}`, 56, 160, { tam: 24, peso: 800, cor: COR.ambar });
    ui.texto(e.titulo, 56, 194, { tam: 44, peso: 700, larg: 1480, max: 1 });
    let y = 268;
    const tag = { 'Ideia central': ['Inferido', COR.ambarClaro, COR.ambar], 'Motivo para agir agora': ['Observado', COR.verdeClaro, COR.verde] };
    for (const [k, v] of e.linhas) {
      const hk = ui.texto(k, 56, y + 4, { tam: 26, peso: 700, cor: COR.suave, larg: 300, max: 2, entre: 1.15 });
      // a ideia cita o post inteiro; no painel basta o começo do título
      const txt = k === 'Ideia central' ? v.replace(/“([^”]{34})[^”]*”/, (m, a) => `“${a.trim()}…”`).replace(/…+/g, '…') : v;
      const h = Math.max(hk, ui.texto(txt, 380, y, { tam: 30, larg: tag[k] ? 960 : 1160, max: k === 'Ideia central' ? 3 : 2, entre: 1.22 }));
      if (tag[k]) { const [t, bg, fg] = tag[k]; x.fillStyle = bg; x.beginPath(); x.roundRect(1380, y, 160, 38, 10); x.fill(); ui.texto(t, 1460, y + 6, { tam: 22, peso: 800, cor: fg, alinhar: 'center' }); }
      y += Math.max(h, 40) + 22;
    }
    ui.texto('Evidência', 56, y + 4, { tam: 26, peso: 700, cor: COR.suave });
    this.app.postsDoPedido(this.r).slice(0, 2).forEach((post, k) => {
      const X = 380 + k * 580;
      this.miniatura(ui, post, X, y, 60, 82);
      ui.texto(post.titulo, X + 76, y + 4, { tam: 25, peso: 600, larg: 480, max: 2, entre: 1.2 });
      ui.texto(`♥ ${this.app.fmtNum(post.m.curtidas || 0)}`, X + 76, y + 58, { tam: 22, cor: COR.suave });
    });
    if (this.ajustando) {
      ui.caixa(40, ui.H - 226, ui.W - 80, 212, { fundo: '#fff', borda: COR.tinta, esp: 3 });
      ui.texto('O que mudar?', 72, ui.H - 206, { tam: 30, peso: 700 });
      AJUSTES.forEach((a, k) => ui.botao('ajuste:' + k, 72 + k * 412, ui.H - 150, 392, 96, a, { tipo: 'chip', tam: 30 }));
      ui.botao('nav:fecharAjuste', ui.W - 300, ui.H - 150, 220, 96, 'Cancelar', { tam: 30 });
      return;
    }
    this.rodape(ui, 'Aprovar carimba a pauta. Pedir ajuste manda o Baú refazer. O Baú, na mesa, mostra o mesmo pedido.');
    ui.botao('nav:abrirAjuste', ui.W - 720, ui.H - 102, 270, 84, 'Pedir ajuste', { tam: 34 });
    ui.botao('nav:aprovar', ui.W - 416, ui.H - 102, 360, 84, 'Aprovar ✓', { tipo: 'primario', tam: 40 });
  }
  tela_agenda(ui) {
    this.titulo(ui, 'Encaminhe a pauta aprovada', 'A sugestão já vem marcada. Troque o que quiser e toque em Agendar.');
    const grupos = [
      ['Quem produz', 'resp', this.app.responsaveis.map(r => [r, ''])],
      ['Publicar em', 'data', this.datas.map(d => [fmtDia(d), ''])],
      ['Teste com público real: métrica', 'metrica', METRICAS],
    ];
    grupos.forEach(([rot, chave, ops], g) => {
      const Y = 290 + g * 196;
      ui.texto(rot, 56, Y, { tam: 30, peso: 700 });
      ops.forEach(([a, b], k) => ui.botao(`${chave}:${k}`, 56 + k * 500, Y + 48, 480, 112, a, { tipo: 'chip', marcado: this[chave] === k, sub: b || (k === 0 ? 'sugerido' : ''), tam: 32 }));
    });
    this.rodape(ui, 'Agendar põe a pauta no Calendário, à esquerda na mesa.');
    ui.botao('nav:agendar', ui.W - 416, ui.H - 102, 360, 84, 'Agendar', { tipo: 'primario', tam: 40 });
  }
  tela_fim(ui) {
    const { ctx: x } = ui, A = this.agenda, p = this.app.personas.find(q => q.id === A.persona);
    x.beginPath(); x.arc(110, 222, 52, 0, Math.PI * 2); x.fillStyle = COR.verde; x.fill();
    ui.texto('✓', 110, 190, { tam: 60, peso: 800, cor: '#fff', alinhar: 'center' });
    ui.texto(`Pauta agendada para ${fmtDia(A.data)}`, 190, 168, { tam: 50, peso: 700, larg: 1350, max: 1 });
    ui.texto(`Decisão tomada em ${mmss(Math.round((this.fim - this.t0) / 1000))}. Ela já está no Calendário da mesa.`, 190, 236, { tam: 30, cor: COR.suave, larg: 1350, max: 1 });
    const linhas = [
      ['Pauta', A.titulo], ['Público', p?.nome || '—'],
      ['Evidência', A.posts.map(id => this.app.post(id).titulo).join(' · ')],
      ['Quem produz', A.resp], ['Teste real', `${A.metrica}; revisar em ${fmtDia(A.revisao)}`],
    ];
    let y = 330;
    for (const [k, v] of linhas) {
      ui.texto(k, 56, y + 4, { tam: 28, peso: 700, cor: COR.suave });
      const h = ui.texto(v, 340, y, { tam: 32, larg: 1200, max: 2, entre: 1.2 });
      y += Math.max(h, 40) + 26;
    }
    this.rodape(ui, 'A sala segue aberta. Para outra pauta, escolha outros posts e envie ao Baú.');
    ui.botao('nav:fechar', ui.W - 720, ui.H - 102, 270, 84, 'Fechar', { tam: 34 });
    ui.botao('nav:calendario', ui.W - 416, ui.H - 102, 360, 84, 'Ver no Calendário', { tipo: 'primario', tam: 34 });
  }
}
