import type { Evidence } from '../types';

export const aiIntro =
  'IA é uma parte do sistema, com custo, latência e falha como qualquer outra. Em cada item digo se está em produção, se é projeto meu ou se ainda estudo.';

export const aiEvidence: Evidence[] = [
  {
    level: 'Em produção',
    title: 'LLM como dependência que falha',
    caseLink: { id: 'saga', text: 'o caso contado em Trabalho' },
    paragraphs: [
      'É o caso contado em Trabalho: a chamada ao provedor pode falhar ou dar timeout e, quando isso acontece, as etapas já feitas são compensadas.',
    ],
  },
  {
    level: 'No trabalho',
    title: 'O silêncio também é falha',
    paragraphs: [
      'Recurso de IA tem cota, custo e histórico, e rotinas automáticas conferem tudo isso de madrugada. A rotina que dá erro aparece no log. A que parou de rodar não aparece em lugar nenhum.',
      'Escrevi um vigia que olha o que deveria ter acontecido, e não só os erros, e avisa a equipe por e-mail. O modelo abaixo é ilustrativo.',
    ],
    exhibit: 'watch',
  },
  {
    level: 'Projeto pessoal, em uso',
    title: 'Um servidor MCP para as minhas finanças',
    paragraphs: [
      'Controlo meus gastos conversando com um assistente. Ele usa um servidor MCP, o protocolo que liga assistentes a ferramentas, que escrevi em Python com FastAPI: 32 ferramentas, autenticação OAuth 2.1 e dados isolados por usuário.',
      'Uma regra protege os dados: nenhuma consulta escreve em disco. O agente pode perguntar o quanto quiser sem mudar nada.',
    ],
  },
  {
    level: 'Desafio técnico',
    title: 'Proteções em volta do modelo',
    paragraphs: [
      'Um hub de recursos educacionais em Laravel e React que usa o Gemini para sugerir descrição e tags. A resposta é validada antes de entrar no sistema, a chamada tem timeout e um circuit breaker para de insistir depois de três falhas. Tokens e latência ficam registrados.',
    ],
  },
  {
    level: 'Código aberto',
    title: 'ARTEX',
    paragraphs: [
      'Contribuo com uma plataforma aberta de testes de segurança conduzidos por vários agentes. O projeto é dos mantenedores; a minha parte está nos meus pull requests, que são públicos.',
    ],
    links: [
      {
        label: 'Meus pull requests no ARTEX',
        href: 'https://github.com/BaaRai/ARTEX/pulls?q=is%3Apr+author%3Ajuander',
      },
    ],
  },
  {
    level: 'No dia a dia',
    title: 'Desenvolver com vários agentes',
    paragraphs: [
      'Uso agentes com papéis separados: um pesquisa, um implementa, outro revisa com um modelo diferente. O esforço de cada um segue a dificuldade da tarefa. Apontamento de revisor é hipótese até eu reproduzir, e nada é publicado sem aprovação humana.',
    ],
  },
  {
    level: 'Em estudo',
    title: 'Evals',
    paragraphs: [
      'Como saber se um agente melhorou de verdade? Estudo conjuntos de casos, critérios objetivos e avaliação contínua. Ainda não tenho um sistema de Evals em produção.',
    ],
  },
];

export const aiBrief = [
  { level: 'Em produção', text: 'Chamada a LLM tratada como dependência que falha: timeout e compensação.' },
  { level: 'Em uso pessoal', text: 'Um servidor MCP em Python para as minhas finanças, com OAuth 2.1 e dados isolados por usuário.' },
  { level: 'Código aberto', text: 'Contribuições a uma plataforma de testes de segurança com vários agentes.' },
];
