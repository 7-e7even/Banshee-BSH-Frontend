import './styles/tokens.css';
import './styles/base.css';
import './styles/textures.css';
import './styles/components.css';

import { env } from './config/env.ts';
import { applyPalette, getPalette, loadPalettes } from './core/palettes.ts';
import { createAvatarGlyph } from './components/AvatarGlyph.ts';
import { createBottomNav, type NavTabId } from './components/BottomNav.ts';
import { createHeaderQuota } from './components/HeaderQuota.ts';
import { createTrackCard } from './components/TrackCard.ts';

// Standalone web mode uses obsidian background; native Android shell removes this class
document.documentElement.classList.add('bsh-opaque-bg');
applyPalette(1); // Helio Neón (Antonio mockup default)

const app = document.getElementById('app');

if (app) {
  app.dataset.apiBase = env.apiBaseUrl;

  // Subtle background texture layer (3%–5% opacity)
  const texture = document.createElement('div');
  texture.className = 'bsh-texture-layer bsh-texture-grid bsh-texture-grain';
  texture.setAttribute('aria-hidden', 'true');
  document.body.prepend(texture);

  const resetsAt = Date.now() + (8 * 3600 + 12 * 60 + 47) * 1000;
  const header = createHeaderQuota({ remainingChips: 2, maxChips: 3, resetsAt });

  const main = document.createElement('main');
  main.className = 'bsh-preview-shell';

  // Hero heading matching Antonio's mockup
  const hero = document.createElement('section');
  hero.className = 'bsh-preview-hero';
  hero.innerHTML = `
    <h1 class="text-display">Descubre tu <span class="bsh-preview-hero__accent">frecuencia.</span></h1>
    <p class="text-mono" style="color: var(--bsh-text-muted); letter-spacing: 0.14em; text-transform: uppercase;">
      Explora · Conecta · Descarga
    </p>
  `;
  main.appendChild(hero);

  // Reference palette switcher (Antonio's 5 base themes)
  const paletteLabel = document.createElement('div');
  paletteLabel.className = 'bsh-section-label text-mono';
  paletteLabel.textContent = 'Paletas Base';
  main.appendChild(paletteLabel);

  const paletteStrip = document.createElement('div');
  paletteStrip.className = 'bsh-palette-strip';
  const refIds = [0, 1, 2, 3, 4];
  const chipButtons: HTMLButtonElement[] = [];

  for (const id of refIds) {
    const p = getPalette(id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = id === 1 ? 'bsh-palette-chip bsh-palette-chip--active' : 'bsh-palette-chip';
    btn.innerHTML = `<span class="bsh-palette-chip__swatch" style="background:${p.primary}"></span>${p.name}`;
    btn.addEventListener('click', () => {
      applyPalette(id);
      for (const b of chipButtons) {
        b.classList.remove('bsh-palette-chip--active');
      }
      btn.classList.add('bsh-palette-chip--active');
    });
    chipButtons.push(btn);
    paletteStrip.appendChild(btn);
  }
  main.appendChild(paletteStrip);

  // TrackCard showcase
  const indieLabel = document.createElement('div');
  indieLabel.className = 'bsh-section-label text-mono';
  indieLabel.textContent = 'Exclusivos BSH / Bandas Locales';
  main.appendChild(indieLabel);

  const cards = document.createElement('div');
  cards.className = 'bsh-preview-stack';
  cards.append(
    createTrackCard({
      id: 'bsh-indie-01',
      title: 'Ritual Nocturno',
      artist: 'Los Fragmentos',
      status: 'ready',
      isIndie: true,
      featured: true,
      paletteId: 1,
      playCountDisplay: '12.4k escuchas',
    }),
    createTrackCard({
      id: 'bsh-proc-02',
      title: 'Nebula Drive',
      artist: 'The Voiders',
      status: 'processing',
      progress: 64,
      stage: 'extrayendo envolvente .bshm',
      paletteId: 2,
    }),
    createTrackCard(
      {
        id: 'bsh-fail-03',
        title: 'Códigos de Luz',
        artist: 'Resonancia 8',
        status: 'failed',
        errorMessage: 'Duración fuera de rango (60–600 s)',
        chipRefunded: true,
        paletteId: 4,
      },
      {
        onRetry: () => {
          /* wired in Layer 3 QueueView */
        },
      },
    ),
  );
  main.appendChild(cards);

  // Zero-bitmap AvatarGlyph showcase
  const avatarLabel = document.createElement('div');
  avatarLabel.className = 'bsh-section-label text-mono';
  avatarLabel.textContent = 'Identidades Sin Fotos';
  main.appendChild(avatarLabel);

  const avatarRow = document.createElement('div');
  avatarRow.className = 'bsh-avatar-row';
  const sampleUsers: ReadonlyArray<{ readonly id: string; readonly paletteId: number }> = [
    { id: 'lazZarus-01', paletteId: 0 },
    { id: 'helio-nodo-12', paletteId: 1 },
    { id: 'cobalto-fx', paletteId: 2 },
    { id: 'sepia-tape', paletteId: 3 },
    { id: 'coral-pulse', paletteId: 4 },
  ];
  for (const user of sampleUsers) {
    avatarRow.appendChild(
      createAvatarGlyph({ identity: user.id, paletteId: user.paletteId, size: 46 }),
    );
  }
  main.appendChild(avatarRow);

  const bottomNav = createBottomNav({
    active: 'home',
    onSelect: (tab: NavTabId) => {
      main.dataset.activeTab = tab;
    },
  });

  app.replaceChildren(header.element, main, bottomNav.element);
}

void loadPalettes(env.apiBaseUrl);
