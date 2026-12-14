import { ErroUso } from './erro.mjs';
import { lerSettings } from './settings.mjs';

export { ErroUso };

export const USO = 'Uso: seriespeed <loja> [-c categoria] [-p produto] [--runs=3] [--local] [--serie]\n' +
  '     seriespeed --compare 0001 0002   (ou --compare 0005, ou <loja> ... --compare)\n' +
  '     seriespeed --config   (mostra/cria settings.json com os valores padrão)\n' +
  'Ex.: seriespeed www.loja.com.br -c feminino -p vestido-floral/p';

const semWww = h => h.replace(/^www\./, '');

// loja aceita com ou sem https; categoria/produto aceitam URL completa ou caminho (da mesma loja)
function resolverPaginas(pos, cat, prod) {
  let base;
  try { base = new URL(/^https?:\/\//i.test(pos[0]) ? pos[0] : 'https://' + pos[0]); } catch { }
  if (!base || !['http:', 'https:'].includes(base.protocol) || !(base.hostname.includes('.') || base.hostname === 'localhost'))
    throw new ErroUso(`Loja inválida: "${pos[0]}". Use algo como www.loja.com.br`);
  const pages = [['Home', base.href], ['Categoria', cat], ['Produto', prod]].filter(([, a]) => a).map(([nome, a]) => {
    let u;
    try { u = new URL(a, base); } catch { throw new ErroUso(`${nome} inválida: "${a}"`); }
    if (!['http:', 'https:'].includes(u.protocol) || semWww(u.host) !== semWww(base.host))
      throw new ErroUso(`${nome} "${a}" não é da loja ${base.host}`);
    return { nome, url: u.href };
  });
  return { base, pages };
}

export function lerArgs(argv) {
  if (argv[0] === '--worker') return { worker: JSON.parse(argv[1]) };
  if (argv[0] === '--config') return { config: true };
  const cfg = lerSettings();
  const o = { runs: cfg.runs, ids: [], pos: [], compare: false, local: cfg.local, serie: cfg.serie };
  const vistos = new Set();
  const unico = f => { if (vistos.has(f)) throw new ErroUso(`${f} informado mais de uma vez`); vistos.add(f); };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--compare') {
      unico(a); o.compare = true;
      while (/^\d+$/.test(argv[i + 1] ?? '')) o.ids.push(argv[++i]); // números logo depois são ids de rodada
    } else if (a === '--local' || a === '--serie') { unico(a); o[a.slice(2)] = true; }
    else if (a === '--no-local' || a === '--no-serie') { unico(a); o[a.slice(5)] = false; }
    else if (a.startsWith('--runs=')) {
      unico('--runs');
      const v = a.slice(7);
      if (!/^\d+$/.test(v) || +v < 1 || +v > cfg.maxRuns) throw new ErroUso(`--runs deve ser um inteiro de 1 a ${cfg.maxRuns} (recebi "${v}")`);
      o.runs = +v;
    } else if (a === '-c' || a === '-p') {
      unico(a);
      const v = argv[++i];
      if (!v || v.startsWith('-')) throw new ErroUso(`${a} precisa de um valor`);
      o[a === '-c' ? 'cat' : 'prod'] = v;
    } else if (a.startsWith('-')) throw new ErroUso(`Opção desconhecida: ${a}${a === '--runs' ? ' (use --runs=3)' : ''}`);
    else o.pos.push(a);
  }
  if (o.pos.length > 3) throw new ErroUso(`Argumentos demais: ${o.pos.slice(3).join(' ')}`);
  if (o.pos[1] && o.cat || o.pos[2] && o.prod) throw new ErroUso('Categoria/produto informados duas vezes (solto e com -c/-p)');
  o.cat ??= o.pos[1]; o.prod ??= o.pos[2];
  if (o.ids.length > 2) throw new ErroUso('--compare aceita no máximo 2 rodadas');
  if (o.compare && o.pos.length && o.ids.length > 1) throw new ErroUso('Com <loja>, --compare aceita no máximo 1 rodada');
  if (!o.pos.length && !o.compare) throw new ErroUso('Informe a loja ou use --compare');
  if (!o.pos.length && !o.ids.length) throw new ErroUso('--compare sem loja precisa de pelo menos 1 número de rodada');
  if (!o.pos.length && (o.cat || o.prod || ['--runs', '--local', '--serie', '--no-local', '--no-serie'].some(f => vistos.has(f)))) throw new ErroUso('Opções de medição precisam da loja');
  if (o.pos.length) Object.assign(o, resolverPaginas(o.pos, o.cat, o.prod));
  return o;
}
