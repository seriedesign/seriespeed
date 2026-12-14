import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HIST, IMG, STS, MODOS, VERDE, AMBAR, CINZA } from './constantes.mjs';
import { linhas } from './formato.mjs';
import { html, foto } from './imagem.mjs';
import { tela, semCor } from './terminal.mjs';

export function comparar(A, B) {
  const mA = A.modo ?? 'paralelo', mB = B.modo ?? 'paralelo';
  const aviso = (A.host !== B.host ? `\n(atenção: lojas diferentes — ${A.host} x ${B.host})` : '') +
    (mA !== mB ? `\n(atenção: modos diferentes — ${MODOS[mA]} x ${MODOS[mB]}; as notas não são diretamente comparáveis)` : '');
  const pages = B.pages.map(p => ({ ...p, a: A.pages.find(x => x.nome === p.nome) }));
  const txtCompare = k => {
    let t = `${k('b', `Comparação PageSpeed #${A.id} (${A.data}) → #${B.id} (${B.data}) — ${B.host}`)}${k(AMBAR, aviso)}\n`;
    for (const p of pages) {
      t += `\n${k('b', p.nome)} — ${k('c', p.url)}${p.a && p.a.url !== p.url ? k(CINZA, `  (antes: ${p.a.url})`) : ''}\n`;
      for (const [st, rot] of STS) {
        const a = p.a?.[st], b = p[st];
        t += `  ${rot}: ` + (b.erro || !a || a.erro
          ? k(CINZA, `sem comparação (${b.erro || a?.erro || 'página não medida na #' + A.id})`) + '\n'
          : linhas(b, a, k));
      }
    }
    return t;
  };
  const nomeTxt = join(HIST, `compare-${A.id}-${B.id}.txt`);
  writeFileSync(nomeTxt, txtCompare(semCor));
  const png = join(IMG, `compare-${A.id}-${B.id}.png`);
  console.log(txtCompare(tela));
  foto(html(`#${A.id} → #${B.id} · ${B.host}`, `Comparação · ${A.data} → ${B.data}${aviso.replace(/\n/g, ' ')}`, '', pages), pages, png);
  console.log(`${tela(VERDE, '✓ Comparação salva')}\n  ${tela(CINZA, 'texto:')}  ${nomeTxt}\n  ${tela(CINZA, 'imagem:')} ${png}`);
}
