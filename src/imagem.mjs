import * as chromeLauncher from 'chrome-launcher';
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CATS, METRICS, CAMPO, STS, VERDE, VERM } from './constantes.mjs';
import { fmt, cor, corM, corC, esc, dNota, dMet } from './formato.mjs';

function temCampo(pages) { return pages.some(p => STS.some(([st]) => p[st]?.campo)); }

// p.a = mesma página na rodada anterior (modo compare) ou null
export function html(titulo, sub, data, pages) {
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

export function foto(doc, pages, png) {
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
