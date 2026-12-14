import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const HIST = fileURLToPath(new URL('../historico/', import.meta.url));
export const ENV = fileURLToPath(new URL('../.env', import.meta.url));
export const IMG = join(homedir(), 'Downloads', 'seriespeed');
export const prepararPastas = () => { mkdirSync(HIST, { recursive: true }); mkdirSync(IMG, { recursive: true }); };

export const CATS = [['performance', 'Performance'], ['accessibility', 'Acessibilidade'], ['best-practices', 'Boas práticas'], ['seo', 'SEO']];
// limites "bom"/"ruim" do Core Web Vitals / Lighthouse
export const METRICS = [
  ['largest-contentful-paint', 'LCP', 2500, 4000],
  ['first-contentful-paint', 'FCP', 1800, 3000],
  ['total-blocking-time', 'TBT', 200, 600],
  ['cumulative-layout-shift', 'CLS', 0.1, 0.25],
  ['speed-index', 'SI', 3400, 5800],
];
// dados de usuários reais (CrUX, últimos 28 dias): [chave na API, id interno, rótulo]
export const CAMPO = [
  ['LARGEST_CONTENTFUL_PAINT_MS', 'largest-contentful-paint', 'LCP'],
  ['INTERACTION_TO_NEXT_PAINT', 'interaction-to-next-paint', 'INP'],
  ['CUMULATIVE_LAYOUT_SHIFT_SCORE', 'cumulative-layout-shift', 'CLS'],
  ['FIRST_CONTENTFUL_PAINT_MS', 'first-contentful-paint', 'FCP'],
  ['EXPERIMENTAL_TIME_TO_FIRST_BYTE', 'time-to-first-byte', 'TTFB'],
];
export const STS = [['mobile', 'Mobile'], ['desktop', 'Desktop']];
export const MODOS = { google: 'Google PageSpeed', serie: 'Lighthouse local, em série', paralelo: 'Lighthouse local, em paralelo' };
export const KEY_URL = 'https://developers.google.com/speed/docs/insights/v5/get-started';

export const VERDE = '#0c9b4a', AMBAR = '#e8890c', VERM = '#e0322b', CINZA = '#888';
