import type { Content } from '../types';
import { aiEvidence, aiIntro } from './ai';
import { education, fundamentals, fundamentalsIntro } from './education';
import { experiences, patterns, tradeoffs, workIntro } from './experience';
import { intro, method } from './method';
import { fitcoreTopology, projects } from './projects';
import { nav, site, ui } from './site';

export const pt: Content = {
  site,
  nav,
  ui,
  intro,
  method,
  workIntro,
  experiences,
  patterns,
  tradeoffs,
  aiIntro,
  aiEvidence,
  projects,
  fitcoreTopology,
  fundamentalsIntro,
  fundamentals,
  education,
};
