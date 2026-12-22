import type { Education, Fundamental } from '../types';

export const fundamentalsIntro =
  'This is the foundation I study in my degree and, where it has already happened, where it showed up outside the classroom.';

export const fundamentals: Fundamental[] = [
  {
    name: 'Software Architecture',
    where: 'Strangler Fig, Saga, Circuit Breaker and Repository at work.',
  },
  {
    name: 'Operating Systems',
    where: 'Dividing slots between tasks, locks the kernel releases when a process dies, and slow Ext4 reads with more than a million files.',
  },
  {
    name: 'Networks',
    where: 'Signed webhooks and time limits between services, at work. The same voting system in TCP and in UDP, to measure loss and blocking.',
  },
  {
    name: 'Distributed Systems',
    where: 'Events between the FitCore services.',
  },
  {
    name: 'Databases',
    where: 'Lock ordering in simultaneous MariaDB transactions. Leaderboard, chat and locking with Redis.',
  },
  {
    name: 'Discrete Mathematics',
    where: 'I was a paid teaching assistant for the course.',
  },
  {
    name: 'Compilers',
    where: 'Struct declaration and field access in the parser of a teaching compiler in Rust.',
  },
  {
    name: 'Computer Architecture',
    where: 'Tower of Hanoi in x86 Assembly, in a pair.',
  },
  {
    name: 'Machine Learning',
    where: 'Sentiment classification and time series forecasting in FitCore.',
  },
  { name: 'Algorithms, Linear Algebra and Calculus', where: 'Part of the degree’s foundation.' },
];

export const education: Education = {
  course: 'Bachelor’s degree in Information Systems',
  institution: 'Centro de Informática, Universidade Federal de Pernambuco (UFPE), Brazil',
  period: 'February 2024 to present',
  notes: [
    'Native Portuguese and intermediate English (B2).',
    'On the JVM, my practice is in Kotlin with Spring Boot, in an academic project. I am still studying Java and have not used it professionally.',
  ],
};
