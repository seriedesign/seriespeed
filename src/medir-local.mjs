// medição com Lighthouse na própria máquina: 1 processo (e 1 Chrome) por página
import * as chromeLauncher from 'chrome-launcher';
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { CATS, STS } from './constantes.mjs';
import { resumo, validarLhr } from './resumo.mjs';

// roda dentro do processo filho: mede 1 página (mobile + desktop) e manda o resumo pro principal
export async function worker({ url, runs }) {
  const { default: lighthouse } = await import('lighthouse');
  const { default: desktopConfig } = await import('lighthouse/core/config/desktop-config.js');
  const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new'] });
  const out = {};
  try {
    for (const [st] of STS) {
      process.send({ inicio: st });
      const rs = [];
      let erro;
      for (let i = 0; i < runs; i++) {
        let falhou = false;
        try {
          const r = await lighthouse(url, { port: chrome.port, logLevel: 'error', onlyCategories: CATS.map(c => c[0]) },
            st === 'desktop' ? desktopConfig : undefined);
          rs.push({ lhr: validarLhr(r?.lhr) });
        } catch (e) { erro = e.message; falhou = true; }
        process.send({ passo: st, erro: falhou });
      }
      out[st] = resumo(rs, erro);
    }
  } finally { await chrome.kill(); }
  await new Promise(ok => process.send({ fim: out }, ok));
}

// mede uma página em 1 processo (e 1 Chrome): o Lighthouse não roda 2 análises no mesmo processo
export const medirLocal = (p, pi, runs, prog, linha) => new Promise(ok => {
  const entrada = fileURLToPath(new URL('../index.mjs', import.meta.url));
  const w = fork(entrada, ['--worker', JSON.stringify({ url: p.url, runs })], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
  let errTxt = ''; // stderr do worker não vai pra tela (estragaria as barras); guarda pra mensagem de erro
  w.stderr.on('data', d => errTxt = (errTxt + d).slice(-2000));
  w.on('message', m => {
    if (m.inicio) prog.inicio(linha(pi, STS.findIndex(([st]) => st === m.inicio)));
    if (m.passo) prog.passo(linha(pi, STS.findIndex(([st]) => st === m.passo)), m.erro);
    if (m.fim) Object.assign(p, m.fim);
  });
  w.on('exit', () => {
    const ultima = errTxt.trim().split('\n').pop();
    for (const [st] of STS) p[st] ??= { erro: 'o processo de medição parou antes de terminar' + (ultima ? `: ${ultima}` : '') };
    ok();
  });
});
