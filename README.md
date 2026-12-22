# Portfólio de Juan Paes

Site estático de uma página, em Astro e TypeScript. A ideia que organiza tudo: processos vêm antes da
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
npm run og         # refaz public/og.png a partir da abertura do site
```

## Onde fica cada coisa

| Pasta             | O que tem                                                                                                                           |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `src/content/`    | Todo o texto, tipado por `types.ts`. Para mudar conteúdo, edite só aqui.                                                            |
| `src/components/` | Seções da página                                                                                                                    |
| `src/exhibits/`   | Demonstrações. Em cada uma, `model.ts` é a regra pura e testada, `element.ts` só desenha e o `.astro` traz o estado inicial no HTML |
| `src/lib/`        | Fluxo de marcas, controle de movimento e utilitários                                                                                |
| `tests/`          | Testes de ponta a ponta e de acessibilidade                                                                                         |
| `public/_headers` | CSP, cabeçalhos de segurança e cache do Cloudflare Pages                                                                            |

A direção de arte está em [`docs/direcao-de-arte.md`](docs/direcao-de-arte.md).

## Publicar

O destino é o Cloudflare Pages: comando de build `npm run build`, pasta de saída `dist`. Pela linha de comando:

```sh
npm run build
npx wrangler pages deploy dist
```

O endereço canônico, o sitemap e a imagem de compartilhamento usam `url` em `src/content/site.ts`. Ao mudar de
domínio, atualize esse campo.
