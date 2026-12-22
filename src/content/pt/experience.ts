import type { Experience, Tradeoff } from '../types';

export const workIntro =
  'Padrão de projeto entra quando resolve um problema que já existe: Strangler Fig para migrar sem parar, Saga para desfazer, Circuit Breaker para parar de insistir, Repository para isolar o banco. As demonstrações desta seção são modelos ilustrativos e não reproduzem os sistemas reais.';

export const experiences: Experience[] = [
  {
    role: 'Tech Lead',
    organization: 'Laboratório de software da UFPE',
    period: 'abril de 2026 até hoje',
    summary:
      'Lidero a concepção técnica e o desenvolvimento de um gestor de trilhas de aprendizagem para uma instituição de ensino do setor público, com público de mais de 10 mil usuários. São três partes: backend modular em NestJS, frontend em React e plugin Moodle em PHP.',
    highlights: [
      {
        title: 'O mesmo evento pode chegar duas vezes',
        paragraphs: [
          'Moodle e backend precisam concordar sobre o progresso de cada pessoa, e a rede entre eles falha. Projetei a integração nos dois sentidos com webhooks assinados, processamento idempotente, sincronização assíncrona e reconciliação de eventos.',
          'Quem recebe confere a assinatura, reconhece o que já processou e não repete o efeito.',
        ],
        exhibit: 'webhook',
      },
      {
        title: 'A regra da instituição desenha o sistema',
        paragraphs: [
          'A solução partiu do estudo das regras de negócio e dos processos que já existiam. Priorizei caber na operação atual, conversar com os sistemas em uso e não criar trabalho novo para quem opera.',
          'Defini a arquitetura do backend com NestJS, TypeORM, Oracle e Repository Pattern. As decisões ficam registradas em documentos curtos (ADRs), e a equipe trabalha com SOLID, Git Flow e testes unitários.',
        ],
      },
      {
        title: 'Do código à infraestrutura',
        paragraphs: [
          'Além de coordenar entregas e sprints, programo nas três partes e defini a infraestrutura com Docker, Kubernetes e Nginx como proxy reverso. Foi o primeiro serviço integrado ao Kubernetes da instituição.',
          'Também defini a arquitetura da camada analítica e oriento a integração entre as equipes de desenvolvimento e de dados.',
        ],
      },
    ],
    technologies: [
      'NestJS',
      'React',
      'TypeScript',
      'PHP',
      'Moodle',
      'Oracle',
      'TypeORM',
      'Docker',
      'Kubernetes',
      'Nginx',
    ],
  },
  {
    role: 'Engenheiro de software back-end',
    organization: 'Empresa de software',
    period: 'setembro de 2025 até hoje',
    summary:
      'Desenvolvo e mantenho um sistema em PHP que está em produção e não pode parar. O trabalho é dar a ele uma estrutura melhor sem interromper quem usa.',
    highlights: [
      {
        title: 'Substituir por partes, com a produção no ar',
        paragraphs: [
          'Uma reescrita completa concentra todo o risco em um dia. Em vez disso, migro as regiões mais sensíveis do monólito aos poucos, com o Strangler Fig Pattern: a parte nova assume o tráfego, a antiga sai de cena, e a produção segue no ar.',
        ],
        exhibit: 'strangler',
      },
      {
        title: 'IA que pode falhar sem derrubar o resto',
        paragraphs: [
          'Um provedor de LLM é um sistema de terceiros: demora, estoura o tempo e às vezes sai do ar. Integrei recursos de IA como uma Saga curta: o crédito é cobrado e confirmado antes da chamada e, se ela falha, uma transação de compensação o devolve.',
          'Assim o banco não fica preso numa transação aberta enquanto a IA responde, e ninguém paga por uma resposta que não veio.',
        ],
        exhibit: 'saga',
      },
      {
        title: 'O rápido não espera atrás do lento',
        paragraphs: [
          'Com uma fila só, uma mensagem de poucos segundos espera atrás de tarefas de meio minuto. Separei as vagas: as tarefas curtas ganharam quatro só para elas. Em ambiente de teste, vinte mensagens que chegavam atrás de oito tarefas pesadas passaram de 77 para 15 segundos.',
          'O processo que distribui o trabalho também passou a parar sem abandonar tarefa. Ao voltar, ele decide o que refazer e deixa de fora o que teria efeito duplicado. Em dezembro de 2026, as duas mudanças estão em revisão pela equipe.',
        ],
        exhibit: 'lanes',
      },
      {
        title: 'Quando uma máquina não basta',
        paragraphs: [
          'Uma máquina só tem teto. O que passa dele vai para um contêiner na nuvem, sem que a nuvem vire uma dependência: depois de duas falhas do serviço em um minuto, um circuit breaker para de chamá-lo por dois minutos e o trabalho volta para a máquina local. Erro do próprio pedido não conta como falha do serviço.',
          'As vagas são travas de arquivo (flock), porque o kernel as solta quando o processo morre, até por SIGKILL. Nenhuma fica presa e não há mais um serviço para operar. Em dezembro de 2026, está em revisão, desligado por padrão.',
        ],
        exhibit: 'overflow',
      },
      {
        title: 'Duas operações, uma ordem só',
        paragraphs: [
          'Créditos de uso vencem em datas diferentes. O consumo começa pelo que vence antes, e um estorno devolve cada unidade ao lote de onde ela saiu. O consumo travava a conta e depois os lotes; o estorno fazia o contrário, e duas operações simultâneas da mesma pessoa podiam ficar uma esperando a outra.',
          'Escrevi primeiro o teste que mostrava a inversão. A correção foi uma convenção: todo fluxo trava na mesma ordem.',
        ],
        exhibit: 'locks',
      },
      {
        title: 'Escalar só o que precisa',
        paragraphs: [
          'Montei um cluster Kubernetes (K3s) com rede, ingress e monitoramento de CPU, memória e E/S, e desacoplei módulos críticos do monólito em serviços que ganham ou perdem réplicas conforme a carga (HPA).',
        ],
      },
      {
        title: 'Mais de um milhão de arquivos',
        paragraphs: [
          'Diretórios com mais de um milhão de arquivos deixavam lenta a primeira leitura no Ext4. Reestruturei a organização das pastas, o que reduziu esse gargalo e melhorou as rotinas de backup com rsync.',
        ],
      },
      {
        title: 'Um processo em vez de 167',
        paragraphs: [
          'Nos envios em lote, cada mensagem enfileirada acordava um processo novo. Só um conseguia a trava da fila; os outros esperavam cinco segundos e saíam. Em simulação com 300 mensagens, isso chegou a 167 processos vivos e 4,1 GB de memória. Passei a enfileirar tudo e acordar a fila uma vez, no fim: 1 processo e 24 MB.',
        ],
      },
      {
        title: 'Várias versões do mesmo script',
        paragraphs: [
          'Redesenhei o gerenciador de tarefas assíncronas para guardar a versão do script em uma coluna no MariaDB. Assim dá para executar versões diferentes lado a lado e testar um script novo com facilidade.',
        ],
      },
    ],
    technologies: [
      'PHP',
      'MariaDB',
      'Kubernetes (K3s)',
      'Linux',
      'Python',
      'Shell Script',
      'OpenStack',
      'APIs de LLMs',
    ],
  },
  {
    role: 'Desenvolvedor back-end e Product Owner',
    organization: 'Parceria do CIn-UFPE com a Prefeitura do Recife',
    period: 'novembro de 2024 a abril de 2025',
    summary:
      'Desenvolvi, com a equipe, a API REST do CInbora Transparecer, portal de transparência de ONGs, em Node.js e TypeScript: autenticação JWT, validação de dados, arquivos no Amazon S3, testes com Jest, documentação em Swagger e integração contínua no GitHub Actions. Como Product Owner, cuidei das sprints e das tarefas.',
    highlights: [],
    technologies: ['Node.js', 'TypeScript', 'Fastify', 'Prisma', 'MongoDB', 'JWT', 'Jest', 'Swagger', 'AWS S3'],
  },
];

export const patterns = ['Strangler Fig', 'Saga', 'Circuit Breaker', 'Repository'];

export const tradeoffs: Tradeoff[] = [
  { choice: 'Strangler Fig', gains: 'migrar sem parar', pays: 'antigo e novo convivendo' },
  { choice: 'Saga', gains: 'não prender o banco', pays: 'escrever a compensação' },
  { choice: 'Redis', gains: 'ranking, chat e trava', pays: 'memória cara, dado volátil' },
];
