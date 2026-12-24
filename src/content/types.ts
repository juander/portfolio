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
  /** Página própria. Sem ela, o item leva a uma seção da página inicial. */
  page?: PageId;
}

export type PageId = 'work' | 'ai' | 'about' | 'night';

/** O que identifica uma página para o visitante, para os buscadores e para a aba do navegador. */
export interface PageText {
  heading: string;
  title: string;
  description: string;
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
  /** Navegação entre a página inicial e as páginas de detalhe. */
  backToWork: string;
  backToProjects: string;
  backToAi: string;
  backHome: string;
  previousCase: string;
  previousProject: string;
  nextCase: string;
  nextProject: string;
  position: (index: number, total: number) => string;
  allWork: string;
  allAi: string;
  aboutMe: string;
  /** O que há atrás de “Formação e fundamentos”. */
  aboutLine: string;
  /** Antes da lista de casos: dá para testar, não só ler. */
  tryCases: string;
  cost: string;
  tools: string;
  otherCases: string;
  education: string;
  fundamentals: string;
  /** Aviso nas páginas de caso: a demonstração não é o sistema real. */
  illustrative: string;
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
  /** Uma frase antes da bancada. */
  lead: string;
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
  /** O problema em uma linha, para a lista da página inicial. */
  teaser?: string;
  /** O que a decisão custa: toda escolha de arquitetura paga alguma coisa. */
  cost?: string;
}

/** Caso com demonstração e página própria. */
export interface Case extends Highlight {
  id: ExhibitId;
  teaser: string;
  cost: string;
  role: string;
  organization: string;
}

export interface Experience {
  role: string;
  /** Forma genérica: o nome do empregador não é publicado. */
  organization: string;
  period: string;
  /** O cargo em uma frase, para a página inicial. */
  brief: string;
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
  /** Trecho de um parágrafo que vira link para o caso citado. */
  caseLink?: { id: ExhibitId; text: string };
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

/** Convite para a experiência, na página inicial. */
export interface Invite {
  title: string;
  text: string;
  action: string;
  length: string;
}

/** Tudo o que o site diz em um idioma. */
export interface Content {
  site: Site;
  pages: Record<PageId, PageText>;
  invite: Invite;
  nav: NavItem[];
  ui: Ui;
  intro: Intro;
  method: Method;
  workIntro: string;
  experiences: Experience[];
  cases: Case[];
  /** Padrões citados em `workIntro`. */
  patterns: string[];
  tradeoffs: Tradeoff[];
  aiIntro: string;
  /** Resumo da página inicial: o grau de evidência e uma frase. */
  aiBrief: { level: string; text: string }[];
  aiEvidence: Evidence[];
  projects: Project[];
  fitcoreTopology: Topology;
  fundamentalsIntro: string;
  fundamentals: Fundamental[];
  questionsTitle: string;
  education: Education;
}
