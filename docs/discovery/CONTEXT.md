# Contexto comum do discovery

Data: 2026-12-25. Fase 0. Ninguém escreve código de produção nesta fase.

## Respostas do dono do projeto

| Item | Resposta | Origem |
|---|---|---|
| Computador | "RTX 4060s", Ryzen 7 ("amd5"), 32 GB de RAM | Resposta direta. O modelo exato da GPU precisa ser confirmado: não existe RTX 4060 Super; pode ser RTX 4060 ou 4060 Ti |
| Medição de FPS real | Fica como TODO nos docs; não bloqueia o discovery | Resposta direta |
| Carro | Primeira resposta: asset CC-BY detalhado, com crédito. Ampliada depois para modelos realistas e licenças NC (última linha) | Resposta direta |
| Controle principal | Teclado; gamepad também funciona | Resposta direta |
| Navegador | Chrome desktop | Suposição (padrão do briefing) |
| Experiência com drift | Iniciante | Suposição (padrão do briefing) |
| Realismo x diversão | Física realista com assistências ligadas | Suposição (padrão do briefing) |
| Uso | Só local, sem intenção de comercializar | Resposta direta (mensagem posterior) |
| Realismo do carro | "pode pegar modelos realistas": realismo visual tem prioridade, e licenças NC passam a ser aceitas. Modelos extraídos de outros jogos e assets sem licença clara continuam fora | Resposta direta (mensagem posterior) |
| Orçamento para assets | Zero | Suposição (padrão do briefing) |

## Limites deste ambiente

- Container sem GPU: qualquer FPS medido aqui é de renderização por software e não vale para o G5.
- A rede do shell bloqueia Poly Haven, Kenney, Quaternius, ambientCG, Freesound e Sketchfab. npm está liberado.
