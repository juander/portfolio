import type { Education, Fundamental } from '../types';

export const fundamentalsIntro =
  'Esta é a base que estudo na graduação e, quando já aconteceu, onde ela apareceu fora da sala.';

export const fundamentals: Fundamental[] = [
  {
    name: 'Arquitetura de Software',
    where: 'Strangler Fig, Saga, Circuit Breaker e Repository no trabalho.',
  },
  {
    name: 'Sistemas Operacionais',
    where: 'Divisão de vagas entre tarefas, travas que o kernel solta quando o processo morre e leitura lenta no Ext4 com mais de um milhão de arquivos.',
  },
  {
    name: 'Redes',
    where: 'Webhooks assinados e prazo de resposta entre serviços, no trabalho. A mesma votação em TCP e em UDP, para medir perda e bloqueio.',
  },
  {
    name: 'Sistemas Distribuídos',
    where: 'Eventos entre os serviços do FitCore.',
  },
  {
    name: 'Banco de Dados',
    where: 'Ordem de travas em transações simultâneas no MariaDB. Ranking, chat e trava com Redis.',
  },
  {
    name: 'Matemática Discreta',
    where: 'Fui monitor bolsista da disciplina.',
  },
  {
    name: 'Compiladores',
    where: 'Declaração de struct e acesso a campo no parser de um compilador didático em Rust.',
  },
  {
    name: 'Arquitetura de Computadores',
    where: 'Torre de Hanói em Assembly x86, em dupla.',
  },
  {
    name: 'Machine Learning',
    where: 'Classificação de sentimento e previsão de séries temporais no FitCore.',
  },
  { name: 'Algoritmos, Álgebra Linear e Cálculo', where: 'Base da formação.' },
];

export const education: Education = {
  course: 'Bacharelado em Sistemas de Informação',
  institution: 'Centro de Informática, Universidade Federal de Pernambuco',
  period: 'fevereiro de 2024 até hoje',
  notes: [
    'Português nativo e inglês intermediário (B2).',
    'Na JVM, minha prática é em Kotlin com Spring Boot, em projeto acadêmico. Java ainda é estudo, sem uso profissional.',
  ],
};
