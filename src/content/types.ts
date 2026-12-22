/** Contrato entre o conteúdo e a apresentação. Nenhum componente guarda texto de conteúdo próprio. */

export interface Site {
  name: string;
  role: string;
  title: string;
  description: string;
  url: string;
  email: string;
  linkedin: string;
  github: string;
}

export interface NavItem {
  id: string;
  label: string;
}

/** Textos de interface que não pertencem a uma demonstração. */
export interface Ui {
  skip: string;
  presentation: string;
  sections: string;
  sectionsAtEnd: string;
  backToTop: string;
  /** O botão junta o verbo e o complemento: "Pausar movimento". */
  pause: string;
  resume: string;
  motion: string;
  copyEmail: string;
  emailCopied: string;
  emailSelected: string;
  problem: string;
  contribution: string;
  outcome: string;
  decisions: string;
  openProject: string;
  closeProject: string;
  education: string;
  /** Aviso, só para leitor de tela, nos links que saem do site. */
  newTab: string;
}

export interface Intro {
  lead: string;
  body: string;
  /** Explica o que o visitante está vendo no nome. */
  hint: string;
}

export interface Method {
  title: string;
  paragraphs: string[];
  /** Perguntas que vêm antes da escolha da tecnologia. */
  questions: { question: string; why: string }[];
  benchNote: string;
}

/** Demonstrações interativas que podem acompanhar um fato da experiência. */
export type ExhibitId = 'strangler' | 'saga' | 'webhook' | 'lanes' | 'overflow' | 'locks';

export interface Highlight {
  title: string;
  paragraphs: string[];
  exhibit?: ExhibitId;
}

export interface Experience {
  role: string;
  /** Forma genérica: o nome do empregador não é publicado. */
  organization: string;
  period: string;
  summary: string;
  highlights: Highlight[];
  technologies: string[];
}

export interface ProjectLink {
  label: string;
  href: string;
}

export interface Project {
  id: string;
  name: string;
  kind: string;
  period: string;
  summary: string;
  problem: string;
  contribution: string;
  decisions: string[];
  outcome?: string;
  technologies: string[];
  links: ProjectLink[];
}

export interface TopologyNode {
  id: string;
  label: string;
  /** borda: entrada do sistema; dominio: serviço de negócio; dados: análise e IA; infra: apoio. */
  group: 'borda' | 'dominio' | 'dados' | 'infra';
  language?: string;
  note: string;
}

export interface TopologyEvent {
  id: string;
  label: string;
  description: string;
  from: string;
  to: string[];
}

export interface Topology {
  nodes: TopologyNode[];
  events: TopologyEvent[];
}

export interface Evidence {
  level: string;
  title: string;
  paragraphs: string[];
  exhibit?: 'watch';
  links?: ProjectLink[];
}

export interface Fundamental {
  name: string;
  /** Onde aparece no trabalho, ou "Base da formação" quando não há evidência prática. */
  where: string;
}

export interface Education {
  course: string;
  institution: string;
  period: string;
  notes: string[];
}

/** Uma escolha de arquitetura do site, com o que ela dá e o que custa. */
export interface Tradeoff {
  choice: string;
  gains: string;
  pays: string;
}

/** Tudo o que a página diz em um idioma. */
export interface Content {
  site: Site;
  nav: NavItem[];
  ui: Ui;
  intro: Intro;
  method: Method;
  workIntro: string;
  experiences: Experience[];
  /** Padrões citados em `workIntro`. */
  patterns: string[];
  tradeoffs: Tradeoff[];
  aiIntro: string;
  aiEvidence: Evidence[];
  projects: Project[];
  fitcoreTopology: Topology;
  fundamentalsIntro: string;
  fundamentals: Fundamental[];
  education: Education;
}
