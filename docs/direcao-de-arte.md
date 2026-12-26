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

A ousadia fica concentrada em três lugares: o **nome** (abertura), a **bancada do gargalo** (método) e a **Sala de guerra**. O resto é editorial, calmo e legível.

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
Rótulo em caixa-alta acima de título; numeração 01/02/03 decorativa; metadados separados por ponto médio; seta no fim de link; fonte mono para "parecer técnico"; uma palavra do título em itálico ou negrito; badges e logos de tecnologia; barras de nível; contadores que sobem; surgimento com fade e deslize em cada seção; cursor customizado; pré-carregador; terminal falso; "Olá, eu sou"; partículas decorativas ligadas por linhas; sequestro de rolagem. A Sala de guerra também não prende a rolagem: a câmera só anda quando o visitante age.

Única exceção à fonte mono e ao preto e branco: o editor revelado pela cortina da abertura (3.1). Ali o código é lido com a mono do sistema, numeração de linhas, uma aba com o nome do arquivo e as cores do tema Andromeda Colorizer (fundo `#23262E`, texto `#D5CED9`; o roxo vai clareado para `#cc5cee` e o rosa para `#fc5090`, por contraste). Não vale fora do editor, e ele não tem barras nem botões falsos. Em alto contraste, volta a duas cores.

## 3. Páginas

A inicial é um índice: cada capítulo cabe em pouco texto e leva a uma página própria. Limites em teste: até 800 palavras e a altura máxima em telas. O detalhe mora em `/casos/<id>/`, `/projetos/<id>/`, `/trabalho/`, `/ia/`, `/sobre/` e `/sala-de-guerra/`, com par em inglês (`src/lib/routes.ts`).

Fundo alterna para dar profundidade e marcar capítulos: abertura branca, método preto, trabalho branco, IA preto, projetos cinza-claro, convite da Sala de guerra preto, fundamentos branco, contato preto. IA vem antes de projetos.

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

- 5 estações em linha: Regra de negócio, Código, Revisão, Testes, Publicação. Bloco com largura = capacidade, fila de marcas antes de cada uma, gargalo invertido com a palavra "gargalo" escrita.
- O visitante tem **três fichas** para seis decisões de mercado (conversar com quem opera, contratar devs, gerar código com IA, PRs menores, automatizar testes, automatizar o deploy). Elas somam, podem ser desfeitas, e cada uma ajuda uma etapa e pesa em outra.
- O gargalo pode cair em qualquer etapa, e algumas combinações pioram a linha. Sem conversar com quem opera, a vazão não passa da inicial: é o argumento da seção, e está em teste.
- Resultado em uma frase, `aria-live="polite"`: o efeito da última decisão e onde trava agora. Os números saem do modelo, nunca escritos à mão.
- Rótulo discreto: "Modelo ilustrativo."
- As quatro perguntas que vêm antes da escolha (problema, gargalo, regra, restrição) ficam em `/sobre/`.

### 3.3 Trabalho (branco)
Na inicial, cada cargo em uma frase e os casos como lista tipográfica: o nome alarga sob o ponteiro ou o foco e leva à página do caso. O texto integral fica em `/trabalho/`, com os empregadores na forma genérica. Só entram casos de back-end, arquitetura, redes e sistema operacional.

Página de caso: o problema em uma frase, a demonstração na primeira tela do desktop, a decisão, o custo e o próximo caso.

**Receita das demonstrações**, igual em todas: situação do dia a dia → o visitante provoca a falha → vê o estrago sem o padrão → liga o padrão numa caixa de marcar → repete → só então lê o nome → uma pergunta mostra o que fica mais difícil em escala, sem resposta. O placar guarda os dois resultados lado a lado, o custo do padrão aparece, e a altura não muda entre os estados (só a pergunta final entra embaixo).

1. **Legado sem parar a produção** (`strangler`): trocar tudo de uma vez deixa 80 pessoas sem atendimento; por partes, atrás de um facade, a mesma falha atinge 10. Nome: strangler fig.
2. **Provedor de IA fora do ar** (`saga`): na falha, as etapas já feitas são compensadas de trás para frente, uma a uma.
3. **Evento repetido** (`webhook`): repetir um aviso de pagamento ou mandar um falso. Nomes: idempotência e assinatura.
4. **Vagas da fila** (`lanes`): uma tarefa de 4 s espera atrás das longas; largura = duração. Com vaga guardada, a espera cai e as longas acabam mais tarde. Nome: bulkhead.
5. **Excedente para a nuvem** (`overflow`): com a nuvem fora do ar, cada pedido espera à toa; depois, duas falhas bastam. Nomes: circuit breaker e half-open.
6. **Lock ordering** (`locks`): consumo e estorno rodam juntos num botão só; no deadlock o quadro inverte. O teste percorre todas as intercalações.

### 3.4 Projetos (cinza-claro)
- **FitCore** (`topology`) segue a receita das demonstrações: com a Análise fora do ar, o cadastro por chamada direta falha (rotulado como o que o projeto não faz); publicando o evento, o cadastro termina e a cópia espera na fila. Nome: publish/subscribe. Só entram fatos conferidos no código do projeto. Depois vem a topologia real num diagrama SVG: escolher um evento acende quem publica e quem consome; uma marca percorre o caminho. Alternativa em texto para leitor de tela.
- Na inicial, só os nomes em Anybody grande, com uma linha de contexto. No hover e no foco, o nome alarga (largura = atenção), em caixa de altura fixa, e leva à página do projeto: problema, contribuição, decisões, resultado e link do repositório.

### 3.5 IA e agentes (preto)

Tem uma demonstração em `/ia/`, o **vigia** (`watch`): o visitante escolhe o que acontece na madrugada. Só com o alerta de erro, a rotina que não rodou passa em silêncio e as noites somam; com o vigia, a equipe é avisada na manhã seguinte. Uma falha parcial isolada espera mais uma noite. Nome: dead man's switch.

Separar em prosa o que já está em produção, o que é projeto pessoal, o que é contribuição em código aberto e o que está em estudo. O grau de evidência fica escrito no texto.

### 3.6 Sobre (`/sobre/`, preto)
Lista das disciplinas em Anybody grande, uma por linha; ao lado de cada uma, **onde ela aparece no trabalho** (só quando houver evidência) ou "base da formação". Sem afirmar domínio. Traz também as quatro perguntas do método e a formação. Na inicial, fica só um link, e `id="fundamentos"` continua valendo para endereços antigos.

### 3.7 Contato (preto)
E-mail em corpo grande como link `mailto:` com botão "Copiar e-mail" (vira "E-mail copiado"). LinkedIn e GitHub.

### 3.8 Sala de guerra (`/sala-de-guerra/`, preto)
Um caso de system design de 5 a 8 minutos: o visitante responde por uma venda de ingressos, das 14h às 20h. Premissas, números e motor em [`sala-de-guerra.md`](sala-de-guerra.md).

- **Ciclo de cada sala:** sintoma visível → montar → rodar o teste de carga → ver o ganho e o custo → refazer ou seguir. Até 45 palavras antes da primeira ação (60 às 19h58).
- **Consequência:** a escolha segue com a pessoa e cobra depois. Não há resposta certa, nota nem medalha; o relatório nunca culpa uma escolha cuja troca não ajudaria.
- **Verdade:** todo número e todo veredito saem do motor. `truth.test.ts` percorre todas as noites nos dois idiomas e falha se um texto contradiz um número.
- **Eventos:** escurecer o resto sem apagar a multidão, destacar o alvo, prender o rótulo nele e **esperar o clique em "Entendi, continuar"**: nas salas, todo evento explicado; às 20h, a queda (os outros eventos ficam perto de 4 s, porque o relógio corre). A tela diz o que parou e por quê. A caixa nunca cobre bloco nem nome. No celular fica só o título junto da peça, com a explicação na legenda.
- **Finais** sentidos de modos diferentes: fio sólido (aguentou), tracejado (degradou), barra invertida com a câmera no ponto que cedeu (caiu). Depois da queda, o relógio segue até o fim.
- **Montar:** no arraste anda a própria carta, presa no ponto em que foi pega (nunca uma cópia), e o lugar dela fica marcado na bandeja. Vale também escolher a peça e depois o lugar, por toque e teclado (WCAG 2.5.7). No celular, pontos de ligação a pelo menos 52 px um do outro.
- **Recomeçar:** botão na barra durante todo o jogo, com pergunta antes de apagar. O relógio espera enquanto ela está aberta.
- **Técnica:** CSS 3D para as salas e canvas 2D para paredes e marcas, sem WebGL. O progresso fica em `sessionStorage` e o link `#n=…` guarda as escolhas.
- **Som:** desligado por padrão, com botão sempre visível, sintetizado com Web Audio, baixo e sem agudos. O fundo é
  um relógio com notas curtas e silêncio entre elas, sem zumbido contínuo, e só acelera durante o teste e às 20h.
  Cada gesto do jogo tem um efeito curto (`score.ts`). Nenhuma informação existe só no som, e "Pausar movimento"
  não mexe nele.

## 4. Motion

| Uso | Duração | Curva |
|---|---|---|
| Hover, foco, pressionar | 120ms | `cubic-bezier(.2,0,0,1)` |
| Estado de estação, abrir projeto | 220ms | `cubic-bezier(.2,0,0,1)` |
| Redistribuir filas, mover o gargalo | 420ms | `cubic-bezier(.65,0,.35,1)` |
| Marcas | contínuo | linear |

- **Títulos de seção**: abrem de `wdth` 50 até a largura natural conforme entram na tela, só com CSS (`animation-timeline: view()` dentro de `@supports`), caixa de altura fixa, sem empurrar layout. É a única animação ligada à rolagem.
- **Entre páginas:** View Transitions nativas (`styles/transitions.css`, `public/inicio.js`). O nome escolhido na lista viaja até virar o título; o resto sai antes de o novo entrar. Entre um tom preto e um claro, varredura com `clip-path`, sem passar por cinza. A entrada na Sala de guerra é outra: no clique, a boca do túnel cresce ainda na página atual (`components/tunnel-enter.ts`) até tomar a tela, e a próxima página, já adiantada, começa do mesmo desenho e segue a viagem. Sem suporte no navegador, a página só troca.
- **Links do menu** rolam até a seção (`scroll-behavior`, só CSS). Com o movimento pausado ou reduzido, vão direto. A rolagem do visitante continua nativa.
- `transform` e `opacity` para o resto. Largura de fonte só em caixas contidas (`contain: layout paint`).
- Loops param fora da tela (IntersectionObserver) e com a aba oculta. Botão "Pausar movimento" no menu e na bancada, com estado lembrado. Ele existe pela [WCAG 2.2.2](https://www.w3.org/WAI/WCAG22/Understanding/pause-stop-hide.html) (nível A): movimento que começa sozinho, dura mais de 5 segundos e divide a tela com outro conteúdo precisa de um jeito de parar.
- `prefers-reduced-motion: reduce`: nenhum loop; cada demonstração mostra o estado final imediatamente, com a mesma informação.

## 5. Arquitetura

- **Astro estático + TypeScript estrito.** Sem framework de UI, sem biblioteca de animação, sem backend. Zero dependência em produção além das fontes.
- `src/content/` conteúdo tipado, separado da apresentação · `src/components/` seções `.astro` · `src/exhibits/<nome>/` com `model.ts` (puro, sem DOM), `model.test.ts`, `element.ts` (custom element que só lê o modelo e desenha) e o `.astro` · `src/experience/` a Sala de guerra (`rules.ts`, `engine.ts` e `model.ts` puros; o resto desenha) · `src/lib/` utilitários compartilhados (rotas, loop de animação com pausa, movimento reduzido) · `src/styles/`.
- Melhoria progressiva: o HTML do servidor já tem todo o texto e um estado inicial válido de cada demonstração. Sem JS nada some.
- `public/_headers` com CSP sem `unsafe-inline` em `script-src`, cache longo para arquivos com hash. `404.html`. Favicon SVG, imagem de compartilhamento, `robots.txt`, `sitemap`.
- Orçamento: JS ≤ 30 KB comprimido **no carregamento de cada página**, em teste. Na Sala de guerra, as salas, o encerramento e o som chegam sob demanda; quem joga até o fim baixa mais que isso no total; fontes ≤ 110 KB; LCP < 2,5 s; CLS < 0,1; 60 fps na abertura em notebook.

## 6. Voz

Primeira pessoa, frases curtas, verbo concreto, pt-BR. Conta a decisão e o porquê. Sem adjetivo de autoelogio, sem "apaixonado por", sem "soluções inovadoras", sem travessão como muleta. Número só com fonte no currículo ou no código.
