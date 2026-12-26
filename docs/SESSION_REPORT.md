# Relatório da sessão: tokens, tempo e loops

Do primeiro pedido até a entrega da vibração do controle, em 2026-12-25. Os números foram medidos no registro da própria sessão. A preparação deste relatório não entra na conta.

| | Total |
|---|---|
| Tokens | cerca de 184 milhões |
| Tempo de trabalho | cerca de 5h40 |
| Loops (cada vez que o modelo pensa e age) | 750 |

## Tokens

| Tipo | Quantidade |
|---|---|
| Contexto relido do cache | 169,9 milhões (92%) |
| Contexto gravado no cache | 8,3 milhões |
| Entrada nova, quase tudo pesquisa na web | 3,6 milhões |
| Escritos pelo modelo: código, textos e raciocínio | 2,0 milhões |

O total é alto porque cada loop relê a conversa inteira. O programa calcula um custo de US$ 121 a preço de tabela da API. Isso é uma estimativa, não a cobrança de um plano de assinatura.

## Por fase

| Fase | Trabalho | Loops | Tokens | Escritos |
|---|---|---|---|---|
| Discovery | 28 min | 141 | 25,0 milhões | 366 mil |
| Fase 1 | 1h20 | 108 | 27,3 milhões | 250 mil |
| Fase 2 | 3h37 | 487 | 117,5 milhões | 1,03 milhão |
| Vibração e menus pelo controle | 15 min | 14 | 2,6 milhões | 34 mil |

As fases somam 172 milhões, e não 184, porque esta tabela não inclui as pesquisas na web nem os resumos automáticos da conversa.

## Tempo

- **Do início ao fim:** 17h20 de relógio.
- **Parado:** 11h41. Foram 2h06 no intervalo do limite de uso; o resto foi espera por resposta ou aprovação do dono.
- **Subagentes:** cerca de 6h somadas, boa parte em paralelo.

## Loops em detalhe

- **Quem fez:** 312 do líder e 438 dos subagentes.
- **Subagentes:** 12, sendo 5 de pesquisa, 4 de implementação, 1 revisor e 2 para ler páginas da web.
- **Ações:** 1.365 usos de ferramentas.
- **Testes:** cerca de 160 comandos de teste.
- **Revisão independente:** 2 passadas.
- **Mensagens do dono:** 15.
- **Repetição automática agendada:** nenhuma.

## Como foi medido

- **Total de tokens e custo:** contador do próprio programa, que inclui pesquisas e resumos automáticos.
- **Fases e loops:** registros do líder e dos subagentes, contando cada resposta do modelo uma vez.
- **Tempo de trabalho:** relógio menos as pausas de mais de 5 minutos. Pode incluir alguns minutos de espera.
- **Comandos de teste:** contados pelo texto do comando, por isso o número é aproximado.

## Leitura

A Fase 2 levou 68% dos tokens da tabela por fase, e dois terços disso foram dos subagentes. Para gastar menos na Fase 3, a maior economia seria usar menos agentes em paralelo.
