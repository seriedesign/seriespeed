// valores padrão editáveis em <pasta do app>/settings.json; flags da linha de comando têm prioridade
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ErroUso } from './erro.mjs';

export const SETTINGS = fileURLToPath(new URL('../settings.json', import.meta.url));

export const PADRAO = {
  runs: 1,       // execuções por página e dispositivo (a nota é a mediana)
  maxRuns: 10,   // teto aceito em --runs (protege a cota do Google)
  local: false,  // true = sempre Lighthouse local, sem chave do Google
  serie: false,  // true = no modo local, mede uma página por vez
};

const checa = {
  runs: v => Number.isInteger(v) && v >= 1,
  maxRuns: v => Number.isInteger(v) && v >= 1,
  local: v => typeof v === 'boolean',
  serie: v => typeof v === 'boolean',
};

export function lerSettings() {
  if (!existsSync(SETTINGS)) return { ...PADRAO };
  let u;
  try { u = JSON.parse(readFileSync(SETTINGS, 'utf8')); }
  catch (e) { throw new ErroUso(`settings.json inválido (${e.message}). Corrija ou apague ${SETTINGS}`); }
  if (!u || typeof u !== 'object' || Array.isArray(u)) throw new ErroUso(`settings.json deve ser um objeto: ${SETTINGS}`);
  for (const [k, v] of Object.entries(u)) {
    if (!(k in PADRAO)) throw new ErroUso(`settings.json: chave desconhecida "${k}" (válidas: ${Object.keys(PADRAO).join(', ')})`);
    if (!checa[k](v)) throw new ErroUso(`settings.json: valor inválido em "${k}": ${JSON.stringify(v)}`);
  }
  const s = { ...PADRAO, ...u };
  if (s.runs > s.maxRuns) throw new ErroUso(`settings.json: runs (${s.runs}) maior que maxRuns (${s.maxRuns})`);
  return s;
}

// --config: cria o arquivo com os padrões se não existir e mostra onde está
export function mostrarSettings() {
  const novo = !existsSync(SETTINGS);
  if (novo) writeFileSync(SETTINGS, JSON.stringify(PADRAO, null, 2) + '\n');
  const s = lerSettings();
  console.log(`${novo ? 'Criado' : 'Arquivo'}: ${SETTINGS}\n${JSON.stringify(s, null, 2)}\n\nEdite o arquivo pra mudar os padrões; flags (--runs=, --local, --no-local...) têm prioridade.`);
}
