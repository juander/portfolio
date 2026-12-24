import type { Invite, NavItem, PageId, PageText, Site, Ui } from '../types';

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

export const pages: Record<PageId, PageText> = {
  work: {
    heading: 'Work',
    title: 'Work, Juan Paes',
    description: 'What I did in each role: back-end and architecture decisions, the problem that called for them and what they cost.',
  },
  ai: {
    heading: 'AI and agents',
    title: 'AI and agents, Juan Paes',
    description: 'AI as one part of the system: what is in production, what is a project of mine and what I am still studying.',
  },
  about: {
    heading: 'About',
    title: 'About, Juan Paes',
    description: 'The questions I ask before choosing technology, my education and where each subject showed up at work.',
  },
  night: {
    heading: 'War room',
    title: 'War room, a system design exercise',
    description: 'It is 2 pm and tickets for a concert go on sale at 8. Build the architecture, feel each trade-off and see if it holds.',
  },
};

export const invite: Invite = {
  title: 'War room',
  text: 'A system design case for you to play. It is 2 pm, tickets for a concert go on sale at 8, and you are the engineer in charge: build the architecture, see what each choice costs and find out if it holds.',
  action: 'Take the shift',
  length: '5 to 8 minutes.',
};

export const nav: NavItem[] = [
  { id: 'trabalho', label: 'Work' },
  { id: 'projetos', label: 'Projects' },
  { id: 'ia', label: 'AI and agents' },
  { id: 'sobre', label: 'About', page: 'about' },
  { id: 'contato', label: 'Contact' },
  { id: 'noite', label: 'War room', page: 'night' },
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
  backToWork: 'Back to the cases',
  backToProjects: 'Back to the projects',
  backToAi: 'Back to the home page',
  backHome: 'Back to the home page',
  previousCase: 'Previous case',
  previousProject: 'Previous project',
  nextCase: 'Next case',
  nextProject: 'Next project',
  position: (index, total) => `${index} of ${total}`,
  allWork: 'See the full work history',
  allAi: 'See everything on AI and agents',
  aboutMe: 'Education and fundamentals',
  aboutLine: 'What I ask before picking a technology, my degree and where each subject showed up at work.',
  tryCases: 'Each case has a demo so you can try the decision.',
  cost: 'What it costs',
  tools: 'Technologies',
  otherCases: 'Other decisions',
  education: 'Education',
  fundamentals: 'Fundamentals',
  illustrative: 'Illustrative demonstration, not a reproduction of the real system.',
  newTab: 'opens in a new tab',
};
