import type { NavItem, Site, Ui } from '../types';

export const site: Site = {
  name: 'Juan Paes',
  role: 'Software engineer',
  title: 'Juan Paes, software engineer',
  description:
    'Software engineer in Recife, Brazil. PHP and TypeScript, architecture, legacy system evolution and systems with AI. Process comes before technology.',
  url: 'https://juanpaes.pages.dev',
  email: 'juan.henrique.paes@gmail.com',
  linkedin: 'https://www.linkedin.com/in/juan-henrique-0588a0325',
  github: 'https://github.com/juander',
};

/** As âncoras são as mesmas nos dois idiomas. */
export const nav: NavItem[] = [
  { id: 'metodo', label: 'Method' },
  { id: 'trabalho', label: 'Work' },
  { id: 'ia', label: 'AI and agents' },
  { id: 'projetos', label: 'Projects' },
  { id: 'fundamentos', label: 'Fundamentals' },
  { id: 'contato', label: 'Contact' },
];

export const ui: Ui = {
  skip: 'Skip to content',
  presentation: 'Introduction',
  sections: 'Sections',
  sectionsAtEnd: 'Sections, at the end of the page',
  backToTop: 'Back to top',
  pause: 'Pause',
  resume: 'Resume',
  motion: 'motion',
  copyEmail: 'Copy email',
  emailCopied: 'Email copied',
  emailSelected: 'Email selected, ready to copy',
  problem: 'Problem',
  contribution: 'What I did',
  outcome: 'Result',
  decisions: 'Decisions',
  openProject: 'See decisions',
  closeProject: 'Close',
  education: 'Education',
  newTab: 'opens in a new tab',
};
