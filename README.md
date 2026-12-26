# Portfólio de Juan Paes

**No ar:** [juanpaes.pages.dev](https://juanpaes.pages.dev)

Site estático em Astro e TypeScript, em português e inglês: uma página inicial curta, uma página por caso e por
projeto, e a Sala de guerra, um caso interativo de system design. A ideia que organiza tudo: processos vêm antes da
tecnologia. Largura é capacidade, densidade de marcas é fila e inversão é onde o fluxo travou.

Sem framework de interface, sem biblioteca de animação e sem dependência em produção além das duas fontes
(Anybody e Archivo, licença OFL), servidas pelo próprio site.

## Rodar

Requer Node 22.23.4 ou mais novo (o projeto usa a versão de `.node-version`) e, para os testes de ponta a ponta, o Google Chrome instalado.

```sh
npm install
npm run dev        # desenvolvimento
npm run build      # gera dist/
npm run preview    # serve dist/
npm run verify     # tipos, lint, testes de unidade e de ponta a ponta
npm run og         # refaz public/og.png e public/og-en.png a partir da abertura do site
```

## Onde fica cada coisa

| Pasta             | O que tem                                                                                                                                                                     |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/content/`    | Todo o texto, em `pt/` e `en/`, com a mesma forma (`types.ts`). Mudou um idioma, mude o outro.                                                                                |
| `src/components/` | Seções da página                                                                                                                                                              |
| `src/exhibits/`   | Demonstrações. Em cada uma, `model.ts` é a regra pura e testada, `text.ts` tem as frases nos dois idiomas, `element.ts` só desenha e o `.astro` traz o estado inicial no HTML |
| `src/experience/` | A Sala de guerra. `rules.ts`, `engine.ts` e `model.ts` são o motor puro, testado em todas as combinações; premissas em [`docs/sala-de-guerra.md`](docs/sala-de-guerra.md)     |
| `src/lib/`        | Fluxo de marcas, controle de movimento e utilitários                                                                                                                          |
| `tests/`          | Testes de ponta a ponta e de acessibilidade                                                                                                                                   |
| `public/_headers` | CSP, cabeçalhos de segurança e cache do Cloudflare Pages                                                                                                                      |

A direção de arte está em [`docs/direcao-de-arte.md`](docs/direcao-de-arte.md).

## Acessibilidade

Os botões "Pausar movimento" seguem a [WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html)
(Pausar, Parar, Ocultar, nível A): animação que começa sozinha, dura mais de 5 segundos e divide a tela com
outro conteúdo precisa poder ser parada. Quem pede menos movimento no sistema já recebe o site parado.

## Publicar

Cada push na `main` que passa no CI publica automaticamente no Cloudflare Pages (projeto `juanpaes`) pelo workflow em
[`.github/workflows/ci.yml`](.github/workflows/ci.yml). Para publicar manualmente:

```sh
npm run build
npx wrangler login   # só quando a sessão tiver vencido
npx wrangler pages deploy dist --project-name juanpaes --branch main
```

Sem o Wrangler, dá para enviar um zip com o conteúdo de `dist` em Workers e Pages > juanpaes > Criar implantação.
Depois, confira o que está no ar:

```sh
BASE_URL=https://juanpaes.pages.dev npm run test:e2e
```

O endereço canônico, o sitemap e a imagem de compartilhamento usam `url` em `src/content/pt/site.ts` e `src/content/en/site.ts`. Ao mudar de
domínio, atualize esse campo.
