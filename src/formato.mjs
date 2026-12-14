// formatação de notas/métricas, deltas e as linhas de texto de um relatório
import { CATS, METRICS, CAMPO, VERDE, AMBAR, VERM, CINZA } from './constantes.mjs';

export const fmt = (id, v) => id.includes('layout-shift') ? v.toFixed(3) : Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + 's' : Math.round(v) + 'ms';
export const cor = s => s >= 90 ? VERDE : s >= 50 ? AMBAR : VERM;
export const corM = (v, bom, ruim) => v <= bom ? VERDE : v <= ruim ? AMBAR : VERM;
export const corC = { FAST: VERDE, AVERAGE: AMBAR, SLOW: VERM };
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const pad = id => String(+id).padStart(4, '0');

// deltas: nota maior é melhor; métrica menor é melhor
export const dNota = (a, b) => { const d = b - a; return { t: d ? (d > 0 ? '+' : '') + d : '=', c: d > 0 ? VERDE : d < 0 ? VERM : CINZA }; };
export const dMet = (id, a, b) => {
  const d = b - a, zero = id.includes('layout-shift') ? Math.abs(d) < 0.0005 : Math.abs(d) < 0.5;
  return { t: zero ? '=' : (d > 0 ? '+' : '−') + fmt(id, Math.abs(d)), c: zero ? CINZA : d < 0 ? VERDE : VERM };
};

// notas + métricas (+ usuários reais) de uma página/dispositivo; com `a`, mostra antes → depois
export function linhas(s, a, k) {
  if (s.erro) return k(VERM, `ERRO: ${s.erro}`) + '\n';
  const nota = ([key, rot]) => { const v = s.notas[key], d = a && dNota(a.notas[key], v);
    return `${rot} ${a ? a.notas[key] + ' → ' : ''}${k(cor(v), v)}${d ? ` (${k(d.c, d.t)})` : ''}`; };
  const met = ([id, rot, bom, ruim]) => { const v = s.metricas[id], d = a && dMet(id, a.metricas[id], v);
    return `${rot} ${a ? fmt(id, a.metricas[id]) + ' → ' : ''}${k(corM(v, bom, ruim), fmt(id, v))}${d ? ` (${k(d.c, d.t)})` : ''}`; };
  return CATS.map(nota).join(' | ') + '\n    ' + METRICS.map(met).join(' | ') + '\n' + linhaCampo(s, a, k);
}

function linhaCampo(s, a, k) {
  if (s.erro || !s.campo) return '';
  const c = s.campo;
  return `    Usuários reais (28 dias${c.origem ? ', site todo' : ''}): Core Web Vitals ${c.aprovado ? k(VERDE, 'APROVADO') : k(VERM, 'REPROVADO')} | ` +
    CAMPO.filter(([, id]) => c.metricas[id]).map(([, id, t]) => {
      const { v, c: cat } = c.metricas[id], av = a?.campo?.metricas[id]?.v, d = av !== undefined && dMet(id, av, v);
      return `${t} ${d ? fmt(id, av) + ' → ' : ''}${k(corC[cat], fmt(id, v))}${d ? ` (${k(d.c, d.t)})` : ''}`;
    }).join(' | ') + '\n';
}
