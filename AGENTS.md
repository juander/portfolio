# AGENTS.md

Instruções para agentes de código neste repositório. Para pessoas, comece pelo [README](README.md).

## O projeto

Portfólio estático em Astro e TypeScript estrito, em português (`/`) e inglês (`/en/`): inicial curta, uma página
por caso e por projeto e a Sala de guerra (caso interativo de system design). Sem
framework de interface, sem biblioteca de animação, sem backend e sem dependência em produção além das duas
fontes. A ideia que organiza o site: processos vêm antes da tecnologia.

## Comandos

```sh
npm install      # use npm, não pnpm
npm run dev      # desenvolvimento
npm run build    # gera dist/
npm run preview  # serve dist/
npm run verify   # tipos, lint, unidade e ponta a ponta: tem de passar antes de entregar
npm run format   # Prettier
```

- Node na versão de `.node-version`. Os testes de ponta a ponta usam o Google Chrome instalado.
- O Playwright usa a porta 4329. Com outra sessão rodando, suba um preview em outra porta
  (`npm run preview -- --ignore-lock --port 4342`) e use `BASE_URL=http://localhost:4342 npm run test:e2e`.

## Onde fica cada coisa

| Caminho                     | O que tem                                                                          |
| --------------------------- | ---------------------------------------------------------------------------------- |
| `src/content/{pt,en}/`      | Todo o texto, com a forma definida em `types.ts`                                   |
| `src/components/`           | Seções da página e `Pictogram.astro`                                               |
| `src/exhibits/<nome>/`      | `model.ts` puro, `model.test.ts`, `text.ts` (PT e EN), `element.ts`, `.astro`      |
| `src/scripts/navigation.ts` | Menu que volta ao subir, salto longo suavizado, seção atual e idioma               |
| `src/exhibits/mesh/`        | Marcas do fundo que se afastam do ponteiro                                         |
| `src/exhibits/curtain/`     | Cortina da abertura, que revela um `juan.astro` montado do conteúdo                |
| `src/experience/`           | Sala de guerra: motor puro (`rules`, `engine`, `model`), salas, encerramento e som |
| `src/lib/routes.ts`         | Endereço de cada página nos dois idiomas                                           |
| `public/inicio.js`          | Movimento pausado e troca de página, antes da primeira pintura                     |
| `docs/sala-de-guerra.md`    | Premissas e números da Sala de guerra                                              |
| `docs/direcao-de-arte.md`   | Visual, movimento, voz e o que é proibido. Leia antes de mexer na interface        |

## Regras de conteúdo

- Mudou um idioma, mude o outro.
- Termo de engenharia consagrado em inglês fica em inglês também no português: webhook, lock, file lock,
  deadlock, lock ordering, timeout, reverse proxy, facade, circuit breaker, load balancer, read replica,
  edge caching, replication lag, at-least-once delivery, admission control.
- Afirmação técnica sobre um projeto só depois de conferida no código dele. O que está em revisão ou em estudo
  é escrito assim.
- Nenhum nome de empregador ou de cliente, e nada de repositório privado de terceiros. Não linke a organização
  do FitCore no GitHub.
- Os modelos das demonstrações são ilustrativos e não reproduzem sistemas reais.
- Nada de número que muda sozinho (como quantidade de pull requests) nem da área em que se contribui: fale do
  projeto em termos gerais e deixe o link mostrar o estado atual.

## Interface

- Movimento sempre suave: nada salta, nem a rolagem nem o layout. Reserve a altura do texto que muda.
- Tudo respeita "Pausar movimento" e `prefers-reduced-motion`, mostrando o estado final com a mesma informação.
  Os botões existem pela WCAG 2.2.2 (nível A): não remova.
- Funciona por teclado, leitor de tela e sem JavaScript (o HTML do servidor já traz um estado válido).
- Só links que saem do site abrem em nova aba, com `rel="noopener noreferrer"` e aviso para leitor de tela.
- Demonstração de padrão: situação do dia a dia, o visitante provoca a falha, vê o estrago sem o padrão, liga o
  padrão e repete, e só então lê o nome. Termina com uma pergunta que mostra o que fica mais difícil em escala,
  sem explicar.

## Testes

- Escreva o teste antes e veja-o falhar.
- Regra vai em `model.ts`, sem DOM. Comportamento de tela vai em `tests/`.
- Os testes conferem textos visíveis: mudou a frase, ajuste o teste.
- Antes de medir contraste, espere as transições terminarem.

## Armadilhas já pisadas

- A cortina pinta o editor por cima da abertura, recortado onde o tecido está levantado. Não recorte o tecido
  com `clip-path`: isso isola o grupo de mesclagem e apaga a malha e as marcas do nome.
- Há canvas com `mix-blend-mode: difference`. Um `z-index` num ancestral isola o grupo e a marca some no papel:
  para empilhar, use `position: relative` sem `z-index`.
- Fazer texto e fundo esmaecerem ao mesmo tempo passa por cinza sobre cinza. Varra o preenchimento e troque a
  cor de uma vez.
- O cabeçalho é `sticky`: `scroll-margin-top` só nos controles dentro de `main`, e a âncora do topo é um
  elemento à parte.
- Durante uma View Transition entre páginas a tela congela até a outra chegar. Movimento que tem de responder ao
  clique acontece na página atual, antes de navegar (`components/tunnel-enter.ts`).
- A regra `@view-transition` fica no HTML (`layouts/Page.astro`), não no CSS: em folha externa o Chrome às vezes a
  ignora e a página pula. O texto dela é liberado por hash em `public/_headers`; mudou um, mude o outro.
- `public/_headers` define uma CSP sem `unsafe-inline` em `script-src`; o preview local não a lê.
- JavaScript abaixo de 30 KB comprimido no carregamento de cada página. O resto da Sala de guerra vem por `import()`.
- Sala de guerra: evento que traz explicação (`waits` em `play.ts`) e a queda das 20h só passam com o clique em
  “Entendi, continuar”. Nada explicado some sozinho.
- Sala de guerra: número escrito à mão em texto vira mentira quando o motor muda. Todo valor sai de `model.ts`, e
  `truth.test.ts` varre todas as noites.
- `vitest --root /` varre o disco inteiro: rode sempre na raiz do projeto.

## Git e publicação

- Branches `tipo/descricao-curta` e commits em português, com o prefixo em inglês (`feat:`, `fix:`, `docs:`).
- Commit, push e publicação só com o aval do dono.
- Nunca versione segredos. Os documentos internos listados no `.gitignore` ficam só na máquina.
- Publicar e conferir o site no ar: seção "Publicar" do [README](README.md).
