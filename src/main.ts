import './styles/tokens.css';
import './styles/base.css';
import './styles/textures.css';

import { env } from './config/env.ts';
import { applyPalette, loadPalettes } from './core/palettes.ts';

// Apply standalone opaque obsidian background when not embedded in transparent native shell
document.documentElement.classList.add('bsh-opaque-bg');
applyPalette(1); // Helio Neón default (Antonio mockup)

const app = document.getElementById('app');
if (app) {
  app.dataset.apiBase = env.apiBaseUrl;
}

void loadPalettes(env.apiBaseUrl);
