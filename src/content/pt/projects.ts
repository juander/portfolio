import type { Project, Topology } from '../types';

export const projects: Project[] = [
  {
    id: 'fitcore',
    name: 'FitCore',
    kind: 'Projeto acadêmico em equipe',
    period: 'junho a agosto de 2025',
    summary: 'Gestão de academias em microsserviços que conversam por eventos.',
    problem:
      'Cadastro, treino, finanças e análise mudam em ritmos diferentes. Um cadastro não pode falhar porque o financeiro está fora do ar.',
    contribution:
      'Escrevi os serviços de usuários, treinos, finanças, análise de dados e IA, a maior parte da infraestrutura e parte do serviço de autenticação. Gateway, pagamento e reconhecimento facial foram feitos principalmente por colegas.',
    decisions: [
      'RabbitMQ entre usuários, finanças e análise: quem publica não espera quem consome.',
      'Kotlin com Spring Boot em usuários, autenticação e treinos; Python com FastAPI em finanças, análise e IA.',
      'Um banco analítico separado do transacional, lido pelo Grafana. O serviço de análise o alimenta a partir dos eventos.',
      'Modelos simples na parte de IA: regressão logística para o sentimento dos comentários e Prophet para a previsão de lucro, com dados simulados.',
    ],
    outcome: 'Os oito serviços de backend e a infraestrutura estão descritos em um único Docker Compose.',
    technologies: [
      'Kotlin',
      'Spring Boot',
      'Python',
      'FastAPI',
      'RabbitMQ',
      'PostgreSQL',
      'MinIO',
      'Prometheus',
      'Grafana',
      'Docker Compose',
    ],
    links: [
      { label: 'Serviço de usuários', href: 'https://github.com/juander/user-service' },
      { label: 'Serviço de treinos', href: 'https://github.com/juander/training-service' },
      { label: 'Serviço de análise', href: 'https://github.com/juander/analytics-consumer' },
    ],
  },
  {
    id: 'votacao',
    name: 'Uma votação, três protocolos',
    kind: 'Projeto acadêmico em dupla',
    period: 'novembro e dezembro de 2025',
    summary: 'O mesmo problema resolvido em TCP, em UDP e em AMQP com RabbitMQ, para comparar o custo de cada escolha.',
    problem:
      'Vários clientes votam ao mesmo tempo e todos precisam ver o resultado. Um cliente lento não pode travar os outros.',
    contribution:
      'Fui o autor principal das versões em TCP e UDP. Na versão com RabbitMQ, evoluí a base do meu colega com um grupo de workers e conexões compartilhadas no teste de carga.',
    decisions: [
      'Em TCP, uma goroutine por cliente e dois modos de envio: um segura a trava durante a escrita, o outro copia o estado e escreve fora dela. O teste de carga inclui um cliente que nunca lê, para mostrar o primeiro travando.',
      'Em UDP, número de sequência para medir perda e uma fila que descarta quando enche.',
      'Com RabbitMQ, uma exchange direta para os votos e uma fanout para o resultado.',
    ],
    technologies: ['Go', 'TCP', 'UDP', 'RabbitMQ'],
    links: [
      { label: 'Versão em TCP', href: 'https://github.com/yLukas077/tcp-vote' },
      { label: 'Versão em UDP', href: 'https://github.com/juander/udp-vote' },
      { label: 'Versão com RabbitMQ', href: 'https://github.com/yLukas077/rabbit-net' },
    ],
  },
  {
    id: 'cinbora',
    name: 'CInbora Transparecer',
    kind: 'Projeto institucional em equipe',
    period: 'novembro de 2024 a abril de 2025',
    summary: 'API do portal de transparência de ONGs, parceria do CIn-UFPE com a Prefeitura do Recife.',
    problem:
      'Dar a qualquer pessoa um lugar claro para ver quais são as ONGs do Recife e que ações elas realizam.',
    contribution:
      'Desenvolvi parte do backend, com destaque para cache, arquivos no S3, injeção de dependência e Docker, e fui o Product Owner da equipe.',
    decisions: [
      'Módulos em camadas de domínio, aplicação e infraestrutura, com injeção de dependência.',
      'Arquivos enviados ao S3 pelo backend, com nome único.',
      'Cache só para leitura. Testamos Redis, e a versão final usa memória local.',
    ],
    outcome: 'Testes dos controladores com Jest rodando a cada mudança no GitHub Actions.',
    technologies: ['Node.js', 'TypeScript', 'Fastify', 'Prisma', 'MongoDB', 'AWS S3', 'Jest'],
    links: [
      { label: 'Código', href: 'https://github.com/juander/cinbora-impactar-transparencia' },
    ],
  },
  {
    id: 'redis',
    name: 'Redis Applications',
    kind: 'Projeto pessoal',
    period: 'julho de 2025',
    summary: 'Um terminal em Python para entender quando o Redis é a resposta certa e quando não é.',
    problem:
      'Redis costuma ser tratado como sinônimo de cache. O projeto explora o que mais ele resolve e quanto custa.',
    contribution: 'Projeto feito por mim durante a disciplina de Banco de Dados.',
    decisions: [
      'Ranking em tempo real com Sorted Sets e chat com Pub/Sub.',
      'Trava com expiração para controlar acesso concorrente, contando com a atomicidade dos comandos.',
      'Avaliação do que se paga por isso: memória cara, dado volátil e consistência com o banco principal.',
    ],
    technologies: ['Python', 'Redis', 'Docker'],
    links: [{ label: 'Código', href: 'https://github.com/juander/redis-applications' }],
  },
  {
    id: 'medicalsoft',
    name: 'MedicalSoft',
    kind: 'Projeto acadêmico em dupla',
    period: 'janeiro e fevereiro de 2025',
    summary: 'Sistema desktop de gestão de clínicas em C++ com Qt.',
    problem: 'Pacientes, colaboradores e agenda de uma clínica em um programa que roda sem internet.',
    contribution: 'Dividi o desenvolvimento com um colega, cada um com cerca de metade dos commits.',
    decisions: [
      'Entidades em hierarquia de classes e comunicação entre janelas com sinais e slots.',
      'SQLite com consultas parametrizadas.',
    ],
    outcome: 'Tem instalador e página publicada.',
    technologies: ['C++', 'Qt', 'CMake', 'SQLite'],
    links: [
      { label: 'Código', href: 'https://github.com/juander/medicalsoft' },
      { label: 'Página do projeto', href: 'https://juander.github.io/medicalsoft/' },
    ],
  },
];

/** Topologia conferida no código dos serviços. Só entram eventos que têm publicador e consumidor. */
export const fitcoreTopology: Topology = {
  nodes: [
    { id: 'gateway', label: 'Gateway', group: 'borda', language: 'Kotlin', note: 'Encaminha autenticação e finanças, entre outros. Confere o JWT, menos no login, no cadastro e no pagamento.' },
    { id: 'auth', label: 'Autenticação', group: 'dominio', language: 'Kotlin', note: 'Emite o JWT.' },
    { id: 'user', label: 'Usuários', group: 'dominio', language: 'Kotlin', note: 'Alunos e funcionários. É quem mais publica eventos.' },
    { id: 'training', label: 'Treinos', group: 'dominio', language: 'Kotlin', note: 'Treinos e exercícios. Não usa mensageria.' },
    { id: 'finance', label: 'Finanças', group: 'dominio', language: 'Python', note: 'Despesas e pagamento de funcionários.' },
    { id: 'analytics', label: 'Análise', group: 'dados', language: 'Python', note: 'Consome os eventos e consolida no banco analítico.' },
    { id: 'ai', label: 'IA', group: 'dados', language: 'Python', note: 'Sentimento dos comentários e previsão de lucro.' },
    { id: 'warehouse', label: 'Banco analítico', group: 'infra', language: 'PostgreSQL', note: 'Separado do banco transacional.' },
    { id: 'grafana', label: 'Grafana', group: 'infra', note: 'Painéis sobre o banco analítico.' },
  ],
  events: [
    {
      id: 'employee-created',
      label: 'Funcionário cadastrado',
      description: 'Usuários publica uma vez. Finanças e Análise recebem cada um a sua cópia, na própria fila.',
      from: 'user',
      to: ['finance', 'analytics'],
    },
    {
      id: 'employee-status',
      label: 'Situação do funcionário alterada',
      description: 'Finanças avisa Usuários, que ativa ou desativa o funcionário.',
      from: 'finance',
      to: ['user'],
    },
    {
      id: 'employee-paid',
      label: 'Funcionário pago',
      description: 'Finanças publica o pagamento e Análise o registra no banco analítico.',
      from: 'finance',
      to: ['analytics'],
    },
    {
      id: 'role-changed',
      label: 'Cargo alterado',
      description: 'Usuários publica a mudança e Finanças atualiza o que depende do cargo.',
      from: 'user',
      to: ['finance'],
    },
    {
      id: 'student-created',
      label: 'Aluno cadastrado',
      description: 'Usuários publica o cadastro e Análise o consolida.',
      from: 'user',
      to: ['analytics'],
    },
  ],
};
