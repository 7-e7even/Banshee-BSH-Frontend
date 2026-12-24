import './styles/tokens.css';
import './styles/base.css';
import './styles/textures.css';
import './styles/components.css';
import './styles/auth.css';
import './styles/views.css';
import './styles/player.css';

import { env } from './config/env.ts';
import { setUnauthorizedHandler } from './api/client.ts';
import { ingestFromDeezer, type IngestJob } from './api/ingest.ts';
import { recordPlayTick } from './api/playback.ts';
import { createBottomNav, type NavTabId } from './components/BottomNav.ts';
import { triggerHaptic } from './core/haptics.ts';
import { applyPalette, loadPalettes } from './core/palettes.ts';
import { playUiSfx } from './core/ui_sfx.ts';
import { store, type AppViewId, type TrackSummary } from './state/store.ts';
import { createHomeView } from './views/HomeView.ts';
import { createIndiePortalView } from './views/IndiePortalView.ts';
import { createLoginView } from './views/LoginView.ts';
import { createOnboardingView } from './views/OnboardingView.ts';
import { createPlayerView } from './views/PlayerView.ts';
import { createProfileView } from './views/ProfileView.ts';
import { createQueueView } from './views/QueueView.ts';
import { createSearchView } from './views/SearchView.ts';
import { createTrackDetailView } from './views/TrackDetailView.ts';

document.documentElement.classList.add('bsh-opaque-bg');
applyPalette(4); // Obsidiana Coral default (variante principal de Antonio)

const texture = document.createElement('div');
texture.className = 'bsh-texture-layer bsh-texture-grid bsh-texture-grain';
texture.setAttribute('aria-hidden', 'true');
document.body.prepend(texture);

const app = document.getElementById('app');

let activeCleanup: (() => void) | null = null;
let renderedViewKey = '';
let selectedTrack: TrackSummary | null = null;
let ingestJobs: IngestJob[] = [];

function cleanupActiveView(): void {
  if (activeCleanup) {
    activeCleanup();
    activeCleanup = null;
  }
}

function setTextureMode(mode: 'grid' | 'brutal' | 'animal'): void {
  texture.className = `bsh-texture-layer bsh-texture-${mode} bsh-texture-grain`;
}

function getFallbackTrack(): TrackSummary | null {
  return (
    selectedTrack ??
    store.getState().currentTrack ??
    store.getState().homeSnapshot?.exclusives[0] ??
    store.getState().homeSnapshot?.trending[0] ??
    null
  );
}

function mountWithBottomNav(
  container: HTMLElement,
  content: HTMLElement,
  activeTab: NavTabId,
  innerCleanup?: () => void,
): void {
  const nav = createBottomNav({
    active: activeTab,
    onSelect: (tab) => {
      triggerHaptic('tap');
      playUiSfx('navigate');
      const map: Record<NavTabId, AppViewId> = {
        home: 'home',
        search: 'search',
        player: 'player',
        profile: 'profile',
      };
      if (tab === 'player') {
        selectedTrack = getFallbackTrack();
      }
      store.setActiveView(map[tab]);
    },
  });
  container.replaceChildren(content, nav.element);
  activeCleanup = () => {
    innerCleanup?.();
  };
}

function openTrackDetail(track: TrackSummary): void {
  selectedTrack = track;
  store.setActiveView('detail');
}

function playTrack(track: TrackSummary): void {
  selectedTrack = track;
  store.setCurrentTrack(track, 'playing');
  store.setActiveView('player');
}

function renderApp(): void {
  if (!app) {
    return;
  }
  app.dataset.apiBase = env.apiBaseUrl;
  const state = store.getState();

  const viewKey = `${state.activeView}:${selectedTrack?.id ?? ''}`;
  if (viewKey === renderedViewKey) {
    return;
  }
  renderedViewKey = viewKey;
  cleanupActiveView();

  if (state.activeView === 'login') {
    const loginView = createLoginView({
      onAuthenticated: () => {
        triggerHaptic('confirm');
        playUiSfx('confirm');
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
      onComplete: () => {
        triggerHaptic('confirm');
        playUiSfx('navigate');
        store.markOnboardingSeen();
      },
    });
    app.replaceChildren(onboardingEl);
    return;
  }

  if (state.activeView === 'search') {
    const searchView = createSearchView({
      onBack: () => store.setActiveView('home'),
      onPlayTrack: playTrack,
      onSelectTrack: openTrackDetail,
      onIngestDeezer: async (item) => {
        const job = await ingestFromDeezer(item.deezer_id, item.title, item.artist);
        ingestJobs = [job, ...ingestJobs];
        store.setActiveView('queue');
      },
    });
    mountWithBottomNav(app, searchView.element, 'search', () => searchView.destroy());
    return;
  }

  if (state.activeView === 'queue') {
    const queueView = createQueueView({
      jobs: ingestJobs,
      onBack: () => store.setActiveView('home'),
      onJobsUpdated: (next) => {
        ingestJobs = next;
      },
    });
    mountWithBottomNav(app, queueView.element, 'home', () => queueView.destroy());
    return;
  }

  if (state.activeView === 'player') {
    const activeTrack = getFallbackTrack();
    if (activeTrack) {
      const playerView = createPlayerView({
        track: activeTrack,
        onBack: () => store.setActiveView('home'),
        onOpenDetail: openTrackDetail,
        onPlayTick: (track, deltaMs) => recordPlayTick(track, deltaMs),
      });
      mountWithBottomNav(app, playerView.element, 'player', () => playerView.destroy());
      return;
    }
  }

  if (state.activeView === 'detail' && selectedTrack) {
    const detailEl = createTrackDetailView({
      track: selectedTrack,
      onBack: () => store.setActiveView('home'),
      onPlayTrack: playTrack,
    });
    mountWithBottomNav(app, detailEl, 'player');
    return;
  }

  if (state.activeView === 'profile') {
    const profileEl = createProfileView({
      onOpenIndiePortal: () => store.setActiveView('indie'),
      onTextureToggle: setTextureMode,
    });
    mountWithBottomNav(app, profileEl, 'profile');
    return;
  }

  if (state.activeView === 'indie') {
    const indieEl = createIndiePortalView({
      onBack: () => store.setActiveView('profile'),
      onJobCreated: (job) => {
        ingestJobs = [job, ...ingestJobs];
        store.setActiveView('queue');
      },
    });
    mountWithBottomNav(app, indieEl, 'profile');
    return;
  }

  // Default: HomeView
  const homeView = createHomeView({
    onOpenSearch: () => store.setActiveView('search'),
    onOpenQueue: () => store.setActiveView('queue'),
    onPlayTrack: playTrack,
    onSelectTrack: openTrackDetail,
    onOpenCluster: () => store.setActiveView('profile'),
  });
  mountWithBottomNav(app, homeView.element, 'home', () => homeView.destroy());
}

setUnauthorizedHandler(() => {
  store.clearSession();
});

store.subscribe(renderApp);
renderApp();

void loadPalettes(env.apiBaseUrl);
