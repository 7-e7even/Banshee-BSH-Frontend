/* ==========================================================================
   BSH (Banshee) — Minimal Reactive Store (No Redux)
   ========================================================================== */

import { storage } from '../core/storage.ts';

export type UiMode = 'fixed' | 'play';
export type PlaybackStatus = 'idle' | 'buffering' | 'playing' | 'paused';
export type AppViewId =
  | 'login'
  | 'onboarding'
  | 'home'
  | 'search'
  | 'queue'
  | 'player'
  | 'detail'
  | 'profile'
  | 'indie';

export interface BshUser {
  readonly id: string;
  readonly username: string;
  readonly email?: string;
  readonly phone_e164?: string;
  readonly palette_id: number;
  readonly is_artist?: boolean;
}

export interface TrackSummary {
  readonly id: string;
  readonly title: string;
  readonly artist: string;
  readonly album?: string | null;
  readonly duration_s?: number;
  readonly bpm?: number | null;
  readonly palette_id?: number;
  readonly visual_genome?: number;
  readonly cover_96_url?: string | null;
  readonly cover_url?: string | null;
  readonly is_indie?: boolean;
  readonly play_count_display?: string;
}

export interface ClusterSnapshot {
  readonly node_label: string;
  readonly archetype: string;
  readonly description?: string;
  readonly accent_palette_ids: readonly number[];
  readonly cluster_genome: number;
}

export interface QuotaSnapshot {
  readonly remaining_chips: number;
  readonly max_chips: number;
  readonly resets_at: string;
}

export interface HomeSnapshot {
  readonly quota: QuotaSnapshot;
  readonly exclusives: readonly TrackSummary[];
  readonly cluster: ClusterSnapshot;
  readonly trending: readonly TrackSummary[];
}

export interface PendingPlayEvent {
  readonly event_id: string;
  readonly track_id: string;
  readonly listened_ms: number;
  readonly completed_at: string;
}

export interface AppState {
  readonly token: string | null;
  readonly user: BshUser | null;
  readonly homeSnapshot: HomeSnapshot | null;
  readonly currentTrack: TrackSummary | null;
  readonly playbackState: PlaybackStatus;
  readonly queue: readonly TrackSummary[];
  readonly pendingPlays: readonly PendingPlayEvent[];
  readonly uiMode: UiMode;
  readonly activeView: AppViewId;
  readonly onboardingSeen: boolean;
}

type Listener = (state: AppState) => void;

const initialToken = storage.getToken();
const initialUser = storage.getUser<BshUser>();
const initialOnboardingSeen = storage.getOnboardingSeen();

let state: AppState = {
  token: initialToken,
  user: initialUser,
  homeSnapshot: null,
  currentTrack: null,
  playbackState: 'idle',
  queue: [],
  pendingPlays: storage.getPendingPlays<PendingPlayEvent>(),
  uiMode: storage.getUiMode(),
  activeView: initialToken ? (initialOnboardingSeen ? 'home' : 'onboarding') : 'login',
  onboardingSeen: initialOnboardingSeen,
};

const listeners = new Set<Listener>();

function emit(): void {
  for (const listener of listeners) {
    listener(state);
  }
}

export const store = {
  getState(): AppState {
    return state;
  },

  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  setState(patch: Partial<AppState>): void {
    state = { ...state, ...patch };
    emit();
  },

  setSession(token: string, user: BshUser): void {
    storage.setToken(token);
    storage.setUser(user);
    state = {
      ...state,
      token,
      user,
      activeView: state.onboardingSeen ? 'home' : 'onboarding',
    };
    emit();
  },

  clearSession(): void {
    storage.clearSession();
    state = {
      ...state,
      token: null,
      user: null,
      homeSnapshot: null,
      activeView: 'login',
    };
    emit();
  },

  setHomeSnapshot(homeSnapshot: HomeSnapshot): void {
    state = { ...state, homeSnapshot };
    emit();
  },

  setCurrentTrack(currentTrack: TrackSummary | null, playbackState?: PlaybackStatus): void {
    state = {
      ...state,
      currentTrack,
      playbackState: playbackState ?? state.playbackState,
    };
    emit();
  },

  setPlaybackState(playbackState: PlaybackStatus): void {
    state = { ...state, playbackState };
    emit();
  },

  setQueue(queue: readonly TrackSummary[]): void {
    state = { ...state, queue };
    emit();
  },

  setPendingPlays(pendingPlays: readonly PendingPlayEvent[]): void {
    storage.setPendingPlays([...pendingPlays]);
    state = { ...state, pendingPlays };
    emit();
  },

  setUiMode(uiMode: UiMode): void {
    storage.setUiMode(uiMode);
    state = { ...state, uiMode };
    emit();
  },

  setActiveView(activeView: AppViewId): void {
    state = { ...state, activeView };
    emit();
  },

  markOnboardingSeen(): void {
    storage.setOnboardingSeen(true);
    state = {
      ...state,
      onboardingSeen: true,
      activeView: state.token ? 'home' : 'login',
    };
    emit();
  },
};
