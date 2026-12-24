import type { Invite, NavItem, PageId, PageText, Site, Ui } from '../types';

export const site: Site = {
  name: 'Juan Paes',
  role: 'Engenheiro de software',
  title: 'Juan Paes, engenheiro de software',
  description:
    'Engenheiro de software em Recife. PHP e TypeScript, arquitetura, evolução de sistemas legados e sistemas com IA. Processos vêm antes da tecnologia.',
  url: 'https://juanpaes.pages.dev',
  email: 'juan.henrique.paes@gmail.com',
  linkedin: 'https://www.linkedin.com/in/juan-henrique-0588a0325',
  github: 'https://github.com/juander',
};

export const pages: Record<PageId, PageText> = {
  work: {
    heading: 'Trabalho',
    title: 'Trabalho, Juan Paes',
    description: 'O que fiz em cada cargo: decisões de back-end e arquitetura, o problema que as pediu e o que custaram.',
  },
  ai: {
    heading: 'IA e agentes',
    title: 'IA e agentes, Juan Paes',
    description: 'IA como parte do sistema: o que está em produção, o que é projeto meu e o que ainda estudo.',
  },
  about: {
    heading: 'Sobre',
    title: 'Sobre, Juan Paes',
    description: 'As perguntas que faço antes de escolher tecnologia, a formação e onde cada disciplina apareceu no trabalho.',
  },
  night: {
    heading: 'Sala de guerra',
    title: 'Sala de guerra, um exercício de system design',
    description: 'São 14h e às 20h abrem as vendas de um show. Monte a arquitetura, sinta cada trade-off e veja se ela aguenta.',
  },
};

export const invite: Invite = {
  title: 'Sala de guerra',
  text: 'Um case de system design para você jogar. São 14h, a venda de um show abre às 20h e o engenheiro responsável é você: monte a arquitetura, veja o que cada escolha cobra e descubra se ela aguenta.',
  action: 'Assumir o plantão',
  length: 'De 5 a 8 minutos.',
};

export const nav: NavItem[] = [
  { id: 'trabalho', label: 'Trabalho' },
  { id: 'projetos', label: 'Projetos' },
  { id: 'ia', label: 'IA e agentes' },
  { id: 'sobre', label: 'Sobre', page: 'about' },
  { id: 'contato', label: 'Contato' },
  { id: 'noite', label: 'Sala de guerra', page: 'night' },
];

export const ui: Ui = {
  skip: 'Ir para o conteúdo',
  presentation: 'Apresentação',
  sections: 'Seções',
  sectionsAtEnd: 'Seções, no fim da página',
  backToTop: 'Voltar ao topo',
  pause: 'Pausar',
  resume: 'Retomar',
  motion: 'movimento',
  copyEmail: 'Copiar e-mail',
  emailCopied: 'E-mail copiado',
  emailSelected: 'E-mail selecionado, é só copiar',
  problem: 'Problema',
  contribution: 'O que fiz',
  outcome: 'Resultado',
  decisions: 'Decisões',
  backToWork: 'Voltar aos casos',
  backToProjects: 'Voltar aos projetos',
  backToAi: 'Voltar ao início',
  backHome: 'Voltar ao início',
  previousCase: 'Caso anterior',
  previousProject: 'Projeto anterior',
  nextCase: 'Próximo caso',
  nextProject: 'Próximo projeto',
  position: (index, total) => `${index} de ${total}`,
  allWork: 'Ver o trabalho completo',
  allAi: 'Ver tudo sobre IA e agentes',
  aboutMe: 'Formação e fundamentos',
  aboutLine: 'O que pergunto antes de escolher tecnologia, a graduação e onde cada disciplina apareceu no trabalho.',
  tryCases: 'Cada caso tem uma demonstração para testar a decisão.',
  cost: 'O que custa',
  tools: 'Tecnologias',
  otherCases: 'Outras decisões',
  education: 'Formação',
  fundamentals: 'Fundamentos',
  illustrative: 'Demonstração ilustrativa, que não reproduz o sistema real.',
  newTab: 'abre em nova aba',
};
