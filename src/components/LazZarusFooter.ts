/* ==========================================================================
   BSH (Banshee) — LazZarus Hexagon Brand Footer
   Renders the LazZarus geometric hexagon emblem + "BY LAZZARUS" mono mark.
   ========================================================================== */

const HEX_LOGO_SVG = `
<svg class="bsh-lazzarus-hex" width="24" height="24" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <polygon points="50,4 92,27 92,73 50,96 8,73 8,27" fill="currentColor"/>
  <path d="M27 36 L50 22 L63 30 L56 36 L50 32 L34 42 L34 50 L27 46 Z" fill="#07080A"/>
  <path d="M73 36 L73 64 L62 70 L62 56 L50 48 L56 42 L66 49 L66 32 Z" fill="#07080A"/>
  <path d="M50 78 L27 64 L27 52 L38 58 L38 62 L50 69 L60 63 L64 69 Z" fill="#07080A"/>
</svg>
`;

export function createLazZarusFooter(tagline = 'BY LAZZARUS'): HTMLElement {
  const footer = document.createElement('footer');
  footer.className = 'bsh-lazzarus-footer';
  footer.innerHTML = `
    <span class="bsh-lazzarus-footer__line" aria-hidden="true"></span>
    <span class="bsh-lazzarus-footer__badge">
      ${HEX_LOGO_SVG}
      <span class="text-mono">${tagline}</span>
    </span>
    <span class="bsh-lazzarus-footer__line" aria-hidden="true"></span>
  `;
  return footer;
}
