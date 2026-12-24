import type { Intro, Method } from '../types';

export const intro: Intro = {
  lead: 'Software engineer. I work with PHP and TypeScript on architecture, legacy system evolution and systems with AI.',
  body: 'Today I am a Tech Lead at a software lab at UFPE, a federal university in Brazil, and a back-end engineer at a software company, where I am moving a legacy production system to a more modular architecture, one part at a time.',
  hint: 'Each letter is a stage and space is finite. Hover or tap one: it widens and squeezes the others.',
};

export const method: Method = {
  title: 'Process comes before technology.',
  lead: 'When something is slow, the first urge is to replace the tool. This line delivers less than it receives, and you have three tokens. Where do you spend them?',
  paragraphs: [
    'When something is slow, the first urge is to replace the tool. Often the problem is somewhere else: a misunderstood rule, a stage nobody measured, a constraint only the people running it know about.',
  ],
  questions: [
    {
      question: 'What is the problem?',
      why: 'Requests usually arrive as solutions. I go back to the pain they are trying to solve.',
    },
    {
      question: 'Where does it jam?',
      why: 'I look at the whole path before touching one part. Improving outside the bottleneck does not change the result.',
    },
    {
      question: 'Which rule applies here?',
      why: 'Business rules do not live only in the code. They live in the people running the operation, in exceptions and in deadlines.',
    },
    {
      question: 'What cannot change?',
      why: 'A live system, a budget, a team, a contract with other systems. The real constraint narrows the options.',
    },
  ],
  benchNote: 'Illustrative model. The rates are calculated here and do not come from a real project.',
};

export const questionsTitle = 'Before choosing the technology';
