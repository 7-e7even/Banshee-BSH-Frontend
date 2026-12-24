/* ==========================================================================
   BSH (Banshee) — BottomNav Component
   Tabs: Inicio | Buscar | Player | Perfil
   ========================================================================== */

export type NavTabId = 'home' | 'search' | 'player' | 'profile';

export interface BottomNavOptions {
  readonly active: NavTabId;
  readonly onSelect: (tab: NavTabId) => void;
}

export interface BottomNavHandle {
  readonly element: HTMLElement;
  setActive(tab: NavTabId): void;
}

interface NavItemDef {
  readonly id: NavTabId;
  readonly label: string;
  readonly iconSvg: string;
}

const NAV_ITEMS: ReadonlyArray<NavItemDef> = [
  {
    id: 'home',
    label: 'Inicio',
    iconSvg: `<svg class="bsh-nav-item__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10.5L12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-5v6h-4A1.5 1.5 0 0 1 4 19v-8.5z"/></svg>`,
  },
  {
    id: 'search',
    label: 'Buscar',
    iconSvg: `<svg class="bsh-nav-item__icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.2 4.2"/></svg>`,
  },
  {
    id: 'player',
    label: 'Player',
    iconSvg: `<svg class="bsh-nav-item__icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16v-5"/><path d="M10 19V5"/><path d="M14 17v-7"/><path d="M18 14v-3"/></svg>`,
  },
  {
    id: 'profile',
    label: 'Perfil',
    iconSvg: `<svg class="bsh-nav-item__icon" viewBox="0 0 24 24" aria-hidden="true"><polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5"/></svg>`,
  },
];

export function createBottomNav(options: BottomNavOptions): BottomNavHandle {
  const nav = document.createElement('nav');
  nav.className = 'bsh-bottom-nav';
  nav.setAttribute('aria-label', 'Navegación principal');

  const buttons = new Map<NavTabId, HTMLButtonElement>();

  function setActive(activeTab: NavTabId): void {
    for (const [id, btn] of buttons.entries()) {
      const isActive = id === activeTab;
      btn.classList.toggle('bsh-nav-item--active', isActive);
      btn.setAttribute('aria-current', isActive ? 'page' : 'false');
    }
  }

  for (const item of NAV_ITEMS) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bsh-nav-item';
    btn.dataset.tab = item.id;
    btn.innerHTML = `${item.iconSvg}<span class="bsh-nav-item__label">${item.label}</span>`;
    btn.addEventListener('click', () => {
      setActive(item.id);
      options.onSelect(item.id);
    });
    buttons.set(item.id, btn);
    nav.appendChild(btn);
  }

  setActive(options.active);

  return {
    element: nav,
    setActive,
  };
}
