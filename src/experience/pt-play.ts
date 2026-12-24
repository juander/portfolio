import { FORECAST, PAY_SLOW, POOL, STORM, WARMUP } from './model';
import { clock, count, money, percent, seconds, type PlayText } from './text';

const n = (value: number) => count(value, 'pt');
const at = (minute: number) => clock(minute, 'pt');
/** Quantas vezes a demanda pede o processador do banco. */
export const timesOver = (demand: number) =>
  demand < 1.15
    ? 'mais processador do que ele tem'
    : `${demand.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} vezes o processador dele`;
const cap = (c: { pool: number; limit: number }) => n(Math.min(c.pool, c.limit));
const fail = (v: { errors: number }) => `${percent(v.errors)} dos pedidos falham.`;
/** O que acontece com o mapa quando as compras ficam presas esperando o provedor. */
const mapToo = (map: number) =>
  map < 0.95
    ? `O mapa sofre junto: ${percent(1 - map)} dele falha.`
    : 'O mapa segue no ar, porque não passa por ali.';
const chargeOk = () => 'Para o provedor, as três cobranças deram certo. Nenhuma aparece como erro.';
const regionOk = () => 'Cada região responde que está no ar.';
const doorOk = () => 'O painel ainda mostra o teste da previsão. A multidão está do lado de fora dele.';
const chargeSit = (twice: string, late = 'Outro pagou e ficou sem assento.') =>
  `Um cliente foi cobrado duas vezes: ${twice} ${late}`;

export const ptPlay: PlayText = {
  lang: 'pt',
  sender: 'Produtora',
  ui: {
    look: 'Ver as peças',
    hint: 'Arraste uma peça até o desenho. Ou escolha a peça e depois o lugar.',
    held: (piece, places) =>
      `${piece}: ${places === 1 ? 'o lugar está aberto' : `escolha um dos ${places} lugares abertos`} no desenho.`,
    placed: (piece, left, hours) => `${piece}: no lugar. Sobram ${left} e ${hours}.`,
    swapped: (piece, other) => `${piece} entrou no lugar de ${other}.`,
    removed: (piece) => `${piece}: fora do desenho. O dinheiro e as horas voltaram.`,
    missed: (piece) => `${piece} voltou para a bandeja. Solte em um dos lugares abertos.`,
    unwired: 'Essa ligação não leva a lugar nenhum. Tente outra.',
    take: 'Tirar',
    price: (cost, hours) => `${cost ? money(cost, 'pt') : 'Sem custo'}, ${hours} h`,
    hours: (value) => `${value} h`,
    at: (node) => `Lugar: ${node}`,
    amid: (from, to) => `Lugar entre ${from} e ${to}`,
    copies: (number, name) => `${name}, ${number} máquinas`,
    perSecond: (value) => `${value} por segundo`,
    queued: (value) => `${value} na fila`,
    cpu: (share) => `${share} do processador`,
    connections: (used, limit) => `${used} de ${limit} conexões`,
    threads: (used, limit) => `${used} de ${limit} lugares ocupados`,
    testing: (value) => `Teste de carga: ${value} pedidos por segundo.`,
    lost: {
      warnOne: 'O teste vai desligar esta máquina.',
      warnMany: 'O teste vai desligar uma das máquinas.',
      head: 'Desligada pelo teste',
      tag: 'parou',
      downAll: (queue, errors) => `Tudo parou: ${queue} na fila, ${errors} com erro.`,
      downDynamic: (queue, errors) => `Mapa e compra pararam: ${queue} na fila, ${errors} com erro.`,
      absorbed: (others, cpu) => `As outras ${others} absorvem, a ${cpu} do processador.`,
      back: 'A máquina voltou.',
      whyOne:
        'Toda máquina para um dia, por defeito ou atualização. O teste desligou a sua, e não havia outra para atender.',
      whyMany:
        'Toda máquina para um dia, por defeito ou atualização. O teste desligou uma, e as outras seguiram atendendo.',
    },
    expired: 'Agora o cache expira inteiro, de uma vez.',
    skip: 'Ir para o resultado',
    goOn: 'Entendi, continuar',
    was: (value) => `antes, ${value}`,
    sound: { on: 'Ligar som', off: 'Desligar som' },
  },
  labels: {
    load: 'Chegando',
    queue: 'Na fila',
    cpu: 'Processador das máquinas',
    database: 'Processador do banco',
    connections: 'Conexões do banco',
    mean: 'Resposta média',
    p99: 'O 1% que mais espera (p99)',
    errors: 'Pedidos com erro',
    perSecond: 'por segundo',
    waiting: 'esperando',
    of: (used, limit) => `${used} de ${limit}`,
    ledger: {
      sold: 'Ingressos vendidos',
      refused: 'Tentativas recusadas',
      cut: 'Recusadas com lugar sobrando',
      twice: 'Cobrados duas vezes',
      late: 'Pagaram e ficaram sem ingresso',
      refunded: 'Estornados sozinhos',
      duplicated: 'Assentos com dois donos',
      locked: 'Assentos presos',
      longestWait: 'Maior espera pela confirmação',
    },
    money: 'Dinheiro',
    hours: 'Horas da equipe',
    over: (hours) => `${hours} h a mais do que a equipe tem. Vai para o ar sem ensaio.`,
    pieces: 'Peças',
    before: 'Antes',
    after: 'Depois do teste',
    gain: 'O que melhorou',
    cost: 'O que custou',
    best: 'Onde seria a melhor escolha',
    name: 'Isso se chama',
    test: 'Rodar o teste de carga',
    redo: 'Refazer',
    next: 'Seguir',
    open: 'Abrir as vendas',
  },
  rooms: {
    machine: {
      title: 'Uma máquina para tudo',
      situation: {
        start: 'Pré-venda no ar e a única máquina a 95%. Vem mais gente em minutos.',
      },
      message: 'O fã-clube já reclama de lentidão, e o rádio anuncia às 14h30. Não dá para segurar.',
      misleading: {
        start: ({ vitals }) =>
          `A média é de ${seconds(vitals.mean, 'pt')} e parece aceitável. Um em cada cem espera ${seconds(vitals.p99, 'pt')} ou mais.`,
      },
      nothing: {
        name: 'Seguir sem mexer',
        best: 'Quando o pico já passou e mexer agora traz mais risco do que esperar.',
      },
    },
    database: {
      title: 'A fila mudou de lugar',
      situation: {
        many: 'Dez máquinas folgadas e há pedidos falhando. No banco, quase tudo é gente olhando o mapa.',
        single: 'Máquina e banco folgados, e a fila cresce. No banco, quase tudo é gente olhando o mapa.',
        small:
          'A máquina está no limite, mas as consultas também esperam. Quase tudo é gente olhando o mapa.',
        choked: 'A máquina passou do teto e derruba quase tudo antes do banco. Nada aqui resolve.',
      },
      message: 'O patrocinador quer o mapa de assentos ao vivo no telão às 17h. Ele abre rápido até lá?',
      misleading: {
        many: ({ vitals }) =>
          `Processador das máquinas a ${percent(vitals.cpu)}. Por esse número, está tudo bem.`,
        single: ({ vitals }) =>
          `Máquina a ${percent(vitals.cpu)}, banco a ${percent(vitals.database)}. Ninguém parece ocupado.`,
        small: ({ vitals }) =>
          `O banco está a ${percent(vitals.database)}. Parece que o problema é só a máquina.`,
        choked: ({ vitals }) =>
          `O banco está a ${percent(vitals.database)}, folgado: o tráfego nem chega até ele.`,
      },
      nothing: {
        name: 'Seguir sem mexer',
        best: 'Quando a leitura é pouca e as conexões sobram.',
      },
    },
    payment: {
      title: 'O provedor ficou lento',
      situation: {
        dragged:
          'O provedor de pagamento passou de 0,3 s para 8 s. Compras são raras, e o mapa parou de abrir.',
        apart:
          'O provedor de pagamento passou de 0,3 s para 8 s. O mapa abre, mas a maioria das compras falha.',
        worse:
          'O provedor passou de 0,3 s para 8 s. O mapa já falhava, e agora cada compra prende uma conexão.',
        calm: 'O provedor passou de 0,3 s para 8 s. O mapa abre, mas muita gente desiste no meio da compra.',
      },
      message: 'O provedor diz que normaliza “em breve”. Enquanto isso, não pare de vender, por favor.',
      misleading: {
        dragged: () => 'O primeiro alarme é o do mapa, que não cobra ninguém.',
        apart: ({ vitals }) =>
          `Só ${percent(vitals.errors)} dos pedidos têm erro. Compras são poucas, e somem no total.`,
        worse: () => 'O alarme do mapa é o de antes. Parece o mesmo problema.',
        calm: ({ vitals }) =>
          `A média está em ${seconds(vitals.mean, 'pt')}. Quem compra espera ${seconds(PAY_SLOW, 'pt')}.`,
      },
      nothing: {
        name: 'Esperar o provedor',
        best: 'Quando há poucas compras ao mesmo tempo e conexão sobrando: é uma peça a menos para manter.',
      },
    },
    charge: {
      title: 'Cobrado duas vezes, ou por nada',
      situation: {
        queue: chargeSit('a fila reentregou.', 'Outro perdeu a reserva; o worker cobrou sem conferir.'),
        breaker: chargeSit('cortaram em 2 s, mas passou.'),
        retry: chargeSit('a segunda tentativa saiu à toa.'),
        direct: chargeSit('clicou de novo.', 'Outro fechou a página, e a cobrança passou.'),
      },
      message: 'Já tem print de fatura circulando. O jurídico quer saber se isso se repete às 20h.',
      misleading: { queue: chargeOk, breaker: chargeOk, retry: chargeOk, direct: chargeOk },
      nothing: {
        name: 'Resolver caso a caso',
        best: 'Quando são poucos por dia e alguém consegue ligar para cada um.',
      },
    },
    network: {
      title: 'Duas regiões, uma linha',
      situation: {
        plain:
          'Caiu a linha entre as regiões. O banco principal ficou de um lado; do outro vêm três em dez compras.',
        saga: 'Caiu a linha entre as regiões. O banco principal ficou de um lado; do outro vêm três em dez compras.',
      },
      message: 'A região isolada é a cidade do show. Se ela ficar sem comprar, vira notícia.',
      misleading: { plain: regionOk, saga: regionOk },
      nothing: null,
    },
    door: {
      title: 'Três vezes mais gente',
      situation: {
        many: 'A página nem abriu e a multidão já chegou. Faltam dois minutos.',
        single: 'A multidão já chegou. Sem balanceador, máquina nova não recebe ninguém.',
      },
      message: 'Estamos ao vivo, com contagem regressiva na tela. Abre às 20h em ponto, certo?',
      misleading: { many: doorOk, single: doorOk },
      nothing: null,
    },
  },
  pieces: {
    bigger: {
      name: 'Máquina maior',
      promise: 'Quase quatro vezes a potência, com o mesmo código.',
      gain: 'O processador folgou na hora, e ninguém mexeu no código.',
      cost: () =>
        'A troca reiniciou a máquina e o site saiu do ar por uns minutos. Continua sendo uma só: se ela para, tudo para.',
      concept: 'Escala vertical',
      best: 'Carga previsível, longe do teto, em um sistema que ainda não dá para dividir.',
    },
    replicas: {
      name: 'Dez réplicas e um balanceador',
      promise: 'A carga se divide, e uma delas pode cair.',
      gain: 'Com dez atendendo, perder uma custa 10% da capacidade.',
      cost: () =>
        `A sessão morava na memória: quem estava logado caiu, e ela foi para o banco. Cada réplica também pode abrir ${POOL} conexões.`,
      concept: 'Escala horizontal',
      best: 'Tráfego acima do que uma máquina aguenta, ou quando parar não é opção.',
    },
    cdn: {
      name: 'CDN',
      promise: 'Imagens e página saem de perto do público.',
      gain: 'Metade dos pedidos nem chega à máquina.',
      cost: () =>
        'O mapa e a compra mudam a cada segundo e não dá para guardar lá. Continuam chegando inteiros.',
      concept: 'Cache na borda',
      best: 'Muito acesso e pouca escrita: notícia, vitrine, página de divulgação.',
    },
    cache: {
      name: 'Cache com Redis',
      promise: 'O mapa passa a sair da memória.',
      gain: ({ has }) =>
        `De cada 20 leituras do mapa, 19 não chegam ao banco.${has('replicas') ? ' A sessão de quem está logado saiu de lá também.' : ''}`,
      cost: ({ has, expired }) =>
        `O mapa às vezes mostra um assento que acabou de sair. E o que foi guardado junto expira junto: nessa hora, ${expired.reads} leituras por segundo voltaram de uma vez${expired.errors ? ` e ${expired.errors} dos pedidos falharam` : has('copy') ? ', e a réplica de leitura segurou' : ', levando o banco quase ao limite'}.`,
      concept: 'Cache stampede, quando tudo expira de uma vez',
      best: 'Leitura muito repetida, em que um dado de segundos atrás não machuca. A venda continua no banco.',
    },
    copy: {
      name: 'Réplica de leitura',
      promise: 'Um segundo banco, só para o mapa.',
      gain: 'Leitura de um lado, venda do outro. O mapa não gasta conexão do banco principal.',
      cost: () => 'A cópia chega com atraso. É mais um banco para pagar e vigiar, e ele também tem teto.',
      concept: 'Atraso de replicação',
      best: 'Consultas variadas e pesadas, como relatório e busca, que um cache quase nunca acerta.',
    },
    connections: {
      name: 'Mais conexões',
      promise: 'O banco aceita 500, e cada máquina abre até 50.',
      gain: 'O limite subiu na hora, sem comprar nada.',
      cost: () =>
        'Subiu o limite, não a capacidade. Cada conexão ocupa memória e disputa os mesmos 16 núcleos do banco.',
      concept: 'Contenção',
      best: 'Uma ou duas máquinas esperando conexão com o banco ocioso.',
    },
    pooler: {
      name: 'Conexões compartilhadas',
      promise: 'Todas as máquinas dividem as mesmas 100.',
      gain: 'Ninguém é recusado na porta do banco. Quem chega espera a vez.',
      cost: () => 'O trabalho do banco é o mesmo, só entra em ordem. E é mais uma peça que pode parar.',
      concept: 'Connection pooler',
      best: 'Muitas máquinas, consultas curtas e um banco que ainda tem folga.',
    },
    retry: {
      name: 'Tentar de novo',
      promise: 'Desiste em 2 s e tenta até três vezes.',
      gain: 'Recupera a cobrança que falha à toa, umas 3 em cada 100.',
      cost: ({ has }) =>
        has('breaker')
          ? 'As três camadas tentam três vezes cada. O circuit breaker protege o provedor, mas elas seguem retentando o erro na aplicação.'
          : `A biblioteca, o serviço e a entrada tentam três vezes cada. Uma compra vira até ${STORM} chamadas a quem já estava lento.`,
      concept: 'Retry storm',
      best: 'Falha rara e curta, com uma camada só tentando e um limite para parar.',
    },
    breaker: {
      name: 'Parar de chamar quem não responde',
      promise: 'Depois de algumas falhas, nem tenta. Testa de vez em quando.',
      gain: 'A compra não segura mais conexão nem lugar na aplicação esperando o provedor.',
      cost: ({ has }) =>
        has('queue')
          ? 'Enquanto o provedor não volta, o worker também para. Ninguém é recusado, mas a confirmação atrasa.'
          : 'Enquanto o provedor não volta, quase toda compra é recusada na hora.',
      concept: 'Circuit breaker',
      best: 'Dependência que falha por minutos e um resto do sistema que vive sem ela.',
    },
    queue: {
      name: 'Fila e worker',
      promise: 'A compra entra na fila, e a cobrança acontece depois.',
      gain: 'A compra solta a conexão na hora. O pico vira espera.',
      cost: () =>
        'A resposta agora é “processando”. A mesma mensagem pode chegar duas vezes, e o worker cobra sem conferir se a reserva ainda vale.',
      concept: 'Processamento assíncrono, com entrega ao menos uma vez',
      best: 'O que pode terminar depois sem ninguém parado na tela: nota, e-mail, relatório.',
    },
    key: {
      name: 'Uma chave por compra',
      promise: 'Repetir a cobrança não cobra de novo.',
      gain: 'A chave é gravada antes e vai junto com a cobrança. Se ela se repete, o provedor devolve a primeira resposta.',
      cost: () =>
        'O provedor precisa aceitar a chave, e as nossas precisam ser guardadas. Não ajuda quem pagou tarde: aquela cobrança era uma só.',
      concept: 'Idempotência',
      best: 'Tudo o que pode se repetir: fila, webhook, clique duplo, timeout.',
    },
    saga: {
      name: 'Estorno automático',
      promise: 'Pagou e ficou sem assento, o dinheiro volta sozinho.',
      gain: 'Ninguém fica com uma cobrança sem ingresso.',
      cost: ({ has }) =>
        has('key')
          ? 'A pessoa recebe o dinheiro, não o lugar. E o próprio estorno pode falhar e precisa ser acompanhado.'
          : 'A pessoa recebe o dinheiro, não o lugar. E quem foi cobrado duas vezes continua assim: para o estorno, a compra deu certo.',
      concept: 'Saga, com ação compensatória',
      best: 'Etapas em sistemas diferentes, sem um rollback que alcance todos.',
    },
    forever: {
      name: 'Reserva sem prazo',
      promise: 'Quem reservou não perde o lugar.',
      gain: 'O pagamento atrasado encontra o assento no lugar.',
      cost: () =>
        'Na multidão, muita gente abre abas ou desiste e some. Os assentos ficam presos, e quem chega depois ouve esgotado.',
      concept: 'Lock sem prazo',
      best: 'Pouca gente, lugar sobrando e alguém para ligar para quem sumiu.',
    },
    refuse: {
      name: 'Recusar no lado isolado',
      promise: 'Sem falar com o banco principal, não vende.',
      gain: 'Nenhum assento ganhou dois donos.',
      cost: () => 'Três em cada dez compradores ouviram não, com lugar sobrando.',
      concept: 'Consistência durante a partição, o C do CAP',
      best: 'Quando desfazer custa mais do que perder a venda: assento marcado, leito, saldo.',
    },
    both: {
      name: 'Vender dos dois lados',
      promise: 'Cada região vende com o mapa que tem.',
      gain: 'A queda da linha não recusou ninguém.',
      cost: ({ has }) =>
        has('saga')
          ? 'Os dois lados venderam alguns assentos iguais. O estorno das 18h devolve o dinheiro, mas alguém fica sem lugar.'
          : 'Os dois lados venderam alguns assentos iguais. Quando a linha volta, alguém concilia um por um.',
      concept: 'Disponibilidade durante a partição, o A do CAP',
      best: 'Quando perder a venda custa mais do que pedir desculpa: pista sem lugar marcado, carrinho de loja.',
    },
    quota: {
      name: 'Dividir os assentos antes',
      promise: 'Cada região vende só a parte dela.',
      gain: 'As duas vendem sem se falar, e nenhum assento se repete.',
      cost: () =>
        'A divisão é um palpite: 40% dos lugares para uma região que traz 30% das compras. Uma esgota, a outra sobra.',
      concept: 'Escrow: repartir o estoque para decidir sem conversar',
      best: 'Estoque que dá para dividir e uma demanda por região já conhecida.',
    },
    open: {
      name: 'Abrir para todos',
      promise: 'Todo mundo entra às 20h.',
      gain: 'Ninguém espera do lado de fora.',
      cost: () => 'É três vezes a carga que você testou. Quem recebe erro atualiza a página e volta a somar.',
      concept: 'Thundering herd',
      best: 'Sistema já testado com folga acima do maior pico.',
    },
    waiting: {
      name: 'Sala de espera',
      promise: `Entram ${n(FORECAST)} pedidos por segundo. O resto vê a própria posição.`,
      gain: 'A carga volta a ser a que você testou.',
      cost: () =>
        'A espera fica à vista, parte desiste fora, e vender tudo demora mais. E tomou 3 horas da equipe.',
      concept: 'Controle de admissão',
      best: 'Muita gente para pouco estoque, com hora marcada.',
    },
    machines: {
      name: 'Subir mais dez máquinas',
      promise: `O dobro de máquinas, prontas às ${at(WARMUP)}.`,
      gain: 'As máquinas ganham folga quando as novas entram.',
      cost: ({ has }) =>
        has('pooler')
          ? `Os primeiros ${WARMUP} minutos são sem elas. O banco não recebe conexão nova, nem ganha capacidade.`
          : `Os primeiros ${WARMUP} minutos são sem elas. E cada uma chega pedindo conexões ao mesmo banco.`,
      concept: 'Autoscaling',
      best: 'Pico que cresce aos poucos e um limite que está mesmo nas máquinas.',
    },
  },
  nodes: {
    crowd: 'Público',
    gate: 'Sala de espera',
    cdn: 'CDN',
    balancer: 'Balanceador',
    app: 'Aplicação',
    cache: 'Cache',
    pooler: 'Conexões compartilhadas',
    database: 'Banco principal',
    copy: 'Réplica de leitura',
    queue: 'Fila',
    worker: 'Worker',
    breaker: 'Circuit breaker',
    payment: 'Provedor de pagamento',
    keys: 'Chaves de compra',
    saga: 'Estorno',
    'far-app': 'Segunda região',
    'far-seats': 'Assentos da segunda região',
  },
  refusals: {
    full: 'Cabem duas peças aqui. Tire uma para trocar.',
    money: 'Não cabe no dinheiro que sobrou.',
    balancer: 'Sem balanceador, máquina nova não recebe ninguém.',
  },
  idle: {
    front: {
      replicas: 'Um balanceador com uma máquina atrás só repassa a fila.',
      breaker: 'Na entrada, ele desligaria o site inteiro por causa do pagamento.',
      queue: 'Na entrada, a fila segura gente. A compra continuaria esperando o provedor.',
      retry: 'Na entrada, tentar de novo repete a compra inteira, e não só a cobrança.',
      key: 'Aqui ela barra o clique duplo. A cobrança também se repete depois, entre o sistema e o provedor.',
    },
    app: {
      cdn: 'Dentro da aplicação, o pedido já chegou. A CDN fica antes, perto do público.',
      waiting: 'Aqui a multidão já entrou.',
    },
    read: { copy: 'Ela copia do banco principal, então fica ao lado dele.' },
    door: { cache: 'Por aqui também passa a venda, e venda não se decide por cópia.' },
    side: { pooler: 'Ao lado do banco ninguém passa por ele.' },
    charge: { saga: 'Antes da cobrança ainda não há o que desfazer.' },
    seat: { key: 'Aqui ela protege a reserva. Quem se repete é a cobrança.' },
    gate: { machines: 'Máquina na entrada não atende ninguém.' },
  },
  idleWires: {
    queue: 'Sem a fila no meio, a compra espera o worker como esperava o provedor.',
    key: 'O provedor não lê a nossa tabela: ele recebe a chave junto com a cobrança. Ligue quem cobra.',
    saga: 'Avisar a aplicação não devolve nada. O dinheiro está no provedor.',
  },
  wire: {
    queue: 'Puxe da aplicação até a fila, e do worker até o provedor.',
    key: 'Puxe de quem faz a cobrança até as chaves.',
    saga: 'Puxe do banco, onde a reserva venceu, até o estorno. Dele, até o provedor.',
  },
  results: {
    fine: ({ vitals }) => `Passou. O 1% que mais espera leva ${seconds(vitals.p99, 'pt')}, e nada falhou.`,
    spared: () => 'O mapa e o resto do site funcionam.',
    expiredLater: ({ vitals }) =>
      `Passou no teste, mas falhou quando o cache expirou: ${percent(vitals.errors)} dos pedidos.`,
    cpu: ({ vitals, machines }) =>
      `${machines === 1 ? 'A máquina chegou' : 'As máquinas chegaram'} ao teto. ${fail(vitals)}`,
    down: () => 'A máquina parou, e não há outra.',
    'refused-connections': ({ vitals }) =>
      `As máquinas pediram ${n(vitals.connections.asked)} conexões e o banco aceita ${n(vitals.connections.limit)}. ${fail(vitals)}`,
    pool: ({ vitals }) =>
      `As ${cap(vitals.connections)} conexões do pool estão em uso e o resto espera, com o banco a ${percent(vitals.database)}. ${fail(vitals)}`,
    reads: ({ vitals, demand }) =>
      `O mapa ainda sai do banco e pede ${timesOver(demand.main)}. ${fail(vitals)}`,
    expired: ({ vitals }) => `O cache expirou e o banco recebeu tudo de uma vez. ${fail(vitals)}`,
    copy: ({ vitals }) => `A réplica de leitura chegou ao teto dela. ${fail(vitals)}`,
    contention: ({ vitals }) =>
      `Há ${n(vitals.connections.used)} conexões ativas disputando o mesmo processador, a ${percent(vitals.database)}. ${fail(vitals)}`,
    held: ({ vitals, map }) =>
      `Cada compra prende uma conexão por ${PAY_SLOW} s, e só há ${cap(vitals.connections)}. ${mapToo(map)}`,
    storm: ({ map }) => `Cada compra virou até ${STORM} chamadas, e todas prendem conexão. ${mapToo(map)}`,
    threads: ({ vitals, demand }) =>
      `A aplicação segura ${n(vitals.threads.limit)} pedidos ao mesmo tempo, e as compras em espera pedem ${n(demand.threads)} lugares. Nem o mapa escapa: ${fail(vitals)}`,
  },
  purchases: (share, queued) => {
    const passed = Math.round(share * 100);
    if (queued)
      return passed === 100
        ? 'Todas as compras entram na fila.'
        : `De cada 100 compras, ${passed} entram na fila.`;
    return passed > 1
      ? `De cada 100 compras, ${passed} passam.`
      : `De cada 100 compras, ${passed ? 'só 1' : 'nenhuma'} passa.`;
  },
  outage: {
    one: 'O teste desligou a máquina de propósito, e o site saiu do ar.',
    oneFine: ({ vitals }) =>
      `Aguentou a carga (p99 de ${seconds(vitals.p99, 'pt')}), mas o teste desligou a máquina e o site saiu do ar.`,
    many: 'O teste desligou uma máquina de propósito, e as outras nove absorveram.',
  },
  ledger: (ledger, room) =>
    room === 'charge'
      ? `Em 20 minutos de teste, ${n(ledger.twice)} cobrados duas vezes e ${n(ledger.late)} pagaram sem receber ingresso.${ledger.refunded >= 1 ? ` ${n(ledger.refunded)} foram estornados sozinhos.` : ''}${ledger.locked >= 1 ? ` ${n(ledger.locked)} assentos ficaram presos.` : ''}`
      : `Em 20 minutos de teste, ${n(ledger.sold)} ingressos vendidos e ${n(ledger.duplicated)} assentos com dois donos.${
          ledger.refused - ledger.cut >= 1
            ? ` Com a linha inteira, ${n(ledger.refused - ledger.cut)} tentativas já falhariam por outros limites.`
            : ''
        }`,
  ledgerVerdict: (ledger, room) => {
    if (room === 'charge') {
      if (ledger.twice >= 1 && ledger.late >= 1)
        return `Ainda há cobranças indevidas: ${n(ledger.twice)} em dobro e ${n(ledger.late)} sem ingresso.`;
      if (ledger.twice >= 1) return `${n(ledger.twice)} clientes ainda foram cobrados duas vezes.`;
      if (ledger.late >= 1) return `${n(ledger.late)} pessoas ainda pagaram e ficaram sem ingresso.`;
      if (ledger.refunded >= 1)
        return `Nenhuma cobrança indevida ficou de pé, mas ${n(ledger.refunded)} pessoas pagaram e foram estornadas sem ingresso.`;
      if (ledger.locked >= 1)
        return `Nenhuma cobrança indevida, mas ${n(ledger.locked)} assentos ficaram presos sem venda.`;
      return 'Nenhuma cobrança indevida e nenhum assento preso.';
    }
    if (ledger.duplicated >= 1) return `${n(ledger.duplicated)} assentos foram vendidos para duas pessoas.`;
    if (ledger.cut >= 1)
      return `Nenhum assento duplicado, mas ${n(ledger.cut)} tentativas ficaram sem comprar com lugar sobrando.`;
    return `${n(ledger.sold)} ingressos vendidos sem duplicar assento.`;
  },
};
