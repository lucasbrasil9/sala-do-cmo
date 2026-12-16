/* A escolha acontece na página. Cada entrada pede uma sessão nova pelo toque
   do usuário, inclusive quando ele acabou de sair do outro modo. */
export async function iniciarSeletorXR(renderer, seletor, aoEscolher) {
  const xr = navigator.xr;
  if (!xr?.isSessionSupported) return;
  const botoes = [...seletor.querySelectorAll('button[data-modo]')];
  const aviso = seletor.querySelector('output');
  let ocupado = false;

  const verificar = async () => {
    await Promise.all(botoes.map(async botao => {
      try { botao.disabled = !await xr.isSessionSupported(botao.dataset.modo); }
      catch { botao.disabled = true; }
      botao.querySelector('small').textContent = botao.disabled ? 'Indisponível aqui' : botao.dataset.dica;
    }));
    seletor.hidden = botoes.every(b => b.disabled);
  };

  async function entrar(modo) {
    if (ocupado || renderer.xr.isPresenting) return;
    ocupado = true;
    seletor.setAttribute('aria-busy', 'true');
    aviso.textContent = 'Abrindo no visor…';
    let sessao;
    try {
      sessao = await xr.requestSession(modo, {
        optionalFeatures: ['hand-tracking', 'local-floor', 'bounded-floor', 'layers']
      });
      if (modo === 'immersive-ar' && sessao.environmentBlendMode === 'opaque') {
        await sessao.end();
        aviso.textContent = 'O visor não liberou a visão do ambiente. Tente a sala virtual.';
        return;
      }
      aoEscolher(modo);
      await renderer.xr.setSession(sessao);
      aviso.textContent = '';
    } catch (erro) {
      if (sessao) await sessao.end().catch(() => {});
      aviso.textContent = erro.name === 'NotAllowedError' || erro.name === 'SecurityError'
        ? 'A entrada foi cancelada ou está sem permissão. Escolha um modo para tentar de novo.'
        : 'Não foi possível abrir este modo. Tente de novo ou escolha outro.';
    } finally {
      ocupado = false;
      seletor.removeAttribute('aria-busy');
    }
  }

  for (const botao of botoes) {
    botao.dataset.dica = botao.querySelector('small').textContent;
    botao.addEventListener('click', () => entrar(botao.dataset.modo));
  }
  xr.addEventListener('devicechange', verificar);
  await verificar();
}
