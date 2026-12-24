import type { Experience, Tradeoff } from '../types';

export const workIntro =
  'A design pattern earns its place when it solves a problem that already exists: Strangler Fig to migrate without stopping, Saga to undo, Circuit Breaker to stop insisting, Repository to isolate the database. Each highlighted case opens a demonstration where you can test the decision; they are illustrative models and do not reproduce the real systems.';

export const experiences: Experience[] = [
  {
    role: 'Tech Lead',
    organization: 'Software lab at UFPE',
    period: 'April 2026 to present',
    brief: 'I lead the design and development of a learning path manager for the public sector, from the backend to Kubernetes.',
    summary:
      'I lead the technical design and development of a learning path manager for a public-sector educational institution, with an audience of more than 10 thousand users. It has three parts: a modular NestJS backend, a React frontend and a Moodle plugin in PHP.',
    highlights: [
      {
        title: 'The same event can arrive twice',
        paragraphs: [
          'Moodle and the backend have to agree on each person’s progress, and the network between them fails. I designed the integration in both directions with signed webhooks, idempotent processing, asynchronous synchronization and event reconciliation.',
          'The receiver checks the signature, recognizes what it has already processed and does not repeat the effect.',
        ],
        exhibit: 'webhook',
        teaser: 'The network fails, the notice repeats and the credit lands twice.',
        cost: 'Storing what has already been processed and comparing both sides from time to time, because repetition is the rule and not the exception.',
      },
      {
        title: 'The institution’s rules shape the system',
        paragraphs: [
          'The solution started from studying the business rules and the processes already in place. I prioritized fitting the current operation, talking to the systems in use and not creating new work for the people running it.',
          'I defined the backend architecture with NestJS, TypeORM, Oracle and the Repository Pattern. Decisions are recorded in short documents (ADRs), and the team works with SOLID, Git Flow and unit tests.',
        ],
      },
      {
        title: 'From code to infrastructure',
        paragraphs: [
          'Besides coordinating deliveries and sprints, I code in all three parts and defined the infrastructure with Docker, Kubernetes and Nginx as a reverse proxy. It was the first service integrated into the institution’s Kubernetes.',
          'I also defined the architecture of the analytics layer and guide the integration between the development and data teams.',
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
    role: 'Back-end software engineer',
    organization: 'Software company',
    period: 'September 2025 to present',
    brief: 'I give a better structure to a PHP system that is in production and cannot stop.',
    summary:
      'I develop and maintain a PHP system that is in production and cannot stop. The job is to give it a better structure without interrupting the people using it.',
    highlights: [
      {
        title: 'Replacing it in parts, with production running',
        paragraphs: [
          'A full rewrite concentrates all the risk in one day. Instead, I migrate the most sensitive regions of the monolith gradually, with the Strangler Fig Pattern: the new part takes over the traffic, the old one leaves the scene, and production stays up.',
        ],
        exhibit: 'strangler',
        teaser: 'Rewriting everything puts all the risk in one day.',
        cost: 'Old and new live side by side for months, and someone has to maintain both.',
      },
      {
        title: 'AI that can fail without taking the rest down',
        paragraphs: [
          'An LLM provider is a third-party system: it is slow, it times out and sometimes it goes down. I integrated AI features as a short Saga: the credit is charged and committed before the call and, if the call fails, a compensating transaction returns it.',
          'That way the database is not held in an open transaction while the AI answers, and nobody pays for an answer that never came.',
        ],
        exhibit: 'saga',
        teaser: 'The AI provider goes down in the middle of an order already charged.',
        cost: 'Writing and testing the way back for every step, and accepting that for a moment the system is half done.',
      },
      {
        title: 'Fast work does not wait behind slow work',
        paragraphs: [
          'With a single queue, a message that takes a few seconds waits behind tasks that take half a minute. I separated the slots: short tasks got four of their own. In a test environment, twenty messages arriving behind eight heavy tasks went from 77 to 15 seconds.',
          'The process that hands out the work also learned to stop without abandoning tasks. When it comes back, it decides what to redo and leaves out anything that would have a duplicate effect. As of December 2026, both changes are under review by the team.',
        ],
        exhibit: 'lanes',
        teaser: 'A task of seconds waits behind eight of half a minute.',
        cost: 'A reserved slot can sit idle, and the heavy tasks finish later.',
      },
      {
        title: 'When one machine is not enough',
        paragraphs: [
          'A single machine has a ceiling. Whatever goes over it is sent to a container in the cloud, without the cloud becoming a dependency: after two service failures within a minute, a circuit breaker stops calling it for two minutes and the work goes back to the local machine. An error in the request itself does not count as a service failure.',
          'The slots are file locks (flock), because the kernel releases them when the process dies, even by SIGKILL. None gets stuck, and there is no extra service to run. As of December 2026, it is under review and off by default.',
        ],
        exhibit: 'overflow',
        teaser: 'The machine fills up, the cloud helps, and one day the cloud goes down.',
        cost: 'One more limit to tune: with the circuit open, the work goes back to competing for the local machine.',
      },
      {
        title: 'Two operations, a single order',
        paragraphs: [
          'Usage credits expire on different dates. A charge starts with whatever expires first, and a refund returns each unit to the batch it came from. The charge locked the account and then the batches; the refund did the opposite, and two simultaneous operations by the same person could end up waiting for each other.',
          'I first wrote the test that exposed the inversion. The fix was a convention: every flow locks in the same order.',
        ],
        exhibit: 'locks',
        teaser: 'A charge and a refund cross paths, and each waits for the other forever.',
        cost: 'A convention every new piece of code has to follow. It does not defend itself: the test does.',
      },
      {
        title: 'Scaling only what needs it',
        paragraphs: [
          'I set up a Kubernetes (K3s) cluster with networking, ingress and monitoring of CPU, memory and I/O, and decoupled critical modules of the monolith into services that gain or lose replicas with the load (HPA).',
        ],
      },
      {
        title: 'More than a million files',
        paragraphs: [
          'Directories with more than a million files made the first read slow on Ext4. I restructured the folder organization, which reduced that bottleneck and improved the rsync backup routines.',
        ],
      },
      {
        title: 'One process instead of 167',
        paragraphs: [
          'In batch sends, every queued message woke up a new process. Only one got the queue lock; the others waited five seconds and exited. In a simulation with 300 messages, that reached 167 live processes and 4.1 GB of memory. Now everything is queued first and the queue is woken once, at the end: 1 process and 24 MB.',
        ],
      },
      {
        title: 'Several versions of the same script',
        paragraphs: [
          'I redesigned the asynchronous job manager to store the script version in a MariaDB column. That makes it possible to run different versions side by side and test a new script easily.',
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
      'LLM APIs',
    ],
  },
  {
    role: 'Back-end developer and Product Owner',
    organization: 'Partnership between CIn-UFPE and the City of Recife',
    period: 'November 2024 to April 2025',
    brief: 'With the team, I built the API of a transparency portal for NGOs, and I was the Product Owner.',
    summary:
      'With the team, I developed the REST API of CInbora Transparecer, a transparency portal for NGOs, in Node.js and TypeScript: JWT authentication, data validation, files on Amazon S3, Jest tests, Swagger documentation and continuous integration on GitHub Actions. As Product Owner, I took care of sprints and tasks.',
    highlights: [],
    technologies: ['Node.js', 'TypeScript', 'Fastify', 'Prisma', 'MongoDB', 'JWT', 'Jest', 'Swagger', 'AWS S3'],
  },
];

export const patterns = ['Strangler Fig', 'Saga', 'Circuit Breaker', 'Repository'];

export const tradeoffs: Tradeoff[] = [
  { choice: 'Strangler Fig', gains: 'migrate without stopping', pays: 'old and new side by side' },
  { choice: 'Saga', gains: 'no database held open', pays: 'writing the compensation' },
  { choice: 'Redis', gains: 'ranking, chat and locks', pays: 'costly memory, volatile data' },
];
