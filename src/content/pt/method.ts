import type { Intro, Method } from '../types';

export const intro: Intro = {
  lead: 'Engenheiro de software. Trabalho com PHP e TypeScript em arquitetura, evolução de sistemas legados e sistemas com IA.',
  body: 'Hoje sou Tech Lead em um laboratório de software da UFPE e engenheiro back-end em uma empresa de software, onde levo um sistema legado em produção para uma arquitetura mais modular, parte por parte.',
  hint: 'Cada letra é uma etapa e o espaço é finito. Passe o ponteiro ou toque em uma: ela alarga e aperta as outras.',
};

export const method: Method = {
  title: 'Processos vêm antes da tecnologia.',
  lead: 'Quando algo está lento, a primeira vontade é trocar a ferramenta. Esta linha entrega menos do que recebe e você tem três fichas. Onde você gasta?',
  paragraphs: [
    'Quando algo está lento, a primeira vontade é trocar a ferramenta. Muitas vezes o problema está em outro lugar: numa regra mal entendida, numa etapa que ninguém mediu, numa restrição que só quem opera conhece.',
  ],
  questions: [
    {
      question: 'Qual é o problema?',
      why: 'O pedido costuma chegar em forma de solução. Volto até a dor que ele tenta resolver.',
    },
    {
      question: 'Onde trava?',
      why: 'Olho o caminho inteiro antes de mexer em uma parte. Melhorar fora do gargalo não muda o resultado.',
    },
    {
      question: 'Que regra vale aqui?',
      why: 'A regra de negócio não está só no código. Está em quem opera, nas exceções e nos prazos.',
    },
    {
      question: 'O que não pode mudar?',
      why: 'Sistema no ar, orçamento, equipe, contrato com outros sistemas. A restrição real reduz as opções.',
    },
  ],
  benchNote: 'Modelo ilustrativo. As vazões são calculadas aqui, não vêm de um projeto real.',
};

export const questionsTitle = 'Antes de escolher a tecnologia';
