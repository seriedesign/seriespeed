// cores ANSI (as mesmas da imagem) e barras de progresso
import { createInterface } from 'node:readline';
import { VERDE, AMBAR, VERM, CINZA } from './constantes.mjs';

const ANSI = { [VERDE]: 32, [AMBAR]: 33, [VERM]: 31, [CINZA]: 90, b: 1, c: 36 };
const pinta = on => (c, s) => on && ANSI[c] ? `\x1b[${ANSI[c]}m${s}\x1b[0m` : String(s);
export const semCor = pinta(false);
export const tela = pinta(!!process.stdout.isTTY && !process.env.NO_COLOR);
export const telaErr = pinta(!!process.stderr.isTTY && !process.env.NO_COLOR);

// uma linha por página/dispositivo; redesenha no lugar se for terminal, senão imprime cada passo
export function progresso(linhas) {
  const tty = !!process.stderr.isTTY, k = telaErr, ini = Date.now(), SP = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
  let altura = 0, quadro = 0;
  const larg = Math.max(...linhas.map(l => l.rot.length));
  const desenha = () => {
    quadro++;
    let out = altura ? `\x1b[${altura}A` : '';
    for (const l of linhas) {
      const ch = Math.round(24 * l.feito / l.total), pronto = l.feito >= l.total, espera = !pronto && !l.ativo;
      const ico = pronto ? (l.erro ? k(VERM, '✗') : k(VERDE, '✓')) : espera ? k(CINZA, '·') : k('c', SP[quadro % SP.length]);
      out += `\x1b[2K  ${ico} ${l.rot.padEnd(larg)}  ${k(pronto && l.erro ? VERM : pronto ? VERDE : 'c', '█'.repeat(ch))}${k(CINZA, '░'.repeat(24 - ch))} ${espera ? k(CINZA, 'aguardando') : `${l.feito}/${l.total}`}\n`;
    }
    const s = Math.round((Date.now() - ini) / 1000);
    out += `\x1b[2K  ${k(CINZA, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} decorridos`)}\n`;
    altura = linhas.length + 1;
    process.stderr.write(out);
  };
  const timer = tty && setInterval(desenha, 100);
  if (tty) desenha();
  return {
    inicio(i) { linhas[i].ativo = true; }, // sai de "aguardando" e começa a girar
    passo(i, erro) {
      const l = linhas[i];
      l.feito++; if (erro) l.erro = true;
      if (!tty) process.stderr.write(`${l.rot} ${l.feito}/${l.total}${erro ? ' (erro)' : ''}\n`);
    },
    fim() { if (timer) { clearInterval(timer); desenha(); } process.stderr.write('\n'); },
  };
}

// pergunta Y/n no terminal (Enter = sim); sem terminal interativo ou com a entrada fechada, responde não
export async function confirmar(pergunta) {
  if (!process.stdin.isTTY) return false;
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  try {
    const r = await new Promise(ok => { rl.once('close', () => ok('n')); rl.question(pergunta, ok); });
    return !/^(n|no|nao|não)$/i.test(r.trim());
  } finally { rl.close(); }
}
