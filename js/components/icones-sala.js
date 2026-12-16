/* Os desenhos seguem os objetos da mesa. O renderizador das janelas lê imagens,
   inclusive SVG em um img, mas ignora elementos svg dentro do painel. */
const formas = {
  radio: `<path d="M14 13V8h20v5"/><rect x="4" y="13" width="40" height="27" rx="5" fill="#ffe7e1"/>
    <path d="M11 21h11m-11 5h11m-11 5h11m7-10h9"/><circle cx="33" cy="31" r="4" fill="#ff8872"/>`,
  escuta: `<path fill="#ff8872" d="M4 18v-4C4 4 44 4 44 14v4l-11 1-2-6H17l-2 6Z"/>
    <path d="M16 23h16l8 11v6H8v-6Z M18 19v4m12-4v4"/><circle cx="24" cy="31" r="4.5"/>`,
  persona: `<circle cx="24" cy="13" r="8" fill="currentColor"/>
    <path fill="currentColor" d="M10 40v-6a14 11 0 0 1 28 0v6Z"/>`,
  bau: `<path fill="#fff" d="M6 19h36l-2 21H8Z"/><path fill="#ffe7e1" d="M5 19v-4a7 7 0 0 1 7-7h24a7 7 0 0 1 7 7v4Z"/>
    <path fill="#ff806e" d="M19 16h10v10H19Z"/><path d="M18 33h12"/>`,
  calendar: `<rect x="6" y="9" width="36" height="32" rx="6"/><path d="M6 19h36M15 6v7M33 6v7"/>
    <path stroke="#de5340" stroke-width="3.8" d="M17 29l5 5 9-10"/>`,
  window: `<rect x="5" y="7" width="38" height="34" rx="5"/><path d="M5 17h38M19 17v24"/>
    <path stroke="#de5340" stroke-width="3" d="M11 12h4m10 12h12m-12 7h7"/>`,
  dna: `<circle cx="24" cy="21" r="17"/><path d="M13 34l-3 8h28l-3-8M14 30V20h6v10m8 0V18h6v12"/>
    <path fill="#ff806e" d="M20 30V13h8v17Z"/>`,
  arena: `<ellipse cx="24" cy="16" rx="19" ry="9" fill="#ffe7e1"/><ellipse cx="24" cy="17" rx="11" ry="4" fill="#ff8872"/>
    <path d="M5 16v14a19 9 0 0 0 38 0V16M12 24v12m8-11v13m8-13v13m8-14v12"/>`,
  mural: `<rect x="4" y="7" width="40" height="33" rx="4"/><path fill="#ff8872" d="M10 15l12-2 2 14-12 2Z"/><path d="M29 16h8m-8 7h6m-10 9h12"/>`,
  projection: `<rect x="4" y="11" width="40" height="25" rx="6"/><circle cx="31" cy="23.5" r="7" fill="#ff8872"/>
    <path d="M11 20h6m-6 7h6m-6 10v3m26-3v3"/>`,
  chart: `<path d="M5 41h38M9 35V23h6v12m18 0V15h6v20"/><path fill="#ff8872" d="M21 35V7h6v28Z"/>`,
  building: `<path d="M4 41h40M8 40V7h20v33m0-22h12v22M15 15h5m-5 7h5m-5 7h5"/><path stroke="#de5340" d="M34 25v7"/>`,
};

export function iconeSala(chave, cor = '#ff8872') {
  const forma = formas[chave === 'buildings' ? 'building' : chave];
  if (!forma) return '';
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120" viewBox="0 0 48 48" color="${cor}" fill="none" stroke="#273138" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${forma}</svg>`;
  return `<img class="icone-sala" alt="" src="data:image/svg+xml,${encodeURIComponent(svg)}">`;
}
