#!/usr/bin/env node
// seriespeed <loja> [-c categoria] [-p produto] [--runs=3] [--local] [--serie]
// seriespeed --compare 0001 0002   |   seriespeed --compare 0005 (com a anterior da mesma loja)
// seriespeed <loja> ... --compare      (mede e compara com a última rodada da mesma loja)
// Padrão: API do PageSpeed Insights (servidores do Google, com dados de usuários reais), chave API_KEY no .env do app.
// --local: Lighthouse na própria máquina, sem chave (--serie mede uma página por vez).
// Histórico (.json/.txt) em <pasta do app>/historico; imagens em Downloads/seriespeed.
import { ErroUso, USO, lerArgs } from './src/args.mjs';
import { comparar } from './src/comparar.mjs';
import { CINZA, prepararPastas } from './src/constantes.mjs';
import { anterior, carregar } from './src/historico.mjs';
import { mostrarSettings } from './src/settings.mjs';
import { worker } from './src/medir-local.mjs';
import { medir } from './src/medir.mjs';
import { tela } from './src/terminal.mjs';

async function main() {
  const o = lerArgs(process.argv.slice(2));
  if (o.worker) return worker(o.worker);
  if (o.config) return mostrarSettings();
  prepararPastas();
  if (!o.compare) return void await medir(o);
  if (o.pos.length) {
    // mede agora e compara com a rodada informada ou, sem número, com a última da mesma loja
    const B = await medir(o);
    const A = o.ids[0] ? carregar(o.ids[0]) : anterior(B.host, +B.id);
    if (A) comparar(A, B);
    else console.log(tela(CINZA, `\nPrimeira rodada de ${B.host} no histórico: nada pra comparar ainda.`));
  } else if (o.ids.length === 2) comparar(carregar(o.ids[0]), carregar(o.ids[1]));
  else {
    const B = carregar(o.ids[0]), A = anterior(B.host, +B.id);
    if (!A) throw new ErroUso(`Não há rodada de ${B.host} antes da #${B.id} pra comparar.`);
    comparar(A, B);
  }
}

main().catch(e => {
  if (!(e instanceof ErroUso)) throw e;
  console.error(e.message + (e.message.startsWith('Uso') ? '' : '\n\n' + USO));
  process.exit(1);
});
