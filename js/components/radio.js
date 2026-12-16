export const faixas = [
  { id: 'jazz', nome: 'Depois das seis', estilo: 'Jazz', detalhe: 'Vibrafone e contrabaixo' },
  { id: 'bossa', nome: 'Varanda', estilo: 'Bossa nova', detalhe: 'Violão e teclas' },
  { id: 'piano', nome: 'Janela azul', estilo: 'Piano', detalhe: 'Piano solo' },
];

export function painelRadio({ faixa, tocando, carregando, volume, mudo, efeitos, ambiente, erro }) {
  const atual = faixas[faixa];
  const estado = erro || (carregando ? 'Sintonizando…' : tocando ? 'Tocando' : 'Pausado');
  const acao = carregando ? 'Cancelar' : tocando ? 'Pausar' : 'Tocar';
  const alternar = (k, nome, ativo) => `<button data-act="radio" data-som="${k}" aria-pressed="${ativo}">${nome}<b>${ativo ? 'Sim' : 'Não'}</b></button>`;
  return { title: 'Rádio da sala', html: `<div class="radio">
    <div class="sintonia">
      <div class="radio-linha">
        <div aria-live="polite"><small>${estado}${mudo || !volume ? ' · Sem som' : ''}</small><strong>${atual.nome}</strong></div>
        <button data-act="radio" data-som="tocar">${acao}</button>
      </div>
      <div class="escala" aria-hidden="true">${Array.from({length: 41}, (_, i) => `<i class="${i === 4 + 16 * faixa ? 'agulha' : ''}"></i>`).join('')}</div>
    </div>
    <div class="estacoes">${faixas.map((f, i) => `
      <button data-act="radio" data-som="faixa" data-i="${i}" aria-pressed="${faixa === i}" aria-label="Tocar ${f.nome}, ${f.estilo}">
        <small>0${i+1}</small><span>${f.estilo}</span><small>${f.detalhe}</small>
      </button>`).join('')}
    </div>
    <div class="radio-linha volume"><span>Volume da música</span>
      <button data-act="radio" data-som="menos" aria-label="Diminuir volume" ${volume ? '' : 'disabled'}>−</button>
      <b>${volume}%</b>
      <button data-act="radio" data-som="mais" aria-label="Aumentar volume" ${volume === 100 ? 'disabled' : ''}>+</button>
    </div>
    <div class="radio-linha opcoes-som">${alternar('efeitos', 'Efeitos', efeitos)}${alternar('ambiente', 'Ambiente', ambiente)}</div>
    <button class="mudo" data-act="radio" data-som="mudo" aria-pressed="${mudo}">${mudo ? 'Restaurar som' : 'Silenciar tudo'}</button>
  </div>` };
}
