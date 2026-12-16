/* Registro do teste com usuários (aula de 24/11, Murilo: logs de experiências em VR e
   mineração de processos). Cada linha é um evento no formato de log de eventos:
   caso (participante), atividade, momento, modalidade (mouse, raio, pinça, olhar, voz...),
   objeto e detalhe. Fica no navegador (localStorage) até alguém baixar o CSV, para juntar
   vários participantes no mesmo aparelho. Nada sai do aparelho sozinho. */
const CHAVE = 'sala-registro-v1';

export class Registro {
  constructor(caso) {
    this.caso = caso == null ? null : (String(caso).replace(/[^A-Za-z0-9_-]/g, '').slice(0, 16) || 'P'); this.linhas = [];
    try { this.linhas = JSON.parse(localStorage.getItem(CHAVE) || '[]'); } catch { this.linhas = []; }
    this.ouvintes = [];
  }
  add(atividade, { modalidade = '', objeto = '', detalhe = '' } = {}) {
    if (!this.caso) return;
    const l = { caso: this.caso, atividade, momento: new Date().toISOString(), modalidade, objeto, detalhe: String(detalhe ?? '') };
    this.linhas.push(l);
    try { localStorage.setItem(CHAVE, JSON.stringify(this.linhas)); } catch { /* sem armazenamento: segue só na memória */ }
    this.ouvintes.forEach(f => f(l));
  }
  doCaso() { return this.linhas.filter(l => l.caso === this.caso); }
  csv() {
    const cols = ['caso', 'atividade', 'momento', 'modalidade', 'objeto', 'detalhe'];
    // títulos de post vêm do Instagram: um valor que começa com = + - @ viraria fórmula na planilha
    const q = v => { let t = String(v ?? ''); if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
    return [cols.join(','), ...this.linhas.map(l => cols.map(c => q(l[c])).join(','))].join('\n');
  }
  baixar() {
    const blob = new Blob(['﻿' + this.csv()], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
    a.download = `registro-sala-cmo-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.csv`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  limpar() { this.linhas = []; try { localStorage.removeItem(CHAVE); } catch { /* nada a limpar */ } }
}
