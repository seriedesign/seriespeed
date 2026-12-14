import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { ENV, KEY_URL, AMBAR } from './constantes.mjs';
import { telaErr } from './terminal.mjs';

function lerChave() {
  if (process.env.API_KEY) return process.env.API_KEY;
  try { return readFileSync(ENV, 'utf8').match(/^\s*API_KEY\s*=\s*["']?([^"'\s#]+)/m)?.[1]; } catch { }
}

export async function obterChave() {
  const k = lerChave();
  if (k) return k;
  console.error(telaErr(AMBAR, `\n! Nenhuma chave da API do Google encontrada (API_KEY em ${ENV}).`) + '\n' +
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
