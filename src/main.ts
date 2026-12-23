import { env } from './config/env.ts';

const app = document.getElementById('app');
if (app) {
  app.dataset.apiBase = env.apiBaseUrl;
}
