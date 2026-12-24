import './styles/tokens.css';
import './styles/base.css';
import './styles/textures.css';
import './styles/components.css';
import './styles/auth.css';

import { env } from './config/env.ts';
import { setUnauthorizedHandler } from './api/client.ts';
import { applyPalette, getPalette, loadPalettes } from './core/palettes.ts';
import { store } from './state/store.ts';
import { createAvatarGlyph } from './components/AvatarGlyph.ts';
import { createBottomNav, type NavTabId } from './components/BottomNav.ts';
import { createHeaderQuota } from './components/HeaderQuota.ts';
import { createTrackCard } from './components/TrackCard.ts';
import { createLoginView } from './views/LoginView.ts';
import { createOnboardingView } from './views/OnboardingView.ts';

document.documentElement.classList.add('bsh-opaque-bg');
applyPalette(1); // Helio Neón default (Antonio mockup)

const texture = document.createElement('div');
texture.className = 'bsh-texture-layer bsh-texture-grid bsh-texture-grain';
texture.setAttribute('aria-hidden', 'true');
document.body.prepend(texture);

const app = document.getElementById('app');

let activeCleanup: (() => void) | null = null;
let renderedViewKey = '';

function cleanupActiveView(): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
}

function mountHomePreview(container: HTMLElement): void {
  const resetsAt = Date.now() + (8 * 3600 + 12 * 60 + 47) * 1000;
  const header = createHeaderQuota({ remainingChips: 2, maxChips: 3, resetsAt });

  const main = document.createElement('main');
  main.className = 'bsh-preview-shell';

  const hero = document.createElement('section');
  hero.className = 'bsh-preview-hero';
  hero.innerHTML = `
    <h1 class="text-display">Descubre tu <span class="bsh-preview-hero__accent">frecuencia.</span></h1>
    <p class="text-mono" style="color: var(--bsh-text-muted); letter-spacing: 0.14em; text-transform: uppercase;">
      Explora · Conecta · Descarga
    </p>
  `;
  main.appendChild(hero);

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

  container.replaceChildren(header.element, main, bottomNav.element);
  activeCleanup = () => header.destroy();
}

function renderApp(): void {
  if (!app) {
    return;
  }
  app.dataset.apiBase = env.apiBaseUrl;
  const state = store.getState();

  const viewKey = state.activeView;
  if (viewKey === renderedViewKey) {
    return;
  }
  renderedViewKey = viewKey;
  cleanupActiveView();

  if (state.activeView === 'login') {
    const loginView = createLoginView({
      onAuthenticated: () => {
        if (!store.getState().onboardingSeen) {
          store.setActiveView('onboarding');
        } else {
          store.setActiveView('home');
        }
      },
    });
    app.replaceChildren(loginView.element);
    activeCleanup = () => loginView.destroy();
    return;
  }

  if (state.activeView === 'onboarding') {
    const onboardingEl = createOnboardingView({
      onComplete: () => store.markOnboardingSeen(),
    });
    app.replaceChildren(onboardingEl);
    return;
  }

  mountHomePreview(app);
}

setUnauthorizedHandler(() => {
  store.clearSession();
});

store.subscribe(renderApp);
renderApp();

void loadPalettes(env.apiBaseUrl);
