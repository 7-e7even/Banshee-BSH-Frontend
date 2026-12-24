/* ==========================================================================
   BSH (Banshee) — HeaderQuota Component
   Waveform BSH logo + 3 chip dots + local 1 Hz resets_at countdown (no polling)
   ========================================================================== */

export interface HeaderQuotaState {
  readonly remainingChips: number;
  readonly maxChips?: number;
  /** ISO-8601 timestamp or epoch ms when daily chips reset. */
  readonly resetsAt: string | number;
}

export interface HeaderQuotaHandle {
  readonly element: HTMLElement;
  update(next: HeaderQuotaState): void;
  destroy(): void;
}

const BSH_LOGO_SVG = `
<svg class="bsh-header__logo" viewBox="0 0 180 34" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="BSH">
  <path d="M2 18 H26 C31 18 33 8 38 8 C43 8 45 26 50 26 C55 26 57 12 61 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="65" y="25" fill="currentColor" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="24" letter-spacing="2">BSH</text>
  <path d="M124 12 C128 12 130 26 135 26 C140 26 142 8 147 8 C152 8 154 18 159 18 H178" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;

function formatCountdown(targetMs: number): string {
  const diffSec = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
  const hours = Math.floor(diffSec / 3600);
  const minutes = Math.floor((diffSec % 3600) / 60);
  const seconds = diffSec % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

function parseTimestamp(value: string | number): number {
  if (typeof value === 'number') {
    return value;
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : Date.now();
}

export function createHeaderQuota(initial: HeaderQuotaState): HeaderQuotaHandle {
  const header = document.createElement('header');
  header.className = 'bsh-header';

  const brand = document.createElement('div');
  brand.className = 'bsh-header__brand';
  brand.innerHTML = BSH_LOGO_SVG;

  const divider = document.createElement('span');
  divider.className = 'bsh-header__divider';
  divider.setAttribute('aria-hidden', 'true');
  brand.appendChild(divider);

  const quota = document.createElement('div');
  quota.className = 'bsh-header__quota';

  const dotsContainer = document.createElement('div');
  dotsContainer.className = 'bsh-quota-dots';
  dotsContainer.setAttribute('role', 'status');

  const timer = document.createElement('span');
  timer.className = 'bsh-header__timer text-mono';

  quota.append(dotsContainer, timer);
  header.append(brand, quota);

  let state: HeaderQuotaState = initial;
  let targetMs = parseTimestamp(initial.resetsAt);

  function renderDots(): void {
    const maxChips = state.maxChips ?? 3;
    const remaining = Math.max(0, Math.min(maxChips, state.remainingChips));
    dotsContainer.replaceChildren();
    dotsContainer.setAttribute('aria-label', `${remaining} de ${maxChips} fichas diarias disponibles`);

    for (let i = 0; i < maxChips; i++) {
      const dot = document.createElement('span');
      dot.className = i < remaining ? 'bsh-quota-dot bsh-quota-dot--filled' : 'bsh-quota-dot';
      dotsContainer.appendChild(dot);
    }
  }

  function renderTimer(): void {
    timer.textContent = `RECARGA EN ${formatCountdown(targetMs)}`;
  }

  renderDots();
  renderTimer();

  const intervalId = window.setInterval(renderTimer, 1000);

  return {
    element: header,
    update(next: HeaderQuotaState): void {
      state = next;
      targetMs = parseTimestamp(next.resetsAt);
      renderDots();
      renderTimer();
    },
    destroy(): void {
      window.clearInterval(intervalId);
    },
  };
}
