/* ==========================================================================
   BSH (Banshee) — Pantalla 2: OnboardingView (Acto I -> Acto II Swipe)
   Explains 3 daily chips vs unlimited catalog and free indie uploads.
   ========================================================================== */

export interface OnboardingViewOptions {
  readonly onComplete: () => void;
}

interface SlideDef {
  readonly eyebrow: string;
  readonly title: string;
  readonly accent: string;
  readonly bullets: readonly string[];
}

const SLIDES: ReadonlyArray<SlideDef> = [
  {
    eyebrow: 'ACTO I / IDENTIDAD',
    title: 'Escucha sin ruido ni',
    accent: 'algoritmos opacos.',
    bullets: [
      'Cero fotos de perfil: tu identidad es un glifo geométrico ligado a tu paleta.',
      'Catálogo comunitario y bandas locales con reproducción ilimitada.',
      'Cada pista viaja con su genoma visual de 32 bits y pulso .bshm.',
    ],
  },
  {
    eyebrow: 'ACTO II / 3 FICHAS DIARIAS',
    title: 'Trae pistas nuevas con',
    accent: '3 fichas / día.',
    bullets: [
      'Cada ingesta externa (Deezer o YouTube) usa 1/3 ficha diaria y se recarga cada 24 h.',
      'Si una pista falla en validación (60–600 s), tu ficha se reembolsa automáticamente.',
      'Las bandas e indie locales suben música libremente sin consumir fichas.',
    ],
  },
];

export function createOnboardingView(options: OnboardingViewOptions): HTMLElement {
  const root = document.createElement('section');
  root.className = 'bsh-onboarding-shell';

  let step = 0;
  let pointerStartX: number | null = null;

  const top = document.createElement('div');
  top.className = 'bsh-onboarding-top';

  const dots = document.createElement('div');
  dots.className = 'bsh-onboarding-dots';

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.className = 'bsh-auth-link text-mono';
  skipBtn.style.textDecoration = 'none';
  skipBtn.textContent = 'SALTAR';
  skipBtn.addEventListener('click', () => options.onComplete());

  top.append(dots, skipBtn);

  const stage = document.createElement('div');
  stage.className = 'bsh-onboarding-stage';

  const actions = document.createElement('div');
  actions.className = 'bsh-onboarding-actions';

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'bsh-btn-primary';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'bsh-btn-secondary';
  backBtn.textContent = 'Anterior';

  nextBtn.addEventListener('click', () => {
    if (step < SLIDES.length - 1) {
      step += 1;
      render();
    } else {
      options.onComplete();
    }
  });

  backBtn.addEventListener('click', () => {
    if (step > 0) {
      step -= 1;
      render();
    }
  });

  stage.addEventListener('pointerdown', (e) => {
    pointerStartX = e.clientX;
  });

  stage.addEventListener('pointerup', (e) => {
    if (pointerStartX === null) {
      return;
    }
    const delta = e.clientX - pointerStartX;
    pointerStartX = null;
    if (delta < -50 && step < SLIDES.length - 1) {
      step += 1;
      render();
    } else if (delta > 50 && step > 0) {
      step -= 1;
      render();
    }
  });

  actions.append(nextBtn, backBtn);
  root.append(top, stage, actions);

  function render(): void {
    dots.replaceChildren();
    for (let i = 0; i < SLIDES.length; i++) {
      const dot = document.createElement('span');
      dot.className =
        i === step ? 'bsh-onboarding-dot bsh-onboarding-dot--active' : 'bsh-onboarding-dot';
      dots.appendChild(dot);
    }

    const slide = SLIDES[step]!;
    const card = document.createElement('article');
    card.className = 'bsh-onboarding-card bsh-crosshair';

    const eyebrow = document.createElement('span');
    eyebrow.className = 'text-mono';
    eyebrow.style.color = 'var(--bsh-primary)';
    eyebrow.style.letterSpacing = '0.1em';
    eyebrow.textContent = slide.eyebrow;

    const title = document.createElement('h1');
    title.className = 'text-display';
    title.innerHTML = `${slide.title} <span class="bsh-auth-accent">${slide.accent}</span>`;

    const list = document.createElement('ul');
    list.className = 'bsh-onboarding-list';
    for (const item of slide.bullets) {
      const li = document.createElement('li');
      li.innerHTML = `<span class="bsh-onboarding-bullet" aria-hidden="true"></span><span>${item}</span>`;
      list.appendChild(li);
    }

    card.append(eyebrow, title, list);
    stage.replaceChildren(card);

    nextBtn.textContent = step === SLIDES.length - 1 ? 'Entrar a BSH' : 'Siguiente';
    backBtn.style.visibility = step === 0 ? 'hidden' : 'visible';
  }

  render();
  return root;
}
