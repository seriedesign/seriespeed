import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HIST, IMG, STS, MODOS, VERDE, VERM, CINZA } from './constantes.mjs';
import { obterChave } from './chave.mjs';
import { linhas } from './formato.mjs';
import { proximoId } from './historico.mjs';
import { html, foto } from './imagem.mjs';
import { medirLocal } from './medir-local.mjs';
import { medirGoogle } from './medir-google.mjs';
import { confirmar, progresso, semCor, tela, telaErr } from './terminal.mjs';

export async function medir({ base, pages, runs, local, serie }) {
  const key = local ? null : await obterChave();
  const modo = key ? 'google' : serie ? 'serie' : 'paralelo';
  const k = telaErr;
  console.error(`\n  ${k('b', 'seriespeed')} ${k(CINZA, '·')} ${k('c', base.host)} ${k(CINZA, `· ${MODOS[modo]} · ${runs} execução(ões) por página e dispositivo`)}\n`);
  // tarefas: [{ p, pi, sts }] — quais dispositivos de cada página medir (na 1ª vez, todos)
  const rodar = async tarefas => {
    const idx = new Map(), ls = [];
    for (const { p, pi, sts } of tarefas) for (const st of sts) {
      idx.set(`${pi}:${st}`, ls.length);
      ls.push({ rot: `${p.nome} · ${STS.find(([s]) => s === st)[1]}`, feito: 0, total: runs });
      delete p[st];
    }
    const linha = (pi, st) => idx.get(`${pi}:${st}`);
    const prog = progresso(ls);
    const um = ({ p, pi, sts }) => modo === 'google'
      ? medirGoogle(p, pi, sts, runs, key, prog, linha)
      : medirLocal(p, pi, sts, runs, prog, linha);
    // a home sempre primeiro, depois categoria e produto, uma página por vez. No Google, mobile e desktop da mesma
    // página rodam juntos. No local, paralelo derruba a nota mobile por disputa de CPU (cada Chrome mede mobile e
    // desktop em sequência), então só as páginas rodam em paralelo, e --serie mede uma por vez.
    const [primeira, ...resto] = tarefas;
    await um(primeira);
    if (modo !== 'paralelo') for (const t of resto) await um(t);
    else await Promise.all(resto.map(um));
    prog.fim();
  };
  const todos = STS.map(([st]) => st);
  await rodar(pages.map((p, pi) => ({ p, pi, sts: todos })));

  // antes de salvar: se algo falhou, oferece tentar de novo só o que falhou
  for (;;) {
    const falhas = pages.map((p, pi) => ({ p, pi, sts: todos.filter(st => p[st].erro) })).filter(t => t.sts.length);
    if (!falhas.length) break;
    const nomes = falhas.flatMap(t => t.sts.map(st => `${t.p.nome} · ${STS.find(([s]) => s === st)[1]}`));
    console.error(telaErr(VERM, `✗ ${nomes.length} falharam: ${nomes.join(', ')}`));
    if (!await confirmar('Tentar de novo as que falharam? [Y/n] (n = finalizar e gerar a imagem): ')) break;
    console.error();
    await rodar(falhas);
  }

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
