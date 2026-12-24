import { casesOf } from '../cases';
import type { Content } from '../types';
import { aiBrief, aiEvidence, aiIntro } from './ai';
import { education, fundamentals, fundamentalsIntro } from './education';
import { experiences, patterns, tradeoffs, workIntro } from './experience';
import { intro, method, questionsTitle } from './method';
import { fitcoreTopology, projects } from './projects';
import { invite, nav, pages, site, ui } from './site';

export const pt: Content = {
  site,
  pages,
  invite,
  nav,
  ui,
  intro,
  method,
  workIntro,
  experiences,
  cases: casesOf(experiences),
  patterns,
  tradeoffs,
  aiIntro,
  aiBrief,
  aiEvidence,
  projects,
  fitcoreTopology,
  fundamentalsIntro,
  fundamentals,
  questionsTitle,
  education,
};
