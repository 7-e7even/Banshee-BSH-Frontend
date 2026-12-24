/* ==========================================================================
   BSH (Banshee) — Pantalla 1: LoginView (+52, OTP 60s / 3x24h, Artist link)
   ========================================================================== */

import {
  OTP_MAX_PER_24H,
  canRequestOtp,
  getOtpCooldownRemainingS,
  getOtpDailyCount,
  isValidMxPhone,
  loginUser,
  normalizeMxPhone,
  registerUser,
  requestOtp,
  verifyOtp,
} from '../api/auth.ts';
import { applyPalette, getCurrentPaletteId, getPalette } from '../core/palettes.ts';

type AuthMode = 'login' | 'otp' | 'register';

export interface LoginViewOptions {
  readonly onAuthenticated: () => void;
}

export interface ViewHandle {
  readonly element: HTMLElement;
  destroy(): void;
}

const BSH_WORDMARK_SVG = `
<svg class="bsh-auth-wordmark" viewBox="0 0 180 34" fill="none" xmlns="http://www.w3.org/2000/svg" aria-label="BSH">
  <path d="M2 18 H26 C31 18 33 8 38 8 C43 8 45 26 50 26 C55 26 57 12 61 12" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
  <text x="65" y="25" fill="currentColor" font-family="Space Grotesk, sans-serif" font-weight="700" font-size="24" letter-spacing="2">BSH</text>
  <path d="M124 12 C128 12 130 26 135 26 C140 26 142 8 147 8 C152 8 154 18 159 18 H178" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>
`;

export function createLoginView(options: LoginViewOptions): ViewHandle {
  const root = document.createElement('section');
  root.className = 'bsh-auth-shell';

  let mode: AuthMode = 'login';
  let selectedPaletteId = getCurrentPaletteId();
  let isArtistRegistration = false;
  let otpSentPhone = '';
  let cooldownTimer: number | null = null;

  const header = document.createElement('header');
  header.className = 'bsh-auth-header';
  header.innerHTML = `
    ${BSH_WORDMARK_SVG}
    <h1 class="text-display">Entra a tu <span class="bsh-auth-accent">nodo.</span></h1>
    <p class="bsh-auth-subtitle text-body">Acceso con cuenta o verificación OTP México (+52).</p>
  `;

  const body = document.createElement('div');
  body.style.display = 'flex';
  body.style.flexDirection = 'column';
  body.style.gap = 'var(--space-3)';

  const tabs = document.createElement('div');
  tabs.className = 'bsh-auth-tabs';
  tabs.setAttribute('role', 'tablist');

  const formHost = document.createElement('div');

  const feedback = document.createElement('p');
  feedback.className = 'bsh-auth-feedback text-mono';
  feedback.setAttribute('role', 'alert');

  const footer = document.createElement('footer');
  footer.className = 'bsh-auth-footer';

  const artistLink = document.createElement('button');
  artistLink.type = 'button';
  artistLink.className = 'bsh-auth-link';
  artistLink.textContent = 'Registrarse como Artista / Banda';
  artistLink.addEventListener('click', () => {
    isArtistRegistration = true;
    mode = 'register';
    setFeedback('');
    render();
  });

  footer.appendChild(artistLink);

  body.append(tabs, formHost, feedback);
  root.append(header, body, footer);

  function stopTimer(): void {
    if (cooldownTimer !== null) {
      window.clearInterval(cooldownTimer);
      cooldownTimer = null;
    }
  }

  function setFeedback(message: string, ok = false): void {
    feedback.textContent = message;
    feedback.classList.toggle('bsh-auth-feedback--ok', ok);
  }

  function renderTabs(): void {
    tabs.replaceChildren();
    const defs: ReadonlyArray<{ readonly id: AuthMode; readonly label: string }> = [
      { id: 'login', label: 'Acceder' },
      { id: 'otp', label: 'OTP +52' },
      { id: 'register', label: 'Registro' },
    ];
    for (const def of defs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = def.id === mode ? 'bsh-auth-tab bsh-auth-tab--active' : 'bsh-auth-tab';
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(def.id === mode));
      btn.textContent = def.label;
      btn.addEventListener('click', () => {
        mode = def.id;
        if (def.id !== 'register') {
          isArtistRegistration = false;
        }
        setFeedback('');
        render();
      });
      tabs.appendChild(btn);
    }
  }

  function renderLoginForm(): void {
    const form = document.createElement('form');
    form.className = 'bsh-auth-form';
    form.innerHTML = `
      <label class="bsh-field">
        <span class="bsh-field__label text-mono">Usuario, correo o +52</span>
        <input class="bsh-field__input" name="identifier" autocomplete="username" placeholder="usuario@bsh.fm o +525512345678" required />
      </label>
      <label class="bsh-field">
        <span class="bsh-field__label text-mono">Contraseña</span>
        <input class="bsh-field__input" name="password" type="password" autocomplete="current-password" minlength="10" placeholder="Mínimo 10 caracteres" required />
      </label>
      <button class="bsh-btn-primary" type="submit">Iniciar sesión</button>
    `;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setFeedback('');
      const data = new FormData(form);
      const identifier = String(data.get('identifier') ?? '').trim();
      const password = String(data.get('password') ?? '');
      const submitBtn = form.querySelector('button[type="submit"]') as HTMLButtonElement;
      submitBtn.disabled = true;
      try {
        await loginUser({ identifier, password });
        options.onAuthenticated();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'No se pudo iniciar sesión.');
      } finally {
        submitBtn.disabled = false;
      }
    });
    formHost.replaceChildren(form);
  }

  function renderOtpForm(): void {
    stopTimer();
    const form = document.createElement('form');
    form.className = 'bsh-auth-form';

    const phoneLabel = document.createElement('label');
    phoneLabel.className = 'bsh-field';
    phoneLabel.innerHTML = `
      <span class="bsh-field__label text-mono">Teléfono México (+52)</span>
      <input class="bsh-field__input bsh-field__input--mono" name="phone" type="tel" inputmode="tel" placeholder="+525512345678" value="${otpSentPhone}" required />
    `;
    const phoneInput = phoneLabel.querySelector('input') as HTMLInputElement;

    const sendBtn = document.createElement('button');
    sendBtn.type = 'button';
    sendBtn.className = 'bsh-btn-secondary';

    const codeLabel = document.createElement('label');
    codeLabel.className = 'bsh-field';
    codeLabel.innerHTML = `
      <span class="bsh-field__label text-mono">Código OTP</span>
      <input class="bsh-field__input bsh-field__input--mono" name="code" type="text" inputmode="numeric" maxlength="6" placeholder="000000" required />
    `;

    const verifyBtn = document.createElement('button');
    verifyBtn.type = 'submit';
    verifyBtn.className = 'bsh-btn-primary';
    verifyBtn.textContent = 'Verificar y entrar';

    const quotaHint = document.createElement('span');
    quotaHint.className = 'text-mono';
    quotaHint.style.color = 'var(--bsh-text-muted)';

    function syncOtpButton(): void {
      const cooldown = getOtpCooldownRemainingS();
      const count = getOtpDailyCount();
      const remaining = Math.max(0, OTP_MAX_PER_24H - count);
      quotaHint.textContent = `Envíos disponibles hoy: ${remaining}/${OTP_MAX_PER_24H}`;

      if (remaining === 0) {
        sendBtn.disabled = true;
        sendBtn.textContent = 'Límite 3/24 h alcanzado';
      } else if (cooldown > 0) {
        sendBtn.disabled = true;
        sendBtn.textContent = `Reenviar código en ${cooldown} s`;
      } else {
        sendBtn.disabled = false;
        sendBtn.textContent = otpSentPhone ? 'Reenviar código OTP' : 'Enviar código OTP';
      }
    }

    syncOtpButton();
    cooldownTimer = window.setInterval(syncOtpButton, 1000);

    sendBtn.addEventListener('click', async () => {
      setFeedback('');
      const phone = normalizeMxPhone(phoneInput.value);
      phoneInput.value = phone;
      if (!isValidMxPhone(phone)) {
        setFeedback('Usa formato +52 seguido de 10 dígitos (inicia con 2-9).');
        return;
      }
      const gate = canRequestOtp();
      if (!gate.allowed) {
        setFeedback(gate.reason ?? 'Espera antes de reenviar.');
        return;
      }
      sendBtn.disabled = true;
      try {
        await requestOtp({ phone_e164: phone });
        otpSentPhone = phone;
        setFeedback(`Código enviado a ${phone}.`, true);
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'No se pudo enviar el OTP.');
      } finally {
        syncOtpButton();
      }
    });

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setFeedback('');
      const phone = normalizeMxPhone(phoneInput.value);
      const data = new FormData(form);
      const code = String(data.get('code') ?? '').trim();
      verifyBtn.disabled = true;
      try {
        await verifyOtp({ phone_e164: phone, code });
        options.onAuthenticated();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'Código OTP inválido.');
      } finally {
        verifyBtn.disabled = false;
      }
    });

    form.append(phoneLabel, sendBtn, quotaHint, codeLabel, verifyBtn);
    formHost.replaceChildren(form);
  }

  function renderRegisterForm(): void {
    const form = document.createElement('form');
    form.className = 'bsh-auth-form';

    const titleNote = isArtistRegistration
      ? `<span class="bsh-badge bsh-badge--indie">REGISTRO ARTISTA / BANDA</span>`
      : '';

    form.innerHTML = `
      ${titleNote}
      <label class="bsh-field">
        <span class="bsh-field__label text-mono">Alias / Usuario</span>
        <input class="bsh-field__input" name="username" autocomplete="username" placeholder="los_fragmentos" required />
      </label>
      <label class="bsh-field">
        <span class="bsh-field__label text-mono">Correo electrónico</span>
        <input class="bsh-field__input" name="email" type="email" autocomplete="email" placeholder="banda@bsh.fm" required />
      </label>
      <label class="bsh-field">
        <span class="bsh-field__label text-mono">Teléfono +52</span>
        <input class="bsh-field__input bsh-field__input--mono" name="phone_e164" type="tel" inputmode="tel" placeholder="+525512345678" required />
      </label>
      <label class="bsh-field">
        <span class="bsh-field__label text-mono">Contraseña (mín. 10)</span>
        <input class="bsh-field__input" name="password" type="password" autocomplete="new-password" minlength="10" placeholder="••••••••••" required />
      </label>
    `;

    const paletteField = document.createElement('div');
    paletteField.className = 'bsh-field';
    const pLabel = document.createElement('span');
    pLabel.className = 'bsh-field__label text-mono';
    pLabel.textContent = 'Paleta inicial';
    const dots = document.createElement('div');
    dots.className = 'bsh-palette-dots';

    for (const id of [0, 1, 2, 3, 4]) {
      const p = getPalette(id);
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className =
        id === selectedPaletteId
          ? 'bsh-palette-dot-btn bsh-palette-dot-btn--active'
          : 'bsh-palette-dot-btn';
      dot.style.backgroundColor = p.primary;
      dot.title = p.name;
      dot.setAttribute('aria-label', p.name);
      dot.addEventListener('click', () => {
        selectedPaletteId = id;
        applyPalette(id);
        for (const child of dots.children) {
          child.classList.remove('bsh-palette-dot-btn--active');
        }
        dot.classList.add('bsh-palette-dot-btn--active');
      });
      dots.appendChild(dot);
    }
    paletteField.append(pLabel, dots);

    const submitBtn = document.createElement('button');
    submitBtn.type = 'submit';
    submitBtn.className = 'bsh-btn-primary';
    submitBtn.textContent = isArtistRegistration ? 'Crear cuenta de artista' : 'Crear cuenta';

    form.append(paletteField, submitBtn);

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      setFeedback('');
      const data = new FormData(form);
      const phone = normalizeMxPhone(String(data.get('phone_e164') ?? ''));
      const password = String(data.get('password') ?? '');
      if (!isValidMxPhone(phone)) {
        setFeedback('El teléfono debe cumplir formato México +52[2-9]XXXXXXXXX.');
        return;
      }
      if (password.length < 10) {
        setFeedback('La contraseña debe tener al menos 10 caracteres.');
        return;
      }
      submitBtn.disabled = true;
      try {
        await registerUser({
          username: String(data.get('username') ?? '').trim(),
          email: String(data.get('email') ?? '').trim(),
          phone_e164: phone,
          password,
          palette_id: selectedPaletteId,
          is_artist: isArtistRegistration,
        });
        options.onAuthenticated();
      } catch (err) {
        setFeedback(err instanceof Error ? err.message : 'No se pudo completar el registro.');
      } finally {
        submitBtn.disabled = false;
      }
    });

    formHost.replaceChildren(form);
  }

  function render(): void {
    renderTabs();
    if (mode === 'login') {
      stopTimer();
      renderLoginForm();
    } else if (mode === 'otp') {
      renderOtpForm();
    } else {
      stopTimer();
      renderRegisterForm();
    }
  }

  render();

  return {
    element: root,
    destroy(): void {
      stopTimer();
    },
  };
}
