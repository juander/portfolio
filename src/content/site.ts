import type { NavItem, Site } from './types';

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
  { id: 'projetos', label: 'Projetos' },
  { id: 'ia', label: 'IA e agentes' },
  { id: 'fundamentos', label: 'Fundamentos' },
  { id: 'contato', label: 'Contato' },
];
