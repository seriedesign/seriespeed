import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { HIST } from './constantes.mjs';
import { pad } from './formato.mjs';
import { ErroUso } from './erro.mjs';

export const proximoId = () => pad(Math.max(0, ...readdirSync(HIST).map(f => +f.slice(0, 4)).filter(Boolean)) + 1);

export function carregar(id) {
  const f = readdirSync(HIST).find(f => f.startsWith(pad(id) + '-') && f.endsWith('.json'));
  if (!f) throw new ErroUso(`Rodada ${id} não encontrada em ${HIST}`);
  try { return JSON.parse(readFileSync(join(HIST, f), 'utf8')); }
  catch (e) { throw new ErroUso(`Arquivo ${f} do histórico está corrompido: ${e.message}`); }
}

// última rodada da mesma loja com número menor que `antes`
export function anterior(host, antes) {
  return readdirSync(HIST).filter(f => /^\d{4}-.*\.json$/.test(f) && +f.slice(0, 4) < antes).sort().reverse()
    .map(f => JSON.parse(readFileSync(join(HIST, f), 'utf8'))).find(r => r.host === host);
}
