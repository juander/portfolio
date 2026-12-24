import type { Evidence } from '../types';

export const aiIntro =
  'AI is one part of the system, with cost, latency and failure like any other. For each item I say whether it is in production, a project of mine or something I am still studying.';

export const aiEvidence: Evidence[] = [
  {
    level: 'In production',
    title: 'An LLM is a dependency that fails',
    caseLink: { id: 'saga', text: 'the case told under Work' },
    paragraphs: [
      'This is the case told under Work: the call to the provider can fail or time out and, when it does, the steps already taken are compensated.',
    ],
  },
  {
    level: 'At work',
    title: 'Silence is a failure too',
    paragraphs: [
      'An AI feature has quotas, costs and history, and automatic routines check all of that overnight. A routine that errors shows up in the log. One that stopped running does not show up anywhere.',
      'I wrote a watcher that looks at what should have happened, not only at errors, and emails the team. The model below is illustrative.',
    ],
    exhibit: 'watch',
  },
  {
    level: 'Personal project, in use',
    title: 'An MCP server for my finances',
    paragraphs: [
      'I track my spending by talking to an assistant. It uses an MCP server, the protocol that connects assistants to tools, which I wrote in Python with FastAPI: 32 tools, OAuth 2.1 authentication and data isolated per user.',
      'One rule protects the data: no query writes to disk. The agent can ask as much as it wants without changing anything.',
    ],
  },
  {
    level: 'Technical challenge',
    title: 'Guardrails around the model',
    paragraphs: [
      'A hub of educational resources in Laravel and React that uses Gemini to suggest descriptions and tags. The response is validated before it enters the system, the call has a time limit, and a circuit breaker stops trying after three failures. Tokens and latency are logged.',
    ],
  },
  {
    level: 'Open source',
    title: 'ARTEX',
    paragraphs: [
      'I contribute to an open platform for security testing driven by multiple agents. The project belongs to its maintainers; my part is in my pull requests, which are public.',
    ],
    links: [
      {
        label: 'My pull requests in ARTEX',
        href: 'https://github.com/BaaRai/ARTEX/pulls?q=is%3Apr+author%3Ajuander',
      },
    ],
  },
  {
    level: 'Day to day',
    title: 'Developing with several agents',
    paragraphs: [
      'I use agents with separate roles: one researches, one implements, another reviews with a different model. The effort of each one follows the difficulty of the task. A reviewer’s finding is a hypothesis until I reproduce it, and nothing is published without human approval.',
    ],
  },
  {
    level: 'Studying',
    title: 'Evals',
    paragraphs: [
      'How do you know an agent really got better? I am studying case sets, objective criteria and continuous evaluation. I do not have an Evals system in production yet.',
    ],
  },
];

export const aiBrief = [
  { level: 'In production', text: 'An LLM call treated as a dependency that fails: timeout and compensation.' },
  { level: 'In personal use', text: 'An MCP server in Python for my finances, with OAuth 2.1 and data isolated per user.' },
  { level: 'Open source', text: 'Contributions to a security testing platform driven by multiple agents.' },
];
