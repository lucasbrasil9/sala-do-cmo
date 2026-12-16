import * as THREE from 'three';
import { faixas } from './radio.js';

const volumes = { confirmar: .16, abrir: .24, fechar: .22, pousar: .25, 'cair-bau': .85, errar: .45, carimbo: .5 };
const chave = 'sala-cmo.audio.v1';

export function criarSom(camera, xr, bau, atualizar) {
  const ouvinte = new THREE.AudioListener();
  camera.add(ouvinte);
  const ctx = ouvinte.context, loader = new THREE.AudioLoader();
  const sala = new THREE.Audio(ouvinte), sons = {};
  const estado = { faixa: 0, volume: 30, mudo: false, efeitos: true, ambiente: true, tocando: false, carregando: false, erro: '' };
  try {
    const salvo = JSON.parse(localStorage.getItem(chave));
    if (salvo) {
      for (const k of ['mudo', 'efeitos', 'ambiente']) if (typeof salvo[k] === 'boolean') estado[k] = salvo[k];
      if (Number.isInteger(salvo.volume) && salvo.volume >= 0 && salvo.volume <= 100) estado.volume = salvo.volume;
      if (Number.isInteger(salvo.faixa) && faixas[salvo.faixa]) estado.faixa = salvo.faixa;
    }
  } catch { /* As preferências continuam funcionando sem armazenamento. */ }

  let liberado = false, musica, pedido, cliquePendente;
  // Começar em silêncio impede que um áudio carregado antes do primeiro gesto
  // escape no volume padrão do Three.js enquanto o contexto ainda está suspenso.
  sala.gain.gain.value = 0;
  ouvinte.getInput().gain.value = estado.mudo ? 0 : 1;
  function mixar() {
    ouvinte.setMasterVolume(estado.mudo ? 0 : 1);
    sala.setVolume(!estado.ambiente ? 0 : estado.tocando && estado.volume ? .025 : .09);
    if (liberado && sala.buffer && !sala.isPlaying) sala.play();
    musica?.setVolume(estado.volume / 100 * .65);
    for (const [k, som] of Object.entries(sons)) som.setVolume(estado.efeitos ? volumes[k] : 0);
  }
  function liberar() {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    if (!liberado) { liberado = true; mixar(); }
  }
  addEventListener('pointerdown', liberar);
  addEventListener('keydown', liberar);
  xr.addEventListener('sessionstart', liberar);
  loader.load('assets/audio/ambiente.wav', b => { sala.setBuffer(b).setLoop(true); mixar(); });
  for (const k of Object.keys(volumes)) {
    const som = k === 'cair-bau' ? new THREE.PositionalAudio(ouvinte) : new THREE.Audio(ouvinte);
    if (k === 'cair-bau') bau.add(som.setRefDistance(.6));
    sons[k] = som;
    loader.load('assets/audio/' + k + '.wav', b => som.setBuffer(b));
  }
  mixar();

  // Uma ação pode fechar outra janela, abrir a próxima e gerar um clique no mesmo quadro.
  // O som específico do gesto tem precedência e a troca de janela usa só a abertura.
  let sinal, timer;
  function tocar(k) {
    clearTimeout(cliquePendente);
    if (estado.mudo || !estado.efeitos || !sons[k]?.buffer) return;
    const som = sons[k];
    if (som.isPlaying) som.stop();
    som.play();
  }
  function janela(k) {
    clearTimeout(cliquePendente);
    if (sinal !== 'abrir') sinal = k;
    clearTimeout(timer);
    timer = setTimeout(() => { tocar(sinal); sinal = null; }, 18);
  }
  function clique() {
    if (sinal) return;
    clearTimeout(cliquePendente);
    cliquePendente = setTimeout(() => tocar('confirmar'), 55);
  }

  function mudar() {
    mixar();
    atualizar(estado);
  }
  // Apenas a estação escolhida é carregada. Um pedido antigo nunca religa a música.
  async function sintonizar(i) {
    pedido?.abort();
    const atual = new AbortController();
    pedido = atual;
    if (musica) { musica.stop(); musica.gain.disconnect(); }
    musica = null;
    Object.assign(estado, { faixa: i, tocando: false, carregando: true, erro: '' });
    try {
      const res = await fetch('assets/audio/' + faixas[i].id + '.mp3', { signal: atual.signal });
      if (!res.ok) throw new Error('Faixa indisponível');
      const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
      if (atual.signal.aborted) return;
      musica = new THREE.Audio(ouvinte);
      musica.gain.gain.value = 0;
      musica.setBuffer(buffer).setLoop(true);
      musica.play();
      estado.tocando = true;
    } catch {
      if (atual.signal.aborted) return;
      estado.erro = 'Falha ao carregar. Tente de novo.';
    }
    estado.carregando = false;
    mudar();
  }
  function controlar(acao, indice) {
    liberar();
    if (acao === 'faixa') {
      if (!Number.isInteger(indice) || !faixas[indice]) return;
      if (indice === estado.faixa) {
        if (estado.tocando || estado.carregando) return;
        acao = 'tocar';
      }
    }
    switch (acao) {
      case 'mudo': estado.mudo = !estado.mudo; break;
      case 'ambiente': estado.ambiente = !estado.ambiente; break;
      case 'efeitos': estado.efeitos = !estado.efeitos; break;
      case 'mais': estado.volume = Math.min(100, estado.volume + 10); break;
      case 'menos': estado.volume = Math.max(0, estado.volume - 10); break;
      case 'faixa': sintonizar(indice); break;
      case 'tocar':
        if (estado.carregando) { pedido.abort(); estado.carregando = false; }
        else if (!musica) sintonizar(estado.faixa);
        else {
          if (musica.isPlaying) musica.pause(); else musica.play();
          estado.tocando = musica.isPlaying;
        }
        break;
    }
    mudar();
    const { faixa, volume, ambiente, efeitos, mudo } = estado;
    try { localStorage.setItem(chave, JSON.stringify({ faixa, volume, ambiente, efeitos, mudo })); } catch { /* Modo privado */ }
  }
  return { estado, controlar, tocar, clique, janela };
}
