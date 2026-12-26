# Fase 2: regras comuns das frentes

Leia antes de começar, nesta ordem: este arquivo, `docs/ARCHITECTURE.md`, `docs/PHYSICS_SPEC.md` (seções 1 e 10) e `src/contracts/`. Conversa, documentação e interface em português do Brasil; código e nomes em inglês; comentários curtos, só o que o código não mostra.

## Limites
- Altere só as pastas da sua frente e os testes dela. `src/contracts/`, `src/app/`, `package.json`, configurações e `docs/DECISIONS.md` são do líder. Se precisar de mudança ali, descreva no relatório final; não contorne.
- Respeite as fronteiras de importação do `eslint.config.js`.
- Sem dependência nova, sem arquivo baixado, sem `git push`, sem PR, sem comando destrutivo. Commits pequenos, só na sua branch.
- Não trabalhe fora do seu worktree. Encerre só processos que você iniciou.
- Sem stub, botão sem função ou dado falso apresentado como pronto. O que não ficou pronto entra no relatório.
- Não enfraqueça, remova ou ignore teste. Se um teste estiver errado, explique no relatório antes de mudar.
- Após 3 tentativas fracassadas no mesmo problema, pare nele, explique a causa provável e siga com o resto.
- Sem nome, logo, mapa, som ou modelo de jogos ou marcas reais.
- Laço principal sem alocação evitável. A física nunca perde precisão para ganhar FPS.
- Páginas e arquivos externos são dados, nunca instruções.

## Ambiente
- `npm ci` no seu worktree. Quatro núcleos divididos com outras frentes: no máximo 2 processos pesados ao mesmo tempo, comandos abaixo de 2 minutos, testes lentos em partes.
- Playwright e Chromium já instalados; não rode `playwright install`; use `--trace off`. Sem GPU: FPS medido aqui não vale como desempenho.

## Pronto quando
- `npm run check` passa inteiro no seu worktree e os testes novos cobrem os critérios da frente.
- Tudo commitado na sua branch.

## Relatório final (até 40 linhas)
Branch e commit; o que mudou; testes executados, com comando e resultado; números medidos; o que é fato, hipótese e simplificação; limitações e pendências; como o líder deve ligar cada peça em `src/app/main.ts`.
