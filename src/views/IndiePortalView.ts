/* ==========================================================================
   BSH (Banshee) — Pantalla 9: IndiePortalView
   Multipart upload to POST /api/tracks/upload with live INDIE card preview.
   ========================================================================== */

import { uploadIndieTrack, type IngestJob } from '../api/ingest.ts';
import { createLazZarusFooter } from '../components/LazZarusFooter.ts';
import { createTrackCard } from '../components/TrackCard.ts';
import { triggerHaptic } from '../core/haptics.ts';
import { getCurrentPaletteId } from '../core/palettes.ts';
import { playUiSfx } from '../core/ui_sfx.ts';

export interface IndiePortalViewOptions {
  readonly onBack: () => void;
  readonly onJobCreated: (job: IngestJob) => void;
}

export function createIndiePortalView(options: IndiePortalViewOptions): HTMLElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'bsh-view-root';

  const topbar = document.createElement('header');
  topbar.className = 'bsh-topbar';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'bsh-icon-btn';
  backBtn.setAttribute('aria-label', 'Volver');
  backBtn.textContent = '‹';
  backBtn.addEventListener('click', () => {
    triggerHaptic('tap');
    playUiSfx('back');
    options.onBack();
  });

  const heading = document.createElement('h1');
  heading.className = 'text-h3';
  heading.textContent = 'Portal Indie';
  topbar.append(backBtn, heading);

  const main = document.createElement('main');
  main.className = 'bsh-page-shell';

  const previewHost = document.createElement('div');

  const form = document.createElement('form');
  form.className = 'bsh-auth-form';
  form.innerHTML = `
    <span class="bsh-badge bsh-badge--indie">SUBIDA LIBRE · 0 FICHAS</span>
    <p class="text-mono bsh-muted">El servidor valida duración real con ffprobe (60–600 s).</p>
    <label class="bsh-field">
      <span class="bsh-field__label text-mono">Audio (MP3 / FLAC / OGG / WAV)</span>
      <input class="bsh-field__input" name="audio" type="file" accept="audio/*" required />
    </label>
    <label class="bsh-field">
      <span class="bsh-field__label text-mono">Portada (opcional)</span>
      <input class="bsh-field__input" name="cover" type="file" accept="image/*" />
    </label>
    <label class="bsh-field">
      <span class="bsh-field__label text-mono">Título</span>
      <input class="bsh-field__input" name="title" placeholder="Ritual Nocturno" required />
    </label>
    <label class="bsh-field">
      <span class="bsh-field__label text-mono">Artista / Banda</span>
      <input class="bsh-field__input" name="artist" placeholder="Los Fragmentos" required />
    </label>
    <label class="bsh-field">
      <span class="bsh-field__label text-mono">Álbum (opcional)</span>
      <input class="bsh-field__input" name="album" placeholder="EP Demo 2026" />
    </label>
    <label class="bsh-field">
      <span class="bsh-field__label text-mono">Visibilidad</span>
      <select class="bsh-field__input" name="visibility">
        <option value="public">Pública en el nodo</option>
        <option value="unlisted">No listada (solo enlace)</option>
      </select>
    </label>
    <button class="bsh-btn-primary" type="submit">Publicar pista Indie</button>
  `;

  const feedback = document.createElement('p');
  feedback.className = 'bsh-auth-feedback text-mono';
  feedback.setAttribute('role', 'alert');

  function updatePreview(): void {
    const titleInput = form.querySelector('input[name="title"]') as HTMLInputElement;
    const artistInput = form.querySelector('input[name="artist"]') as HTMLInputElement;
    previewHost.replaceChildren(
      createTrackCard({
        id: 'indie-preview',
        title: titleInput.value.trim() || 'Tu nueva pista',
        artist: artistInput.value.trim() || 'Tu banda / proyecto',
        status: 'ready',
        isIndie: true,
        featured: true,
        paletteId: getCurrentPaletteId(),
        playCountDisplay: 'Vista previa INDIE',
      }),
    );
  }

  form.addEventListener('input', updatePreview);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    feedback.textContent = '';
    const data = new FormData(form);
    const audio = data.get('audio');
    if (!(audio instanceof File) || audio.size === 0) {
      feedback.textContent = 'Selecciona un archivo de audio válido.';
      return;
    }
    const coverRaw = data.get('cover');
    const cover = coverRaw instanceof File && coverRaw.size > 0 ? coverRaw : null;

    const submitBtn = form.querySelector('button[type="submit"]') as HTMLButtonElement;
    submitBtn.disabled = true;
    try {
      const job = await uploadIndieTrack({
        audio,
        cover,
        title: String(data.get('title') ?? '').trim(),
        artist: String(data.get('artist') ?? '').trim(),
        album: String(data.get('album') ?? '').trim() || undefined,
        visibility: data.get('visibility') === 'unlisted' ? 'unlisted' : 'public',
      });
      triggerHaptic('confirm');
      playUiSfx('confirm');
      options.onJobCreated(job);
    } catch (err) {
      triggerHaptic('error');
      playUiSfx('error');
      feedback.textContent = err instanceof Error ? err.message : 'No se pudo subir la pista.';
    } finally {
      submitBtn.disabled = false;
    }
  });

  updatePreview();
  main.append(previewHost, form, feedback, createLazZarusFooter());
  wrapper.append(topbar, main);
  return wrapper;
}
