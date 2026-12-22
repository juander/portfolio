import type { NavItem, Site, Ui } from '../types';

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

export const nav: NavItem[] = [
  { id: 'metodo', label: 'Método' },
  { id: 'trabalho', label: 'Trabalho' },
  { id: 'ia', label: 'IA e agentes' },
  { id: 'projetos', label: 'Projetos' },
  { id: 'fundamentos', label: 'Fundamentos' },
  { id: 'contato', label: 'Contato' },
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
  openProject: 'Ver decisões',
  closeProject: 'Fechar',
  education: 'Formação',
  newTab: 'abre em nova aba',
};
