# Direção de arte e especificação

Referência para quem for mexer no visual, nas interações ou nos textos do site.

## 1. Ideia

**Processos vêm antes da tecnologia.** O site não declara isso, ele deixa o visitante descobrir. Toda a página usa uma gramática visual só, com três regras:

| Forma | Significado |
|---|---|
| **Largura** (de letra ou bloco) | capacidade de uma etapa |
| **Densidade** de marcas | trabalho parado, fila |
| **Inversão** (branco sobre preto) | onde o fluxo travou |

Uma marca é sempre um quadradinho sólido: um pedido atravessando o sistema. A mesma marca aparece no nome, na bancada, no legado, na saga e no FitCore, e forma ao fundo uma malha clara que se afasta do ponteiro.

As demonstrações usam também **pictogramas** geométricos, sólidos, no espírito do Isotype (`components/Pictogram.astro`): pessoa, crédito, banco de dados, serviço de terceiro (borda tracejada) e resposta. Cada figura tem um só significado, vem sempre com rótulo, e a quantidade aparece pela repetição. Estados: hachura é falha, inversão é travado, tracejado é desfeito. Nada além disso é ilustração.

A ousadia fica concentrada em dois lugares: o **nome** (abertura) e a **bancada do gargalo** (método). O resto é editorial, calmo e legível.

## 2. Tokens

- Cores: `#000` tinta · `#fff` papel · `#ededed` papel secundário · `#c9c9c9` fio · `#595959` texto secundário no claro · `#a8a8a8` texto secundário no escuro · `#1c1c1c` superfície no escuro. Só neutros puros (R=G=B). Texto ≥ 4,5:1; controles e fios que carregam informação ≥ 3:1.
- Tipos (OFL, hospedados no site, via Fontsource):
  - **Anybody** variável (`wdth` 50–150, `wght` 100–900): nome, títulos, rótulos de estação, nomes de projeto. É a fonte que muda de largura.
  - **Archivo** variável (só `wght`): texto corrido e controles. Algarismos tabulares nos números que mudam.
- Escala: texto 18px/1.55 (mobile 17px); apoio 15px, nunca menor que 14px; introdução 28px/1.3; subtítulo 32px; título de seção `clamp(44px, 7.5vw, 112px)/.95`; nome: ocupa a largura toda.
- Medida do texto ≤ 66 caracteres. Alinhamento sempre à esquerda. Nunca centralizar blocos.
- Grade: 12 colunas, calha 24px, margem `clamp(20px, 3.3vw, 48px)`, largura máxima 1520px. Ritmo vertical entre seções `clamp(96px, 14vw, 208px)`.
- Cantos retos. Fio de 1px só onde separa conteúdo de verdade. Sem sombra, sem gradiente, sem cartão.
- Foco visível: contorno de 2px na cor do texto, afastado 3px.

### Proibido
Rótulo em caixa-alta acima de título; numeração 01/02/03 decorativa; metadados separados por ponto médio; seta no fim de link; fonte mono para "parecer técnico"; uma palavra do título em itálico ou negrito; badges e logos de tecnologia; barras de nível; contadores que sobem; surgimento com fade e deslize em cada seção; cursor customizado; pré-carregador; terminal falso; "Olá, eu sou"; partículas decorativas ligadas por linhas; sequestro de rolagem.

Única exceção à fonte mono e ao preto e branco: o editor revelado pela cortina da abertura (3.1). Ali o código é lido com a mono do sistema, numeração de linhas, uma aba com o nome do arquivo e as cores do tema Andromeda Colorizer (fundo `#23262E`, texto `#D5CED9`; o roxo vai clareado para `#cc5cee` e o rosa para `#fc5090`, por contraste). Não vale fora do editor, e ele não tem barras nem botões falsos. Em alto contraste, volta a duas cores.

## 3. Página

Fundo alterna para dar profundidade e marcar capítulos: abertura branca, método preto, trabalho branco, IA preto, projetos cinza-claro, fundamentos preto, contato preto. IA vem antes de projetos.

### 3.1 Abertura
```
Juan Paes                         Método  Trabalho  Projetos  Fundamentos  Contato   [Pausar movimento]

█ █  █  ██   ███    █  ██  █████  ██      ← "JuanPaes" numa linha só, de margem a margem,
█ █  █ █  █  █  █   █ █  █ █     █          com marcas atravessando as letras

Engenheiro de software.                            Cada letra é uma etapa e o espaço é finito:
(introdução em 28px, colunas 1–7)                  alargar uma aperta as outras.
                                                   O fluxo está travando no “u”.   ← muda ao vivo
```
- 8 letras; a soma das larguras é **sempre** a largura da linha. Estado inicial: larguras desiguais escolhidas, com uma letra claramente estreita.
- Ponteiro sobre a linha: a letra mais próxima alarga (até 150), as vizinhas um pouco, as outras cedem espaço. A letra mais estreita em relação ao necessário vira o gargalo: as marcas se acumulam antes dela.
- Marcas em `<canvas>` sobre as letras com `mix-blend-mode: difference`: brancas dentro da tinta, pretas no papel. Tamanho de 4 a 6px, quantidade suficiente para virar textura no gargalo (na casa de 300 a 600 no desktop).
- Ao sair o ponteiro, volta devagar ao estado inicial. No toque: tocar numa letra a alarga e ela fica assim. No mobile, duas linhas ("Juan" e "Paes"), cada uma com sua conservação de largura; metade das marcas.
- `<h1>` com o texto "Juan Paes" real para leitor de tela; letras visuais `aria-hidden`.
- **Cortina** (`curtain`): a abertura é um tecido com o canto superior direito dobrado, abaixo do cabeçalho. Puxar a ponta (ou acionar o botão dela) revela, num fundo de editor, um `juan.astro` curto montado com o conteúdo do site (`src/content`): foco, experiência, projetos, padrões e três escolhas com o que dão e o que custam. A sensação de pano vem só de geometria e movimento: bordas que ficam para trás da ponta e ondulam com o caminho percorrido, avesso espelhado, vincos em linhas de 1px e molas sem ultrapassagem. A faixa da ponta é descontada do respiro de baixo: a abertura não fica mais alta. Fechada, o código fica fora da leitura de tela. Com movimento pausado ou reduzido, abre e fecha direto; sem JavaScript, não existe.

**Algoritmo das larguras** (função pura, testada): medir uma vez, após as fontes, o avanço de cada glifo em `wdth` 50, 100 e 150 (interpolação linear por partes). Dado o alvo desejado por letra, achar por bisseção um deslocamento comum λ tal que Σ avançoᵢ(limitar(alvoᵢ+λ, 50, 150)) = largura da linha. Suavizar o alvo com amortecimento exponencial independente da taxa de quadros. Antes do JS, as letras já saem do servidor com larguras fixas e corpo em `vw`, sem mudança de layout quando o script assume.

**Modelo do fluxo** (função pura, testada): cada letra é uma estação com capacidade proporcional à largura; chegada constante; fila limitada; o que sai de uma entra na seguinte. A posição desenhada de cada marca deriva da estação e da fila.

### 3.2 Método (preto, peça central)
Título: **Processos vêm antes da tecnologia.** Texto curto e a bancada:

- 5 estações em linha: Pedido, Regra de negócio, Código, Revisão, Produção. Bloco com largura = capacidade, fila de marcas antes de cada uma, gargalo invertido (bloco branco, texto preto) com a palavra "gargalo" escrita.
- Uma única decisão: **onde investir**. Um botão nativo por estação ("Reforçar Código"), e só um reforço vale por vez. Botão "Recomeçar".
- Resultado em uma frase, `aria-live="polite"`: fora do gargalo, "A vazão continua em 4 por semana. A fila na regra de negócio só cresceu."; no gargalo, "A vazão subiu de 4 para 6. Agora quem limita é a revisão." Os números saem do modelo, nunca escritos à mão.
- O gargalo inicial é **Regra de negócio**, não Código: é o argumento da seção.
- Rótulo discreto: "Modelo ilustrativo."
- Ao lado, as quatro perguntas que vêm antes da escolha (problema, gargalo, regra, restrição), em frases, sem numeração.

### 3.3 Trabalho (branco)
Experiências em ordem do currículo, empregadores na forma genérica. Cada uma: contexto, o que decidi, efeito comprovado. Demonstrações pequenas, cada uma ao lado do fato que ela explica. Só entram casos de back-end, arquitetura, redes e sistema operacional:

1. **Legado sem parar a produção** (Strangler Fig): `input type="range"` com 8 passos. Um bloco sólido de 8 fatias (legado) vai cedendo fatias para serviços novos; as marcas continuam entrando por uma fachada única e são roteadas. Legenda: "3 de 8 partes migradas. O legado ainda atende 5."
2. **Provedor de IA fora do ar** (Saga): etapas em sequência; botões "Executar" e "Executar com o provedor fora do ar". Na falha, as etapas já feitas são compensadas de trás para frente, uma a uma, com o rótulo mudando ("reservado", "desfeito").
3. **Evento repetido** (`webhook`): um pagamento avisa o sistema; botões "Repetir o aviso" e "Mandar um aviso falso", e uma caixa para conferir cada aviso. Sem ela, sobram créditos hachurados; com ela, o aviso fica tracejado. Os nomes (idempotência, assinatura) só aparecem depois.

4. **Vagas da fila** (`lanes`): linha do tempo de quatro vagas; largura = duração. Reservar vaga encurta a espera das tarefas curtas e atrasa as pesadas.
5. **Excedente para a nuvem** (`overflow`): vagas locais, vagas na nuvem e circuit breaker, em rodadas.
6. **Lock ordering** (`locks`): consumo e estorno rodam juntos num botão só; a grade mostra em que ordem cada um pede os locks. No deadlock o quadro inverte. O teste percorre todas as intercalações.

### 3.4 Projetos (cinza-claro)
- **FitCore** abre com a topologia real num diagrama SVG: escolher um evento acende quem publica e quem consome; uma marca percorre o caminho. Alternativa em texto para leitor de tela.
- Os demais em lista tipográfica com `<details>` nativo: nome em Anybody grande, uma linha de contexto; ao abrir, problema, contribuição, decisões, resultado, link do repositório. No hover e no foco, o nome alarga (largura = atenção), em caixa de altura fixa.

### 3.5 IA e agentes (preto)

Tem uma demonstração, o **vigia** (`watch`): compara um alerta que só vê erro com um que também nota a rotina que não rodou.
Separar em prosa o que já está em produção, o que é projeto pessoal, o que é contribuição em código aberto e o que está em estudo. O grau de evidência fica escrito no texto.

### 3.6 Fundamentos (preto)
Lista das disciplinas em Anybody grande, uma por linha; ao lado de cada uma, **onde ela aparece no trabalho** (só quando houver evidência) ou "base da formação". Sem afirmar domínio.

### 3.7 Formação e contato (preto)
Formação em duas linhas. E-mail em corpo grande como link `mailto:` com botão "Copiar e-mail" (vira "E-mail copiado"). LinkedIn e GitHub.

## 4. Motion

| Uso | Duração | Curva |
|---|---|---|
| Hover, foco, pressionar | 120ms | `cubic-bezier(.2,0,0,1)` |
| Estado de estação, abrir projeto | 220ms | `cubic-bezier(.2,0,0,1)` |
| Redistribuir filas, mover o gargalo | 420ms | `cubic-bezier(.65,0,.35,1)` |
| Marcas | contínuo | linear |

- **Títulos de seção**: abrem de `wdth` 50 até a largura natural conforme entram na tela, só com CSS (`animation-timeline: view()` dentro de `@supports`), caixa de altura fixa, sem empurrar layout. É a única animação ligada à rolagem.
- **Links do menu** rolam até a seção (`scroll-behavior`, só CSS). Com o movimento pausado ou reduzido, vão direto. A rolagem do visitante continua nativa.
- `transform` e `opacity` para o resto. Largura de fonte só em caixas contidas (`contain: layout paint`).
- Loops param fora da tela (IntersectionObserver) e com a aba oculta. Botão "Pausar movimento" no menu e na bancada, com estado lembrado. Ele existe pela [WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) (nível A): movimento que começa sozinho, dura mais de 5 segundos e divide a tela com outro conteúdo precisa de um jeito de parar.
- `prefers-reduced-motion: reduce`: nenhum loop; cada demonstração mostra o estado final imediatamente, com a mesma informação.

## 5. Arquitetura

- **Astro estático + TypeScript estrito.** Sem framework de UI, sem biblioteca de animação, sem backend. Zero dependência em produção além das fontes.
- `src/content/` conteúdo tipado, separado da apresentação · `src/components/` seções `.astro` · `src/exhibits/<nome>/` com `model.ts` (puro, sem DOM), `model.test.ts`, `element.ts` (custom element que só lê o modelo e desenha) e o `.astro` · `src/lib/` utilitários compartilhados (loop de animação com pausa, movimento reduzido) · `src/styles/`.
- Melhoria progressiva: o HTML do servidor já tem todo o texto e um estado inicial válido de cada demonstração. Sem JS nada some.
- `public/_headers` com CSP sem `unsafe-inline` em `script-src`, cache longo para arquivos com hash. `404.html`. Favicon SVG, imagem de compartilhamento, `robots.txt`, `sitemap`.
- Orçamento: JS total ≤ 30 KB comprimido; fontes ≤ 110 KB; LCP < 2,5 s; CLS < 0,1; 60 fps na abertura em notebook.

## 6. Voz

Primeira pessoa, frases curtas, verbo concreto, pt-BR. Conta a decisão e o porquê. Sem adjetivo de autoelogio, sem "apaixonado por", sem "soluções inovadoras", sem travessão como muleta. Número só com fonte no currículo ou no código.
