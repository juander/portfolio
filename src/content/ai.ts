import type { Evidence } from './types';

export const aiIntro =
  'IA é uma parte do sistema, com custo, latência e falha como qualquer outra. Separei aqui pelo que cada frente realmente é: o que roda em produção, o que construí por conta própria e o que ainda estudo.';

export const aiEvidence: Evidence[] = [
  {
    level: 'Em produção',
    title: 'LLM como dependência que falha',
    paragraphs: [
      'No trabalho, integrei recursos de IA por API com o padrão Saga, tratando falha e tempo esgotado do provedor. O sistema segue funcionando quando o provedor não responde.',
    ],
  },
  {
    level: 'Projeto pessoal, em uso',
    title: 'Um servidor MCP para as minhas finanças',
    paragraphs: [
      'Controlo meus gastos conversando com um assistente. Ele usa um servidor MCP que escrevi em Python com FastAPI: 32 ferramentas, autenticação OAuth 2.1 e dados isolados por usuário.',
      'Uma regra protege os dados: nenhuma consulta escreve em disco. O agente pode perguntar o quanto quiser sem mudar nada.',
    ],
  },
  {
    level: 'Desafio técnico, código público',
    title: 'Proteções em volta do modelo',
    paragraphs: [
      'Um hub de recursos educacionais em Laravel e React que usa o Gemini para sugerir descrição e tags. A resposta é validada antes de entrar no sistema, a chamada tem tempo limite e nova tentativa, e um circuit breaker para de insistir depois de três falhas. Tokens e latência ficam registrados.',
    ],
  },
  {
    level: 'Código aberto',
    title: 'ARTEX',
    paragraphs: [
      'Contribuo com uma plataforma aberta de testes de segurança conduzidos por vários agentes. Tenho dez pull requests aceitos, todos na interface web: acessibilidade, tradução para o português e correção de erros. O motor de agentes é trabalho dos mantenedores.',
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
      'Uso agentes com papéis separados: um pesquisa, um implementa, outro revisa com um modelo diferente. O esforço de cada um segue a dificuldade da tarefa. Apontamento de revisor é hipótese até eu reproduzir, e nada sai para fora sem aprovação humana.',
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
