import type { Project, Topology } from '../types';

export const projects: Project[] = [
  {
    id: 'fitcore',
    name: 'FitCore',
    kind: 'Academic team project',
    period: 'June to August 2025',
    summary: 'Gym management in microservices that talk through events.',
    problem:
      'Sign-up, training, finance and analytics change at different paces. A sign-up cannot fail because finance is down.',
    contribution:
      'I wrote the user, training, finance, data analysis and AI services, most of the infrastructure and part of the authentication service. The gateway, payment and facial recognition were built mainly by teammates.',
    decisions: [
      'RabbitMQ between users, finance and analytics: the publisher does not wait for the consumer.',
      'Kotlin with Spring Boot for users, authentication and training; Python with FastAPI for finance, analytics and AI.',
      'An analytics database separate from the transactional one, read by Grafana. The analytics service feeds it from the events.',
      'Simple models on the AI side: logistic regression for comment sentiment and Prophet for profit forecasting, with simulated data.',
    ],
    outcome: 'The eight backend services and the infrastructure are described in a single Docker Compose.',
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
      { label: 'User service', href: 'https://github.com/juander/user-service' },
      { label: 'Training service', href: 'https://github.com/juander/training-service' },
      { label: 'Analytics service', href: 'https://github.com/juander/analytics-consumer' },
    ],
  },
  {
    id: 'votacao',
    name: 'One vote, three protocols',
    kind: 'Academic project in a pair',
    period: 'November and December 2025',
    summary: 'The same problem solved in TCP, in UDP and in AMQP with RabbitMQ, to compare the cost of each choice.',
    problem:
      'Many clients vote at the same time and all of them need to see the result. A slow client cannot block the others.',
    contribution:
      'I was the main author of the TCP and UDP versions. In the RabbitMQ version, I evolved my teammate’s base with a worker pool and shared connections in the load test.',
    decisions: [
      'In TCP, one goroutine per client and two sending modes: one holds the lock during the write, the other copies the state and writes outside it. The load test includes a client that never reads, to show the first one blocking.',
      'In UDP, sequence numbers to measure loss and a queue that drops when it fills up.',
      'With RabbitMQ, a direct exchange for the votes and a fanout one for the result.',
    ],
    technologies: ['Go', 'TCP', 'UDP', 'RabbitMQ'],
    links: [
      { label: 'TCP version', href: 'https://github.com/yLukas077/tcp-vote' },
      { label: 'UDP version', href: 'https://github.com/juander/udp-vote' },
      { label: 'RabbitMQ version', href: 'https://github.com/yLukas077/rabbit-net' },
    ],
  },
  {
    id: 'cinbora',
    name: 'CInbora Transparecer',
    kind: 'Institutional team project',
    period: 'November 2024 to April 2025',
    summary: 'API of the NGO transparency portal, a partnership between CIn-UFPE and the City of Recife.',
    problem: 'Give anyone a clear place to see which NGOs work in Recife and what they do.',
    contribution:
      'I developed part of the backend, mainly caching, files on S3, dependency injection and Docker, and was the team’s Product Owner.',
    decisions: [
      'Modules in domain, application and infrastructure layers, with dependency injection.',
      'Files sent to S3 by the backend, with a unique name.',
      'Cache for reads only. We tested Redis, and the final version uses local memory.',
    ],
    outcome: 'Controller tests with Jest running on every change in GitHub Actions.',
    technologies: ['Node.js', 'TypeScript', 'Fastify', 'Prisma', 'MongoDB', 'AWS S3', 'Jest'],
    links: [{ label: 'Code', href: 'https://github.com/juander/cinbora-impactar-transparencia' }],
  },
  {
    id: 'redis',
    name: 'Redis Applications',
    kind: 'Personal project',
    period: 'July 2025',
    summary: 'A Python terminal app to understand when Redis is the right answer and when it is not.',
    problem:
      'Redis is often treated as a synonym for cache. The project explores what else it solves and what it costs.',
    contribution: 'Built by me during the Databases course.',
    decisions: [
      'Real-time leaderboard with Sorted Sets and chat with Pub/Sub.',
      'A lock with expiration to control concurrent access, relying on the atomicity of the commands.',
      'An assessment of the price: expensive memory, volatile data and consistency with the main database.',
    ],
    technologies: ['Python', 'Redis', 'Docker'],
    links: [{ label: 'Code', href: 'https://github.com/juander/redis-applications' }],
  },
  {
    id: 'medicalsoft',
    name: 'MedicalSoft',
    kind: 'Academic project in a pair',
    period: 'January and February 2025',
    summary: 'Desktop clinic management system in C++ with Qt.',
    problem: 'Patients, staff and the schedule of a clinic in a program that runs without internet.',
    contribution: 'I split the development with a colleague, each with about half of the commits.',
    decisions: [
      'Entities in a class hierarchy and communication between windows with signals and slots.',
      'SQLite with parameterized queries.',
    ],
    outcome: 'It has an installer and a published page.',
    technologies: ['C++', 'Qt', 'CMake', 'SQLite'],
    links: [
      { label: 'Code', href: 'https://github.com/juander/medicalsoft' },
      { label: 'Project page', href: 'https://juander.github.io/medicalsoft/' },
    ],
  },
];

/** Mesma topologia da versão em português: os ids não mudam. */
export const fitcoreTopology: Topology = {
  nodes: [
    { id: 'gateway', label: 'Gateway', group: 'borda', language: 'Kotlin', note: 'Routes authentication and finance, among others. Checks the JWT, except on login, sign-up and payment.' },
    { id: 'auth', label: 'Authentication', group: 'dominio', language: 'Kotlin', note: 'Issues the JWT.' },
    { id: 'user', label: 'Users', group: 'dominio', language: 'Kotlin', note: 'Students and employees. Publishes the most events.' },
    { id: 'training', label: 'Training', group: 'dominio', language: 'Kotlin', note: 'Workouts and exercises. Does not use messaging.' },
    { id: 'finance', label: 'Finance', group: 'dominio', language: 'Python', note: 'Expenses and employee payments.' },
    { id: 'analytics', label: 'Analytics', group: 'dados', language: 'Python', note: 'Consumes the events and consolidates them in the analytics database.' },
    { id: 'ai', label: 'AI', group: 'dados', language: 'Python', note: 'Comment sentiment and profit forecasting.' },
    { id: 'warehouse', label: 'Analytics DB', group: 'infra', language: 'PostgreSQL', note: 'Separate from the transactional database.' },
    { id: 'grafana', label: 'Grafana', group: 'infra', note: 'Dashboards on top of the analytics database.' },
  ],
  events: [
    {
      id: 'employee-created',
      label: 'Employee created',
      description: 'Users publishes once. Finance and Analytics each get their own copy, in their own queue.',
      from: 'user',
      to: ['finance', 'analytics'],
    },
    {
      id: 'employee-status',
      label: 'Employee status changed',
      description: 'Finance notifies Users, which activates or deactivates the employee.',
      from: 'finance',
      to: ['user'],
    },
    {
      id: 'employee-paid',
      label: 'Employee paid',
      description: 'Finance publishes the payment and Analytics records it in the analytics database.',
      from: 'finance',
      to: ['analytics'],
    },
    {
      id: 'role-changed',
      label: 'Job role changed',
      description: 'Users publishes the change and Finance updates whatever depends on the role.',
      from: 'user',
      to: ['finance'],
    },
    {
      id: 'student-created',
      label: 'Student created',
      description: 'Users publishes the sign-up and Analytics consolidates it.',
      from: 'user',
      to: ['analytics'],
    },
  ],
};
