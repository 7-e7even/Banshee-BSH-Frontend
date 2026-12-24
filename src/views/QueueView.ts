/* ==========================================================================
   BSH (Banshee) — Pantalla 5: QueueView
   Adaptive backoff polling (2 s -> 3 s -> 5 s) for queued/processing jobs.
   Refreshes /api/home when a job finishes (ready or failed + chip refunded).
   ========================================================================== */

import { fetchHomeSnapshot } from '../api/home.ts';
import { fetchIngestJob, type IngestJob } from '../api/ingest.ts';
import { createTrackCard } from '../components/TrackCard.ts';
import { triggerHaptic } from '../core/haptics.ts';
import { playUiSfx } from '../core/ui_sfx.ts';

export interface QueueViewOptions {
  readonly jobs: IngestJob[];
  readonly onBack: () => void;
  readonly onJobsUpdated?: (jobs: IngestJob[]) => void;
  readonly onRetryJob?: (job: IngestJob) => void;
}

export interface QueueViewHandle {
  readonly element: HTMLElement;
  destroy(): void;
}

const BACKOFF_MS = [2000, 3000, 5000] as const;

export function createQueueView(options: QueueViewOptions): QueueViewHandle {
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

  const title = document.createElement('h1');
  title.className = 'text-h3';
  title.textContent = 'Cola de ingesta';
  topbar.append(backBtn, title);

  const main = document.createElement('main');
  main.className = 'bsh-page-shell';

  const hint = document.createElement('p');
  hint.className = 'text-mono bsh-muted';
  hint.textContent = 'POLLING ADAPTATIVO: 2 s → 3 s → 5 s';

  const list = document.createElement('div');
  list.className = 'bsh-preview-stack';

  main.append(hint, list);
  wrapper.append(topbar, main);

  let jobs: IngestJob[] = [...options.jobs];
  let attempt = 0;
  let timerId: number | null = null;
  let destroyed = false;

  function render(): void {
    list.replaceChildren();
    if (jobs.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'bsh-empty-state text-mono';
      empty.textContent = 'No hay pistas en procesamiento en este momento.';
      list.appendChild(empty);
      return;
    }

    for (const job of jobs) {
      const status =
        job.status === 'ready'
          ? 'ready'
          : job.status === 'failed'
            ? 'failed'
            : 'processing';
      list.appendChild(
        createTrackCard(
          {
            id: job.job_id,
            title: job.title,
            artist: job.artist,
            status,
            isIndie: job.source === 'indie',
            progress: job.progress,
            stage: job.stage,
            errorMessage: job.error_message ?? undefined,
            chipRefunded: job.chip_refunded,
          },
          {
            onRetry:
              status === 'failed' && options.onRetryJob
                ? () => {
                    triggerHaptic('select');
                    playUiSfx('select');
                    options.onRetryJob?.(job);
                  }
                : undefined,
          },
        ),
      );
    }
  }

  function scheduleNextPoll(): void {
    if (destroyed) {
      return;
    }
    const hasActive = jobs.some((j) => j.status === 'queued' || j.status === 'processing');
    if (!hasActive) {
      return;
    }
    const delay = BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)]!;
    attempt += 1;
    timerId = window.setTimeout(() => {
      void pollJobs();
    }, delay);
  }

  async function pollJobs(): Promise<void> {
    let anyFinished = false;
    const nextJobs: IngestJob[] = [];

    for (const job of jobs) {
      if (job.status === 'ready' || job.status === 'failed') {
        nextJobs.push(job);
        continue;
      }
      try {
        const updated = await fetchIngestJob(job.job_id);
        const merged: IngestJob = { ...job, ...updated };
        if (merged.status === 'ready' || merged.status === 'failed') {
          anyFinished = true;
        }
        nextJobs.push(merged);
      } catch {
        nextJobs.push(job);
      }
    }

    jobs = nextJobs;
    options.onJobsUpdated?.(jobs);
    render();

    if (anyFinished) {
      triggerHaptic('pulse');
      playUiSfx('confirm');
      void fetchHomeSnapshot();
    }

    scheduleNextPoll();
  }

  render();
  scheduleNextPoll();

  return {
    element: wrapper,
    destroy(): void {
      destroyed = true;
      if (timerId !== null) {
        window.clearTimeout(timerId);
      }
    },
  };
}
