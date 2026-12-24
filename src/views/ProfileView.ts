/* ==========================================================================
   BSH (Banshee) — Pantalla 8: ProfileView (Zero-Photo Identity)
   Large AvatarGlyph, K-Means cluster, 64-palette grid, textures, haptics/SFX
   toggles, pending group invites, logout-all, LazZarus hexagon footer.
   ========================================================================== */

import { logoutAllDevices } from '../api/auth.ts';
import {
  fetchPendingGroupInvites,
  respondToGroupInvite,
  type GroupInvite,
} from '../api/groups.ts';
import { createAvatarGlyph } from '../components/AvatarGlyph.ts';
import { createLazZarusFooter } from '../components/LazZarusFooter.ts';
import { isHapticsEnabled, setHapticsEnabled, triggerHaptic } from '../core/haptics.ts';
import { applyPalette, getAllPalettes, getCurrentPaletteId } from '../core/palettes.ts';
import { isUiSfxEnabled, playUiSfx, setUiSfxEnabled } from '../core/ui_sfx.ts';
import { store } from '../state/store.ts';

export interface ProfileViewOptions {
  readonly onOpenIndiePortal: () => void;
  readonly onTextureToggle?: (mode: 'grid' | 'brutal' | 'animal') => void;
}

export function createProfileView(options: ProfileViewOptions): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'bsh-view-root';

  const main = document.createElement('main');
  main.className = 'bsh-page-shell';

  const state = store.getState();
  const user = state.user ?? {
    id: 'local-user',
    username: 'escucha_bsh',
    palette_id: getCurrentPaletteId(),
  };

  // Profile Identity Header
  const idPanel = document.createElement('section');
  idPanel.className = 'bsh-panel bsh-crosshair';
  idPanel.style.alignItems = 'center';
  idPanel.style.textAlign = 'center';

  const avatarHost = document.createElement('div');
  function renderAvatar(paletteId: number): void {
    avatarHost.replaceChildren(
      createAvatarGlyph({
        identity: `${user.id}:${user.username}`,
        paletteId,
        size: 88,
      }),
    );
  }
  renderAvatar(getCurrentPaletteId());

  const username = document.createElement('h1');
  username.className = 'text-h2';
  username.textContent = user.username;

  const clusterBadge = document.createElement('span');
  clusterBadge.className = 'bsh-badge bsh-badge--indie';
  clusterBadge.textContent = state.homeSnapshot?.cluster.node_label ?? 'NODO 12 · SINTÉTICO';

  const indieBtn = document.createElement('button');
  indieBtn.type = 'button';
  indieBtn.className = 'bsh-btn-secondary';
  indieBtn.textContent = 'Portal Artistas / Subir Indie';
  indieBtn.addEventListener('click', () => {
    triggerHaptic('select');
    playUiSfx('navigate');
    options.onOpenIndiePortal();
  });

  idPanel.append(avatarHost, username, clusterBadge, indieBtn);

  // 64-Palette Selector
  const palettePanel = document.createElement('section');
  palettePanel.className = 'bsh-panel';
  palettePanel.innerHTML = `<span class="bsh-section-label text-mono">64 Paletas Cromáticas</span>`;
  const grid = document.createElement('div');
  grid.className = 'bsh-palette-grid-64';

  const tiles: HTMLButtonElement[] = [];
  const activeId = getCurrentPaletteId();
  for (const p of getAllPalettes()) {
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className =
      p.id === activeId ? 'bsh-palette-tile bsh-palette-tile--active' : 'bsh-palette-tile';
    tile.style.background = `linear-gradient(135deg, ${p.primary} 50%, ${p.accent} 50%)`;
    tile.title = `${p.id}: ${p.name}`;
    tile.setAttribute('aria-label', p.name);
    tile.addEventListener('click', () => {
      triggerHaptic('tap');
      playUiSfx('select');
      applyPalette(p.id);
      renderAvatar(p.id);
      for (const t of tiles) {
        t.classList.remove('bsh-palette-tile--active');
      }
      tile.classList.add('bsh-palette-tile--active');
    });
    tiles.push(tile);
    grid.appendChild(tile);
  }
  palettePanel.appendChild(grid);

  // Texture & Sensory Preferences (Haptics + PS2-style UI Chimes)
  const prefsPanel = document.createElement('section');
  prefsPanel.className = 'bsh-panel';
  prefsPanel.innerHTML = `<span class="bsh-section-label text-mono">Texturas & Sensorial</span>`;

  const texRow = document.createElement('div');
  texRow.className = 'bsh-palette-strip';
  for (const mode of ['grid', 'brutal', 'animal'] as const) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'bsh-palette-chip';
    b.textContent = mode;
    b.addEventListener('click', () => {
      triggerHaptic('tap');
      playUiSfx('select');
      options.onTextureToggle?.(mode);
    });
    texRow.appendChild(b);
  }
  prefsPanel.appendChild(texRow);

  const hapticRow = document.createElement('label');
  hapticRow.className = 'bsh-toggle-row';
  hapticRow.innerHTML = `<span class="text-body">Vibración háptica</span>`;
  const hapticCheck = document.createElement('input');
  hapticCheck.type = 'checkbox';
  hapticCheck.checked = isHapticsEnabled();
  hapticCheck.addEventListener('change', () => {
    setHapticsEnabled(hapticCheck.checked);
    if (hapticCheck.checked) {
      triggerHaptic('confirm');
    }
  });
  hapticRow.appendChild(hapticCheck);

  const sfxRow = document.createElement('label');
  sfxRow.className = 'bsh-toggle-row';
  sfxRow.innerHTML = `<span class="text-body">Sonidos UI (estilo consola)</span>`;
  const sfxCheck = document.createElement('input');
  sfxCheck.type = 'checkbox';
  sfxCheck.checked = isUiSfxEnabled();
  sfxCheck.addEventListener('change', () => {
    setUiSfxEnabled(sfxCheck.checked);
    if (sfxCheck.checked) {
      playUiSfx('confirm');
    }
  });
  sfxRow.appendChild(sfxCheck);

  prefsPanel.append(hapticRow, sfxRow);

  // Group Invites
  const invitesPanel = document.createElement('section');
  invitesPanel.className = 'bsh-panel';
  invitesPanel.innerHTML = `<span class="bsh-section-label text-mono">Invitaciones de Grupo</span><p class="text-mono bsh-muted">Cargando invitaciones...</p>`;

  function renderInvites(invites: readonly GroupInvite[]): void {
    invitesPanel.replaceChildren();
    const label = document.createElement('span');
    label.className = 'bsh-section-label text-mono';
    label.textContent = 'Invitaciones de Grupo';
    invitesPanel.appendChild(label);

    if (invites.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'text-mono bsh-muted';
      empty.textContent = 'Sin invitaciones pendientes.';
      invitesPanel.appendChild(empty);
      return;
    }

    for (const inv of invites) {
      const row = document.createElement('div');
      row.className = 'bsh-toggle-row';
      const info = document.createElement('div');
      info.innerHTML = `<strong class="text-body">${inv.group_name}</strong><br/><span class="text-mono bsh-muted">por ${inv.inviter_alias}</span>`;
      const actions = document.createElement('div');
      actions.style.display = 'flex';
      actions.style.gap = '6px';

      const acceptBtn = document.createElement('button');
      acceptBtn.type = 'button';
      acceptBtn.className = 'bsh-track-card__retry-btn';
      acceptBtn.textContent = 'Aceptar';
      acceptBtn.addEventListener('click', async () => {
        triggerHaptic('confirm');
        playUiSfx('confirm');
        await respondToGroupInvite(inv.id, true);
        row.remove();
      });

      const declineBtn = document.createElement('button');
      declineBtn.type = 'button';
      declineBtn.className = 'bsh-track-card__retry-btn';
      declineBtn.textContent = 'Ignorar';
      declineBtn.addEventListener('click', async () => {
        triggerHaptic('tap');
        playUiSfx('back');
        await respondToGroupInvite(inv.id, false);
        row.remove();
      });

      actions.append(acceptBtn, declineBtn);
      row.append(info, actions);
      invitesPanel.appendChild(row);
    }
  }

  void fetchPendingGroupInvites().then(renderInvites);

  // Logout all devices
  const logoutBtn = document.createElement('button');
  logoutBtn.type = 'button';
  logoutBtn.className = 'bsh-btn-secondary';
  logoutBtn.textContent = 'Cerrar sesión en todos los dispositivos';
  logoutBtn.addEventListener('click', async () => {
    triggerHaptic('error');
    playUiSfx('back');
    logoutBtn.disabled = true;
    await logoutAllDevices();
  });

  main.append(idPanel, palettePanel, prefsPanel, invitesPanel, logoutBtn, createLazZarusFooter());
  wrapper.append(main);
  return wrapper;
}
