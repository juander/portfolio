# Sala de guerra: premissas do modelo

Das 14h às 19h58 o visitante decide. Às 20h o modelo repete, com três vezes mais gente, o que falhou à tarde. Os
números são ilustrativos e saem de contas, não de uma tabela de resultados. Código em `src/experience/`.

## Premissas

| Tema       | Valor                                                                                                           |
| ---------- | --------------------------------------------------------------------------------------------------------------- |
| Carga      | Previsão de 2.000 pedidos/s; vêm 6.000 por 5 min, depois caem aos poucos. Metade é estático, 1,8% é compra      |
| Máquinas | A de sempre, 1.050 pedidos/s; a maior, 4.000; dez réplicas de 380. Acima do teto, o total atendido diminui |
| Conexões | Réplicas x 20 (pooler limita a até 100, sem abrir mais do que as máquinas pedem); banco aceita 150 (ou 500) |
| Threads | Pedidos seguros ao mesmo tempo: 80 na máquina de sempre, 300 na maior, 50 por réplica. Quem espera conexão desiste em 5 s |
| Banco      | 16 núcleos; disputa só acima de 150 conexões ativas. Mapa, 14 ms; compra, 20 ms. Réplica de leitura dedicada    |
| Pagamento | 0,3 s; lento, 8 s. Timeout de 2 s. Três tentativas em três camadas: até 27 chamadas. Aceita 60 cobranças/s; 40 workers, ou 5 cobranças/s quando lento |
| Reserva    | Vence em 7 min; 10% não pagam. Sem prazo: 28% presos na multidão (18% com sala de espera), recusando quem chega |
| Regiões    | 30% das compras vêm da segunda; cota dá 40% a ela (recusa quando um lado esgota). Dois lados vendem separados   |
| Orçamento | R$ 30 mil e 12 horas. Cada hora a mais vira 2 minutos parados às 20h, por um erro não ensaiado. Sala de espera: R$ 8 mil e 3 horas |
| Às 20h     | Provedor lento, 20h03 a 20h09; cache expira, 20h05; rede cai, 20h06 a 20h11; uma máquina para, 20h14 a 20h17    |

**Desfecho.** Aguentou: ao menos 80% vendido, até 5 minutos fora e no máximo 400 pessoas prejudicadas (dez
estornos automáticos contam como uma). Caiu: menos de 60% vendido, ou 15 minutos fora sem chegar aos 80%. O resto
degradou. Nas 19.323 noites possíveis, 10,5% aguentam, 49,8% degradam e 39,7% caem.

**O que o provedor lento prende.** Duas coisas, com nomes diferentes na tela. A conexão do banco principal, só de
quem usa esse banco: mapa vindo do cache ou da réplica de leitura fica fora dessa disputa. E a thread, o lugar que o
pedido ocupa na aplicação ("lugares ocupados"): a compra que espera 8 s segura um, a que espera conexão livre também,
e quando acabam nem o mapa do cache responde. O desenho, a nota e o relatório apontam o que encheu primeiro. Sem
circuit breaker nem fila, quem espera 8 s às vezes fecha a página, e parte é cobrada assim mesmo.

**O worker cobra sem conferir.** Quarenta workers cobram no máximo 5 pessoas por segundo com o provedor lento, então
"cobranças em voo" não explicariam milhares de atrasados. O defeito assumido é outro, e a sala das 18h o diz: o worker
não confere se a reserva ainda vale. Toda reserva que venceu na fila é cobrada, até alguém notar, 3 minutos depois do
primeiro caso. Daí em diante a compra vencida é descartada.

**Esgotou.** Só quando não há assento livre, em cobrança nem em reserva que ainda possa vencer (tolerância de 50 em
40.000). Senão o relatório diz a hora em que faltou lugar e quantos voltaram sem comprador.

**Quem o relatório culpa.** Só a escolha que tinha troca melhor: final acima, ou o mesmo final com ganho visível e sem
perda em vendidos, prejudicados e minutos fora. Sem troca melhor, a causa vira fato, com a hora do evento. Se nenhuma
troca única muda o desfecho, o relatório procura o melhor par: até 340 noites simuladas, em fatias de 8 ms, sem travar
a tela. A partição só responde pelo que a mesma tarde, com a linha inteira, não teria perdido.

**Depois da queda.** A câmera para 6 s no ponto que cedeu, e o relógio segue até 20h29 com os números reais. A noite
inteira leva 39 s. "A venda parou" só aparece se quase nada (menos de 200) foi vendido depois.

**O que foi simplificado.** O passo é de um minuto, e as falhas da tarde voltam sempre no mesmo minuto. São parcelas
fixas: cobrança repetida, pagamento atrasado sem fila, quem desiste no meio da espera, mapa
desatualizado e quem atualiza a página. O provedor sempre respeita a chave, e o estorno nunca falha (o texto avisa
que pode). Assentos com dois donos vêm de escolhas ao acaso durante a partição; na vida real todos querem os mesmos
lugares, e seria pior. As 27 chamadas são o pior caso. A cota não é redistribuída quando a rede volta.

## Oito noites

| Escolhas (14h / 15h / 16h30 / 18h / 19h / 19h58)                                              | O que se vê                                                                                                      | Desfecho |
| --------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------- |
| Réplicas / cache / circuit breaker / chave / recusar / sala de espera | 38.800 vendidos e nada fora do ar. 17.600 tentativas recusadas | Aguentou |
| CDN / mais conexões / fila / chave / recusar / sala de espera | Uma máquina só: para por 3 minutos e vende 39.100, por R$ 16 mil. Espera máxima de 5 minutos | Aguentou |
| Réplicas / cache / breaker / chave / recusar / mais dez máquinas | 39.900 vendidos. As máquinas novas salvam a aplicação, e o cache que expira custa parte dos 3 minutos fora | Aguentou |
| Réplicas / cache / fila / chave / recusar / mais dez máquinas | Esgota às 20h25, mas a fila chega a 8 minutos, a reserva vence em 7 e 1.270 pessoas pagam sem ingresso | Degradou |
| Réplicas e CDN / cache e pooler / breaker e fila / chave e estorno / cota / abrir | Tudo certo no papel, com 15 horas de montagem: 6 minutos parados a partir das 20h01 | Degradou |
| Maior e CDN / réplica de leitura e mais conexões / breaker / reserva sem prazo / recusar / abrir | Réplica de leitura no teto; 11.400 assentos presos a quem não pagou e 28.600 vendidos | Degradou |
| Maior / mais conexões / retry / chave / dois lados / abrir | Às 20h06 a aplicação segura 300 pedidos, e as compras em espera pedem 2.360 lugares. 25.200 vendidos, 18 minutos fora | Caiu |
| Réplicas / mais conexões / fila / chave e estorno / cota / mais dez máquinas | Vinte máquinas pedem 1.000 conexões a um banco que aceita 500. 5.860 vendidos | Caiu |

## Crítica

**Alguma jogada sempre vence?** Nenhuma peça passa de 18,4% de noites que aguentam (sala de espera). Às 15h, cache
(13,6%), réplica de leitura (13,0%), pooler (10,6%) e mais conexões (9,8%) ficam próximos; às 16h30, circuit breaker
(15,3%) e não mexer (15,7%). Encher de peças perde pelas horas de ensaio.

**As três respostas das 19h58.** Trocar "abrir para todos" por "sala de espera" melhora o final em 3.394 noites, não
muda em 4.484 e piora em 45, quando as 3 horas estouram o tempo da equipe; em 1.719 vende menos. Trocar por "mais dez
máquinas", com réplicas e as conexões resolvidas, melhora 144 e não piora nenhuma; sem resolvê-las, melhora 46 e piora
72, com 1,9 minuto a mais fora do ar.

**Corrigido ao jogar.**

- O circuit breaker parecia de graça: o painel dizia que nada falhou enquanto 95% das compras eram recusadas. Agora
  mostra quantas passam.
- Às 16h30 o texto culpava o provedor pelo mapa mesmo quando ele já falhava antes.
- O relatório citava o provedor lento em noites com fila, em que ele não prende conexão nenhuma.
- A réplica de leitura no teto aparecia como falta de conexões.
- Fila e sala de espera não deixavam preço no relatório.
- As conexões levavam a culpa por um mapa que saía do cache. Agora há dois limites, conexões e threads.
- O circuit breaker custa 1 hora (eram 2): com a sala de espera valendo 3, a proteção mais barata não cabia mais.
- Dez réplicas somavam 7.000 pedidos/s e engoliam a multidão sozinhas; subir mais dez nunca servia para nada. Com 3.800,
  serve.
- Quem vendia mais de 80% com 15 minutos fora aparecia como "caiu". Agora degradou.

**Ainda discutível.**

- A sala de espera ainda é a melhor resposta das 19h58 na maioria das noites. Abrir para todos aguenta em 2,9%
  delas, sempre com a CDN.
- Não mexer às 16h30 aguenta tanto quanto o circuit breaker na média (15,7% contra 15,3%), porque sobra dinheiro e
  tempo para o resto. Na mesma noite, trocar o nada pelo circuit breaker melhora 403 finais e piora 20.
- Sem mexer em nada às 14h, toda noite cai: a multidão é quase seis vezes o que a máquina atende.
- Quem conhece o assunto prevê as falhas das 20h, porque são as da tarde. A surpresa está em como elas se combinam.
