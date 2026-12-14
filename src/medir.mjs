import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HIST, IMG, STS, MODOS, VERDE, CINZA } from './constantes.mjs';
import { obterChave } from './chave.mjs';
import { linhas } from './formato.mjs';
import { proximoId } from './historico.mjs';
import { html, foto } from './imagem.mjs';
import { medirLocal } from './medir-local.mjs';
import { medirGoogle } from './medir-google.mjs';
import { progresso, semCor, tela, telaErr } from './terminal.mjs';

export async function medir({ base, pages, runs, local, serie }) {
  const key = local ? null : await obterChave();
  const modo = key ? 'google' : serie ? 'serie' : 'paralelo';
  const k = telaErr;
  console.error(`\n  ${k('b', 'seriespeed')} ${k(CINZA, '·')} ${k('c', base.host)} ${k(CINZA, `· ${MODOS[modo]} · ${runs} execução(ões) por página e dispositivo`)}\n`);
  const linha = (pi, si) => pi * STS.length + si;
  const prog = progresso(pages.flatMap(p => STS.map(([, t]) => ({ rot: `${p.nome} · ${t}`, feito: 0, total: runs }))));

  const medirPagina = modo === 'google'
    ? (p, pi) => medirGoogle(p, pi, runs, key, prog, linha)
    : (p, pi) => medirLocal(p, pi, runs, prog, linha);
  // a home sempre primeiro, depois categoria e produto, uma página por vez. No Google, mobile e desktop da mesma
  // página rodam juntos. No local, paralelo derruba a nota mobile por disputa de CPU (cada Chrome mede mobile e
  // desktop em sequência), então só as páginas rodam em paralelo, e --serie mede uma por vez.
  await medirPagina(pages[0], 0);
  const resto = pages.slice(1);
  if (modo !== 'paralelo') for (const [i, p] of resto.entries()) await medirPagina(p, i + 1);
  else await Promise.all(resto.map((p, i) => medirPagina(p, i + 1)));
  prog.fim();

  const id = proximoId();
  const data = new Date().toLocaleDateString('pt-BR');
  const r = { id, host: base.host, data, runs, modo, pages };
  const nome = `${id}-${base.host}-${data.replace(/\//g, '-')}`;

  const txtRodada = k => {
    let t = `${k('b', `PageSpeed #${id} — ${base.host} — ${data}`)}\n${k(CINZA, `(${MODOS[modo]} · mediana de ${runs} execução(ões) por página)`)}\n`;
    for (const p of pages) {
      t += `\n${k('b', p.nome)} — ${k('c', p.url)}\n`;
      for (const [st, rot] of STS) t += `  ${rot}: ` + linhas(p[st], null, k);
      if (modo === 'google') t += `  ${k(CINZA, 'Relatório:')} https://pagespeed.web.dev/analysis?url=${encodeURIComponent(p.url)}\n`;
    }
    return t;
  };
  writeFileSync(join(HIST, nome + '.json'), JSON.stringify(r, null, 2));
  writeFileSync(join(HIST, nome + '.txt'), txtRodada(semCor));
  console.log(txtRodada(tela));
  const png = join(IMG, nome + '.png');
  foto(html(`PageSpeed · ${r.host}`, `#${id} · ${MODOS[modo]} · mediana de ${runs} execução(ões) por página`, data,
    pages.map(p => ({ ...p, a: null }))), pages, png);
  console.log(`${tela(VERDE, `✓ Salvo como #${id}`)}\n  ${tela(CINZA, 'texto:')}  ${join(HIST, nome + '.txt')}\n  ${tela(CINZA, 'imagem:')} ${png}`);
  return r;
}
