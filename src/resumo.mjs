import { CATS, METRICS, CAMPO } from './constantes.mjs';

// confere que o relatório Lighthouse (local ou da API) tem tudo que o resumo usa; senão lança erro
export function validarLhr(lhr) {
  if (!lhr || typeof lhr !== 'object') throw new Error('o Google não devolveu o relatório');
  if (lhr.runtimeError) throw new Error(lhr.runtimeError.message || lhr.runtimeError.code || 'erro na análise');
  for (const [k] of CATS) if (typeof lhr.categories?.[k]?.score !== 'number') throw new Error(`relatório sem a nota de ${k}`);
  for (const [id] of METRICS) if (typeof lhr.audits?.[id]?.numericValue !== 'number') throw new Error(`relatório sem a métrica ${id}`);
  return lhr;
}

// resumo de um relatório; mediana pela nota de performance, execução inteira
export function resumo(rs, erro) {
  const l = [...rs].sort((a, b) => a.lhr.categories.performance.score - b.lhr.categories.performance.score)[Math.floor((rs.length - 1) / 2)];
  if (!l) return { erro: erro ?? 'nenhuma execução válida' };
  const s = {
    notas: Object.fromEntries(CATS.map(([k]) => [k, Math.round(l.lhr.categories[k].score * 100)])),
    metricas: Object.fromEntries(METRICS.map(([id]) => [id, l.lhr.audits[id].numericValue])),
  };
  const le = l.campo;
  if (le?.metrics) {
    const m = {};
    for (const [k, id] of CAMPO) {
      const x = le.metrics[k];
      if (typeof x?.percentile === 'number') m[id] = { v: k.includes('LAYOUT') ? x.percentile / 100 : x.percentile, c: x.category };
    }
    // Core Web Vitals aprovado = LCP, INP e CLS "bons" no percentil 75
    const cwv = ['largest-contentful-paint', 'interaction-to-next-paint', 'cumulative-layout-shift'].filter(id => m[id]);
    s.campo = { metricas: m, origem: !!le.origin_fallback, aprovado: cwv.length > 0 && cwv.every(id => m[id].c === 'FAST') };
  }
  return s;
}
