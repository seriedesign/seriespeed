# seriespeed

PageSpeed da home, categoria e produto, com texto pronto pra colar na task e uma imagem em `Downloads/seriespeed`.

Por padrão usa a API oficial do **Google PageSpeed Insights**: a nota bate com a do pagespeed.web.dev e vem junto o bloco de **usuários reais** (Core Web Vitals do Chrome, últimos 28 dias). Sem chave, dá pra rodar o Lighthouse na própria máquina com `--local`.

## Instalar (uma vez)

Precisa de Node 18+ e Google Chrome (usado pra gerar a imagem). Deixe esta pasta num lugar fixo (histórico e chave ficam dentro dela) e, aqui dentro:

```
npm install
```
e depois para usar o comando em qualquer pasta
```
npm install -g .
```

## Chave do Google

A chave fica em `.env`, nesta pasta, como `API_KEY=AIza...`. Ela está no `.gitignore`.

Se não houver chave, o comando mostra onde criar uma (grátis: https://developers.google.com/speed/docs/insights/v5/get-started, botão "Get a Key") e pede pra colar no terminal. Ele grava o `.env` sozinho e usa direto nas próximas vezes. Só Enter roda local, sem Google.

Também aceita a variável de ambiente `API_KEY`, que tem prioridade sobre o `.env`.

## Usar

```
seriespeed www.loja.com.br -c feminino -p vestido-floral/p
```

- 1º argumento: a loja (home). Obrigatório.
- `-c`: categoria. `-p`: produto. Opcionais, como caminho (`feminino`) ou URL completa. Também funcionam como 2º e 3º argumento soltos.
- `--runs=3`: execuções por página e dispositivo (padrão 3, usa a mediana).
- `--local`: Lighthouse na própria máquina, sem chave.
- `--serie`: só no modo local, mede uma página por vez (veja abaixo).

No Git Bash, escreva os caminhos sem a barra inicial (`feminino`, não `/feminino`), porque o Git Bash troca `/algo` por um caminho do Windows.

## Onde fica salvo

Cada rodada ganha um número (`0001`, `0002`…):

- Histórico: `historico/0001-<loja>-<data>.json` e `.txt` (texto pra colar na task), dentro da pasta do app.
- Imagem: `Downloads/seriespeed/0001-<loja>-<data>.png`.

A pasta `historico/` está no `.gitignore`: é de cada máquina.

## Comparar rodadas

```
seriespeed www.loja.com.br -c feminino -p vestido-floral/p --compare
```

Mede agora e compara com a **última rodada dessa mesma loja** no histórico. Se for a primeira, só avisa que ainda não há com o que comparar. Pra comparar com uma rodada específica: `--compare 0003`.

Sem medir de novo, só com o histórico:

```
seriespeed --compare 0005          (a 0005 contra a rodada anterior da mesma loja)
seriespeed --compare 0001 0005     (duas rodadas quaisquer)
```

Mostra antes → depois de cada nota e métrica (inclusive usuários reais), com a diferença: verde melhorou, vermelho piorou. Salva o `.txt` no histórico e o `compare-0001-0002.png` em `Downloads/seriespeed`. As páginas são casadas por Home/Categoria/Produto. Avisa se as rodadas forem de lojas diferentes ou de modos diferentes (Google x local).

Os dados de usuários reais são uma média móvel de 28 dias: uma melhoria no site leva semanas pra aparecer neles por inteiro.

## Modo local: paralelo x série

No `--local`, home, categoria e produto rodam ao mesmo tempo (1 processo e 1 Chrome por página). É mais rápido, mas as três análises disputam a CPU e a nota de performance no **mobile** cai: numa página simples, 100 em série virou 81–84 em paralelo. Pra número absoluto, use `--local --serie`. Pra antes/depois, tanto faz, desde que as duas rodadas usem o mesmo modo.

O modo Google não tem esse problema: a análise roda nos servidores do Google.

## Valores padrão (settings.json)

`seriespeed --config` cria (se não existir) e mostra o `settings.json` na pasta do app. Chaves: `runs` (3), `maxRuns` (10), `local` (false), `serie` (false). Flags da linha de comando têm prioridade: `--runs=5`, `--local`/`--no-local`, `--serie`/`--no-serie`. O arquivo é local (está no `.gitignore`).
