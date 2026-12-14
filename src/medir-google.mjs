// medição pela API do PageSpeed Insights (servidores do Google)
import { CATS, ENV, STS } from './constantes.mjs';
import { resumo, validarLhr } from './resumo.mjs';

async function psi(url, strategy, key) {
  const q = new URLSearchParams({ url, strategy, key });
  CATS.forEach(([c]) => q.append('category', c));
  for (let t = 0; ; t++) {
    const r = await fetch('https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed?' + q, { signal: AbortSignal.timeout(180000) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) {
      // 200 com relatório incompleto (a página falhou no Lighthouse do Google) conta como erro, não como execução
      try { return { lhr: validarLhr(j.lighthouseResult), campo: j.loadingExperience }; }
      catch (e) { throw new Error(`resposta inválida do Google: ${e.message}`); }
    }
    const msg = j.error?.message || `HTTP ${r.status}`;
    if (/API key not valid|API_KEY_INVALID/i.test(msg)) throw new Error(`chave inválida. Corrija ou apague o API_KEY em ${ENV}`);
    // limite por minuto ou instabilidade do Google: espera e tenta de novo (até 3 vezes)
    if (t >= 2 || (r.status !== 429 && r.status < 500) || /per day/i.test(msg)) throw new Error(msg);
    await new Promise(ok => setTimeout(ok, 15000 * (t + 1)));
  }
}

// mede uma página (mobile e desktop em paralelo: nos servidores do Google isso não distorce a nota)
export async function medirGoogle(p, pi, runs, key, prog, linha) {
  await Promise.all(STS.map(async ([st], si) => {
    prog.inicio(linha(pi, si));
    const rs = [];
    let erro;
    for (let i = 0; i < runs; i++) {
      try { rs.push(await psi(p.url, st, key)); prog.passo(linha(pi, si)); }
      catch (e) {
        erro = e.message; prog.passo(linha(pi, si), true);
        if (/chave inválida/.test(erro)) { while (++i < runs) prog.passo(linha(pi, si), true); }
      }
    }
    p[st] = resumo(rs, erro);
  }));
}
