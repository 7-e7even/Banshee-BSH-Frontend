/* ==========================================================================
   BSH (Banshee) — ModalConfirmChip
   Mandatory confirmation before spending 1/3 daily chip on external ingest.
   ========================================================================== */

import { triggerHaptic } from '../core/haptics.ts';
import { playUiSfx } from '../core/ui_sfx.ts';

export interface ModalConfirmChipOptions {
  readonly title: string;
  readonly artist: string;
  readonly sourceLabel: string;
  readonly remainingChips: number;
  readonly maxChips?: number;
  readonly onConfirm: () => void | Promise<void>;
  readonly onCancel?: () => void;
}

export function openModalConfirmChip(options: ModalConfirmChipOptions): () => void {
  const maxChips = options.maxChips ?? 3;
  const backdrop = document.createElement('div');
  backdrop.className = 'bsh-modal-backdrop';
  backdrop.setAttribute('role', 'dialog');
  backdrop.setAttribute('aria-modal', 'true');

  const modal = document.createElement('div');
  modal.className = 'bsh-modal bsh-crosshair';

  const badge = document.createElement('span');
  badge.className = 'bsh-badge bsh-badge--indie';
  badge.textContent = `GASTAR 1/${maxChips} FICHA DIARIA`;

  const heading = document.createElement('h2');
  heading.className = 'text-h3';
  heading.textContent = `¿Traer "${options.title}"?`;

  const desc = document.createElement('p');
  desc.className = 'text-body bsh-muted';
  desc.textContent = `Fuente: ${options.sourceLabel} · ${options.artist}. Si la pista falla en validación (60–600 s), tu ficha se reembolsa automáticamente.`;

  const quotaNote = document.createElement('p');
  quotaNote.className = 'text-mono';
  quotaNote.style.color = 'var(--bsh-primary)';
  quotaNote.textContent = `Fichas disponibles: ${options.remainingChips}/${maxChips}`;

  const actions = document.createElement('div');
  actions.className = 'bsh-modal__actions';

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'bsh-btn-secondary';
  cancelBtn.textContent = 'Cancelar';

  const confirmBtn = document.createElement('button');
  confirmBtn.type = 'button';
  confirmBtn.className = 'bsh-btn-primary';
  confirmBtn.textContent = 'Confirmar';
  confirmBtn.disabled = options.remainingChips <= 0;

  let closed = false;
  function close(): void {
    if (closed) {
      return;
    }
    closed = true;
    backdrop.remove();
  }

  cancelBtn.addEventListener('click', () => {
    triggerHaptic('tap');
    playUiSfx('back');
    close();
    options.onCancel?.();
  });

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) {
      triggerHaptic('tap');
      playUiSfx('back');
      close();
      options.onCancel?.();
    }
  });

  confirmBtn.addEventListener('click', async () => {
    triggerHaptic('confirm');
    playUiSfx('confirm');
    confirmBtn.disabled = true;
    try {
      await options.onConfirm();
    } finally {
      close();
    }
  });

  actions.append(cancelBtn, confirmBtn);
  modal.append(badge, heading, desc, quotaNote, actions);
  backdrop.appendChild(modal);
  document.body.appendChild(backdrop);

  return close;
}
