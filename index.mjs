#!/usr/bin/env node
// seriespeed <loja> [-c categoria] [-p produto] [--runs=3] [--local] [--serie]
// seriespeed --compare 0001 0002   |   seriespeed --compare 0005 (com a anterior da mesma loja)
// seriespeed <loja> ... --compare      (mede e compara com a última rodada da mesma loja)
// Padrão: API do PageSpeed Insights (servidores do Google, com dados de usuários reais), chave API_KEY no .env do app.
// --local: Lighthouse na própria máquina, sem chave (--serie mede uma página por vez).
// Histórico (.json/.txt) em <pasta do app>/historico; imagens em Downloads/seriespeed.
import * as chromeLauncher from 'chrome-launcher';
import { execFileSync, fork } from 'node:child_process';
import { writeFileSync, readFileSync, readdirSync, mkdtempSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const HIST = fileURLToPath(new URL('./historico/', import.meta.url));
const ENV = fileURLToPath(new URL('./.env', import.meta.url));
const IMG = join(homedir(), 'Downloads', 'seriespeed');
mkdirSync(HIST, { recursive: true });
mkdirSync(IMG, { recursive: true });

const CATS = [['performance', 'Performance'], ['accessibility', 'Acessibilidade'], ['best-practices', 'Boas práticas'], ['seo', 'SEO']];
// limites "bom"/"ruim" do Core Web Vitals / Lighthouse
const METRICS = [
  ['largest-contentful-paint', 'LCP', 2500, 4000],
  ['first-contentful-paint', 'FCP', 1800, 3000],
  ['total-blocking-time', 'TBT', 200, 600],
  ['cumulative-layout-shift', 'CLS', 0.1, 0.25],
  ['speed-index', 'SI', 3400, 5800],
];
// dados de usuários reais (CrUX, últimos 28 dias): [chave na API, id interno, rótulo]
const CAMPO = [
  ['LARGEST_CONTENTFUL_PAINT_MS', 'largest-contentful-paint', 'LCP'],
  ['INTERACTION_TO_NEXT_PAINT', 'interaction-to-next-paint', 'INP'],
  ['CUMULATIVE_LAYOUT_SHIFT_SCORE', 'cumulative-layout-shift', 'CLS'],
  ['FIRST_CONTENTFUL_PAINT_MS', 'first-contentful-paint', 'FCP'],
  ['EXPERIMENTAL_TIME_TO_FIRST_BYTE', 'time-to-first-byte', 'TTFB'],
];
const STS = [['mobile', 'Mobile'], ['desktop', 'Desktop']];
const MODOS = { google: 'Google PageSpeed', serie: 'Lighthouse local, em série', paralelo: 'Lighthouse local, em paralelo' };
const KEY_URL = 'https://developers.google.com/speed/docs/insights/v5/get-started';
const fmt = (id, v) => id.includes('layout-shift') ? v.toFixed(3) : Math.abs(v) >= 1000 ? (v / 1000).toFixed(1) + 's' : Math.round(v) + 'ms';
const cor = s => s >= 90 ? '#0c9b4a' : s >= 50 ? '#e8890c' : '#e0322b';
const corM = (v, bom, ruim) => v <= bom ? '#0c9b4a' : v <= ruim ? '#e8890c' : '#e0322b';
const corC = { FAST: '#0c9b4a', AVERAGE: '#e8890c', SLOW: '#e0322b' };
const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const pad = id => String(+id).padStart(4, '0');
const VERDE = '#0c9b4a', VERM = '#e0322b', CINZA = '#888';

// ---------- terminal: cores ANSI (as mesmas da imagem) e barras de progresso ----------
const ANSI = { '#0c9b4a': 32, '#e8890c': 33, '#e0322b': 31, '#888': 90, b: 1, c: 36 };
const pinta = on => (c, s) => on && ANSI[c] ? `\x1b[${ANSI[c]}m${s}\x1b[0m` : String(s);
const semCor = pinta(false);
const tela = pinta(!!process.stdout.isTTY && !process.env.NO_COLOR);
const telaErr = pinta(!!process.stderr.isTTY && !process.env.NO_COLOR);

// uma linha por página/dispositivo; redesenha no lugar se for terminal, senão imprime cada passo
function progresso(linhas) {
  const tty = !!process.stderr.isTTY, k = telaErr, ini = Date.now(), SP = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏';
  let altura = 0, quadro = 0;
  const larg = Math.max(...linhas.map(l => l.rot.length));
  const desenha = () => {
    quadro++;
    let out = altura ? `\x1b[${altura}A` : '';
    for (const l of linhas) {
      const ch = Math.round(24 * l.feito / l.total), pronto = l.feito >= l.total;
      const ico = pronto ? (l.erro ? k(VERM, '✗') : k(VERDE, '✓')) : k('c', SP[quadro % SP.length]);
      out += `\x1b[2K  ${ico} ${l.rot.padEnd(larg)}  ${k(pronto && l.erro ? VERM : pronto ? VERDE : 'c', '█'.repeat(ch))}${k(CINZA, '░'.repeat(24 - ch))} ${l.feito}/${l.total}\n`;
    }
    const s = Math.round((Date.now() - ini) / 1000);
    out += `\x1b[2K  ${k(CINZA, `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} decorridos`)}\n`;
    altura = linhas.length + 1;
    process.stderr.write(out);
  };
  const timer = tty && setInterval(desenha, 100);
  if (tty) desenha();
  return {
    passo(i, erro) {
      const l = linhas[i];
      l.feito++; if (erro) l.erro = true;
      if (!tty) process.stderr.write(`${l.rot} ${l.feito}/${l.total}${erro ? ' (erro)' : ''}\n`);
    },
    fim() { if (timer) { clearInterval(timer); desenha(); } process.stderr.write('\n'); },
  };
}

// deltas: nota maior é melhor; métrica menor é melhor
const dNota = (a, b) => { const d = b - a; return { t: d ? (d > 0 ? '+' : '') + d : '=', c: d > 0 ? VERDE : d < 0 ? VERM : CINZA }; };
const dMet = (id, a, b) => {
  const d = b - a, zero = id.includes('layout-shift') ? Math.abs(d) < 0.0005 : Math.abs(d) < 0.5;
  return { t: zero ? '=' : (d > 0 ? '+' : '−') + fmt(id, Math.abs(d)), c: zero ? CINZA : d < 0 ? VERDE : VERM };
};

// resumo de um relatório Lighthouse (local ou da API); mediana pela nota de performance, execução inteira
function resumo(rs, erro) {
  const l = rs.sort((a, b) => a.lhr.categories.performance.score - b.lhr.categories.performance.score)[Math.floor((rs.length - 1) / 2)];
  if (!l) return { erro };
  const s = {
    notas: Object.fromEntries(CATS.map(([k]) => [k, Math.round(l.lhr.categories[k].score * 100)])),
    metricas: Object.fromEntries(METRICS.map(([id]) => [id, l.lhr.audits[id].numericValue])),
  };
  const le = l.campo;
  if (le?.metrics) {
    const m = {};
    for (const [k, id] of CAMPO) if (le.metrics[k]) m[id] = { v: k.includes('LAYOUT') ? le.metrics[k].percentile / 100 : le.metrics[k].percentile, c: le.metrics[k].category };
    // Core Web Vitals aprovado = LCP, INP e CLS "bons" no percentil 75
    const cwv = ['largest-contentful-paint', 'interaction-to-next-paint', 'cumulative-layout-shift'].filter(id => m[id]);
    s.campo = { metricas: m, origem: !!le.origin_fallback, aprovado: cwv.length > 0 && cwv.every(id => m[id].c === 'FAST') };
  }
  return s;
}

const args = process.argv.slice(2);
const ci = args.indexOf('--compare');
// números logo depois de --compare são ids de rodada
const ids = [];
if (ci >= 0) for (const a of args.slice(ci + 1)) { if (/^\d+$/.test(a)) ids.push(a); else break; }
const iFlag = f => args.indexOf(f);
const fora = new Set([...['-c', '-p'].map(iFlag).filter(i => i >= 0).map(i => i + 1), ...ids.map((_, k) => ci + 1 + k)]);
const pos = args.filter((a, i) => !a.startsWith('-') && !fora.has(i));

if (args[0] === '--worker') await worker(JSON.parse(args[1]));
else if (ci < 0) await medir();
else if (pos.length) {
  // mede agora e compara com a rodada informada ou, sem número, com a última da mesma loja
  const B = await medir();
  const A = ids[0] ? carregar(ids[0]) : anterior(B.host, +B.id);
  if (A) compare(A, B);
  else console.log(tela(CINZA, `\nPrimeira rodada de ${B.host} no histórico: nada pra comparar ainda.`));
} else if (ids.length >= 2) compare(carregar(ids[0]), carregar(ids[1]));
else if (ids.length === 1) {
  const B = carregar(ids[0]), A = anterior(B.host, +B.id);
  if (!A) { console.error(`Não há rodada de ${B.host} antes da #${B.id} pra comparar.`); process.exit(1); }
  compare(A, B);
} else {
  console.error('Uso: seriespeed --compare 0001 0002 | seriespeed --compare 0005 | seriespeed <loja> [-c ...] [-p ...] --compare');
  process.exit(1);
}

// ---------- chave da API ----------
function lerChave() {
  if (process.env.API_KEY) return process.env.API_KEY;
  try { return readFileSync(ENV, 'utf8').match(/^\s*API_KEY\s*=\s*["']?([^"'\s#]+)/m)?.[1]; } catch { }
}

async function obterChave() {
  const k = lerChave();
  if (k) return k;
  console.error(telaErr("#e8890c", `\n! Nenhuma chave da API do Google encontrada (API_KEY em ${ENV}).`) + "\n" +
    `Crie uma grátis em: ${KEY_URL}  (botão "Get a Key")\n` +
    `Ou no console: console.cloud.google.com → APIs e serviços → ative "PageSpeed Insights API" → Credenciais → Chave de API.\n`);
  if (!process.stdin.isTTY) { console.error('Terminal não interativo: seguindo com Lighthouse local.\n'); return null; }
  const rl = createInterface({ input: process.stdin, output: process.stderr });
  const linhas = rl[Symbol.asyncIterator](); // guarda linhas que chegam antes da pergunta (colar várias de uma vez)
  try {
    for (;;) {
      process.stderr.write('Cole a chave aqui e dê Enter (ou só Enter pra rodar local, sem Google): ');
      const { value, done } = await linhas.next();
      const v = (value ?? '').trim();
      if (done || !v) return null;
      if (!/^AIza[\w-]{30,}$/.test(v)) { console.error('Isso não parece uma chave do Google (começa com "AIza"). Tente de novo.'); continue; }
      const atual = existsSync(ENV) ? readFileSync(ENV, 'utf8') : '';
      writeFileSync(ENV, (atual && !atual.endsWith('\n') ? atual + '\n' : atual) + `API_KEY=${v}\n`);
      console.error(`Chave salva em ${ENV}. Nas próximas vezes ela é usada direto.\n`);
      return v;
    }
  } finally { rl.close(); }
}

async function psi(url, strategy, key) {
  const q = new URLSearchParams({ url, strategy, key });
  CATS.forEach(([c]) => q.append('category', c));
  for (let t = 0; ; t++) {
    const r = await fetch('https://pagespeedonline.googleapis.com/pagespeedonline/v5/runPagespeed?' + q, { signal: AbortSignal.timeout(180000) });
    const j = await r.json().catch(() => ({}));
    if (r.ok) return { lhr: j.lighthouseResult, campo: j.loadingExperience };
    const msg = j.error?.message || `HTTP ${r.status}`;
    if (/API key not valid|API_KEY_INVALID/i.test(msg)) throw new Error(`chave inválida. Corrija ou apague o API_KEY em ${ENV}`);
    // limite por minuto ou instabilidade do Google: espera e tenta de novo (até 3 vezes)
    if (t >= 2 || (r.status !== 429 && r.status < 500) || /per day/i.test(msg)) throw new Error(msg);
    await new Promise(ok => setTimeout(ok, 15000 * (t + 1)));
  }
}

// ---------- worker local: mede 1 página (mobile + desktop) e manda o resumo pro processo principal ----------
async function worker({ nome, url, runs }) {
  const { default: lighthouse } = await import('lighthouse');
  const { default: desktopConfig } = await import('lighthouse/core/config/desktop-config.js');
  const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new'] });
  const out = {};
  try {
    for (const [st] of STS) {
      const rs = [];
      let erro;
      for (let i = 0; i < runs; i++) {
        let falhou = false;
        try {
          const r = await lighthouse(url, { port: chrome.port, logLevel: 'error', onlyCategories: CATS.map(c => c[0]) },
            st === 'desktop' ? desktopConfig : undefined);
          if (r?.lhr.runtimeError) throw new Error(r.lhr.runtimeError.message);
          rs.push({ lhr: r.lhr });
        } catch (e) { erro = e.message; falhou = true; }
        process.send({ passo: st, erro: falhou });
      }
      out[st] = resumo(rs, erro);
    }
  } finally { await chrome.kill(); }
  await new Promise(ok => process.send({ fim: out }, ok));
}

// ---------- rodada ----------
async function medir() {
  const runs = +(args.find(a => a.startsWith('--runs='))?.split('=')[1] ?? 3);
  // -c <categoria> e -p <produto>; ainda aceita os dois como 2º e 3º argumento soltos
  const val = f => iFlag(f) >= 0 ? args[iFlag(f) + 1] : undefined;
  const cat = val('-c') ?? pos[1], prod = val('-p') ?? pos[2];
  if (!pos.length || !(runs >= 1) || [cat, prod].some(v => v?.startsWith('-')) || (iFlag('-c') >= 0 && !cat) || (iFlag('-p') >= 0 && !prod)) {
    console.error('Uso: seriespeed <loja> [-c categoria] [-p produto] [--runs=3] [--local] [--serie]\n' +
      '     seriespeed --compare 0001 0002   (ou --compare 0005, ou <loja> ... --compare)\n' +
      'Ex.: seriespeed www.loja.com.br -c feminino -p vestido-floral/p');
    process.exit(1);
  }
  // loja aceita com ou sem https; categoria/produto aceitam URL completa ou caminho
  const base = new URL(/^https?:\/\//.test(pos[0]) ? pos[0] : 'https://' + pos[0]);
  const pages = [['Home', base.href], ['Categoria', cat], ['Produto', prod]]
    .filter(([, a]) => a).map(([nome, a]) => ({ nome, url: new URL(a, base).href }));

  const key = args.includes('--local') ? null : await obterChave();
  const modo = key ? 'google' : args.includes('--serie') ? 'serie' : 'paralelo';
  const k = telaErr;
  console.error(`\n  ${k('b', 'seriespeed')} ${k(CINZA, '·')} ${k('c', base.host)} ${k(CINZA, `· ${MODOS[modo]} · ${runs} execução(ões) por página e dispositivo`)}\n`);
  const linha = (pi, si) => pi * STS.length + si;
  const prog = progresso(pages.flatMap(p => STS.map(([, t]) => ({ rot: `${p.nome} · ${t}`, feito: 0, total: runs }))));

  if (modo === 'google') {
    // roda nos servidores do Google: todas as páginas/dispositivos em paralelo não distorcem a nota
    await Promise.all(pages.flatMap((p, pi) => STS.map(async ([st], si) => {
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
    })));
  } else {
    // 1 processo (e 1 Chrome) por página: o Lighthouse não roda 2 análises no mesmo processo.
    // Paralelo é mais rápido, mas a disputa de CPU derruba a nota mobile; --serie mede uma página por vez.
    const medirPagina = (p, pi) => new Promise(ok => {
      const w = fork(fileURLToPath(import.meta.url), ['--worker', JSON.stringify({ ...p, runs })], { stdio: ['ignore', 'ignore', 'pipe', 'ipc'] });
      let errTxt = ''; // stderr do worker não vai pra tela (estragaria as barras); guarda pra mensagem de erro
      w.stderr.on('data', d => errTxt = (errTxt + d).slice(-2000));
      w.on('message', m => {
        if (m.passo) prog.passo(linha(pi, STS.findIndex(([st]) => st === m.passo)), m.erro);
        if (m.fim) Object.assign(p, m.fim);
      });
      w.on('exit', () => {
        const ultima = errTxt.trim().split('\n').pop();
        for (const [st] of STS) p[st] ??= { erro: 'o processo de medição parou antes de terminar' + (ultima ? `: ${ultima}` : '') };
        ok();
      });
    });
    if (modo === 'serie') for (const [pi, p] of pages.entries()) await medirPagina(p, pi);
    else await Promise.all(pages.map(medirPagina));
  }
  prog.fim();

  const ids = readdirSync(HIST).map(f => +f.slice(0, 4)).filter(Boolean);
  const id = pad(Math.max(0, ...ids) + 1);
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

// notas + métricas (+ usuários reais) de uma página/dispositivo; com `a`, mostra antes → depois
function linhas(s, a, k) {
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

// ---------- comparação ----------
function carregar(id) {
  const f = id && readdirSync(HIST).find(f => f.startsWith(pad(id) + '-') && f.endsWith('.json'));
  if (!f) { console.error(`Rodada ${id ?? '?'} não encontrada em ${HIST}`); process.exit(1); }
  return JSON.parse(readFileSync(join(HIST, f), 'utf8'));
}

// última rodada da mesma loja com número menor que `antes`
function anterior(host, antes) {
  return readdirSync(HIST).filter(f => /^\d{4}-.*\.json$/.test(f) && +f.slice(0, 4) < antes).sort().reverse()
    .map(f => JSON.parse(readFileSync(join(HIST, f), 'utf8'))).find(r => r.host === host);
}

function compare(A, B) {
  const mA = A.modo ?? 'paralelo', mB = B.modo ?? 'paralelo';
  const aviso = (A.host !== B.host ? `\n(atenção: lojas diferentes — ${A.host} x ${B.host})` : '') +
    (mA !== mB ? `\n(atenção: modos diferentes — ${MODOS[mA]} x ${MODOS[mB]}; as notas não são diretamente comparáveis)` : '');
  const pages = B.pages.map(p => ({ ...p, a: A.pages.find(x => x.nome === p.nome) }));
  const txtCompare = k => {
    let t = `${k('b', `Comparação PageSpeed #${A.id} (${A.data}) → #${B.id} (${B.data}) — ${B.host}`)}${k('#e8890c', aviso)}\n`;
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

// ---------- imagem ----------
function temCampo(pages) { return pages.some(p => STS.some(([st]) => p[st]?.campo)); }

// p.a = mesma página na rodada anterior (modo compare) ou null
function html(titulo, sub, data, pages) {
  const badge = d => d ? `<i style="color:${d.c}">${esc(d.t)}</i>` : '';
  const campo = (s, a) => !temCampo(pages) || s.erro ? '' : !s.campo ? `<div class="cp"><span class="cpt">Usuários reais: sem dados (pouco tráfego no Chrome)</span></div>` :
    `<div class="cp"><span class="cpt">Usuários reais · 28 dias${s.campo.origem ? ' · site todo' : ''}<b style="background:${s.campo.aprovado ? VERDE : VERM}">${s.campo.aprovado ? 'Aprovado' : 'Reprovado'}</b></span>
     <div class="ms">${CAMPO.filter(([, id]) => s.campo.metricas[id]).map(([, id, t]) => { const m = s.campo.metricas[id], av = a?.campo?.metricas[id]?.v;
      return `<div><span>${t}</span><b style="color:${corC[m.c] ?? '#111'}">${fmt(id, m.v)}</b>${badge(av !== undefined && dMet(id, av, m.v))}</div>`; }).join('')}</div></div>`;
  const bloco = (s, a, t) => `<div class="col"><h3>${t}</h3>${s.erro ? `<p class="err">Erro: ${esc(s.erro)}</p>` :
    `<div class="gs">${CATS.map(([k, t]) => { const v = s.notas[k];
      return `<div class="g"><div class="r" style="--p:${v};--c:${cor(v)}"><b>${v}</b></div><span>${t}</span>${badge(a && !a.erro && dNota(a.notas[k], v))}</div>`; }).join('')}</div>
     <div class="ms">${METRICS.map(([id, t, bom, ruim]) => { const v = s.metricas[id];
      return `<div><span>${t}</span><b style="color:${corM(v, bom, ruim)}">${fmt(id, v)}</b>${badge(a && !a.erro && dMet(id, a.metricas[id], v))}</div>`; }).join('')}</div>
     ${campo(s, a && !a.erro ? a : null)}`}</div>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}body{width:1200px;font:16px/1.4 "Segoe UI",system-ui,sans-serif;color:#111;background:#f4f4f2}
header{background:#111;color:#fff;padding:32px 48px;height:120px;display:flex;justify-content:space-between;align-items:flex-end}
header h1{font-size:36px;line-height:1.05}header p{opacity:.7}
section{background:#fff;margin:24px 48px 0;padding:24px 32px;height:${altSecao(pages)}px;border-radius:12px}
h2{font-size:22px}h2 small{font-size:14px;color:#777;font-weight:400;margin-left:10px}
.cols{display:flex;gap:32px;margin-top:16px}.col{flex:1}.col+.col{border-left:1px solid #eee;padding-left:32px}
h3{font-size:14px;color:#777;font-weight:600;margin-bottom:12px}
.gs{display:flex;justify-content:space-between}.g{text-align:center;width:110px;font-size:13px;color:#444}
.r{width:76px;height:76px;margin:0 auto 6px;border-radius:50%;display:grid;place-items:center;background:conic-gradient(var(--c) calc(var(--p)*1%),#e8e8e8 0)}
.r b{width:62px;height:62px;border-radius:50%;background:#fff;display:grid;place-items:center;font-size:22px}
.ms{display:flex;justify-content:space-between;margin-top:18px;padding-top:14px;border-top:1px solid #eee}
.ms div{text-align:center}.ms span{display:block;font-size:12px;color:#777}.ms b{font-size:18px}
.cp{margin-top:16px;background:#f6f6f4;border-radius:8px;padding:10px 14px}.cp .ms{margin-top:6px;padding-top:0;border:0}
.cpt{font-size:13px;font-weight:600;color:#555;display:flex;align-items:center;gap:8px}
.cpt b{color:#fff;font-size:12px;padding:2px 8px;border-radius:10px}
i{display:block;font-style:normal;font-weight:700;font-size:14px}
.err{color:#e0322b}
</style></head><body>
<header><div><h1>${esc(titulo)}</h1><p>${esc(sub)}</p></div><p>${esc(data)}</p></header>
${pages.map(p => `<section><h2>${p.nome}<small>${esc(p.url)}</small></h2><div class="cols">${STS.map(([st, t]) => bloco(p[st], p.a?.[st], t)).join('')}</div></section>`).join('')}
</body></html>`;
}

function altSecao(pages) { return temCampo(pages) ? 412 : 330; }

function foto(doc, pages, png) {
  const H = 150 + pages.length * (altSecao(pages) + 24);
  const tmp = mkdtempSync(join(tmpdir(), 'seriespeed-'));
  const htmlPath = join(tmp, 'r.html');
  writeFileSync(htmlPath, doc);
  const chromePath = process.env.CHROME_PATH || chromeLauncher.Launcher.getInstallations()[0];
  // user-data-dir próprio: senão no Windows o Chrome aberto do usuário "engole" a chamada
  execFileSync(chromePath, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=2',
    `--user-data-dir=${join(tmp, 'p')}`, `--screenshot=${png}`, `--window-size=1200,${H}`, pathToFileURL(htmlPath).href], { stdio: 'ignore' });
  rmSync(tmp, { recursive: true, force: true });
}
