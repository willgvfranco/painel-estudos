# Painel de Estudos

App de estudos que funciona sem internet, no Windows, no celular e no navegador.

## Usar no Windows

Depois de `npm run exe`, os programas ficam na pasta `release`:

- `PainelEstudos-Instalador-0.1.0.exe`: instala e cria atalho.
- `PainelEstudos-Portatil-0.1.0.exe`: abre sem instalar.

O Windows pode avisar que o programa é desconhecido, porque ele não tem assinatura paga. Clique em **Mais informações** e **Executar assim mesmo**.

Fechar a janela deixa o app na bandeja, perto do relógio. Lá dá para ver o tempo, pausar, continuar e sair.

Se o `npm run exe` falhar com "could not open file" ou caminho longo, gere por uma letra de unidade:
`subst P: .` → `cd P:\` → `npx electron-builder --win --publish never` → `subst P: /D`.

## Como o app se organiza

- **Matérias**: só nome e cor.
- **Projetos**: um concurso, um idioma ou qualquer estudo. Ligam matérias e dão peso a cada uma. A mesma matéria pode estar em vários projetos; as horas são da matéria e aparecem em todos. No banco, projeto é a tabela `exams` e o peso é `exam_subjects`.
- **Estudar**: cronômetro das matérias do projeto escolhido e, abaixo, a evolução: horas líquidas por dia em barras por matéria, meta diária, média de 7 dias e horas de hoje, semana, mês e total por matéria.
- **Ajustes**: login no Supabase (fica salvo), backup e meta diária. O endereço e a chave pública podem vir de `.env.local` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_KEY`), que não vai para o Git.

## Onde ficam os dados

Leia [docs/BANCO.md](docs/BANCO.md).

## Comandos

| Comando | O que faz |
|---|---|
| `npm install` | Baixa as dependências |
| `npm run dev` | Abre o site para desenvolver |
| `npm run app` | Abre o app do Windows sem empacotar |
| `npm run check` | Gera o site e testa lógica, banco, sincronização e telas |
| `npm run exe` | Gera os dois executáveis |
| `npm run test:exe` | Testa o programa empacotado |

Se o Electron reclamar que falta o programa: `node node_modules/electron/install.js`.

## Onde mudar cada coisa

| Quero mudar | Arquivo |
|---|---|
| Uma tela | `src/features/` (um arquivo por tela) |
| Criar uma aba | `src/App.tsx` |
| Cores e tamanhos | `src/styles.css` |
| Cores das matérias e dados iniciais | `src/db/repo.ts` |
| Contas do painel e alerta de 5 pontos | `src/domain/stats.ts` |
| Cronômetro | `src/domain/timer.ts` |
| Algoritmo dos flashcards | `src/domain/srs.ts` |
| Backup e CSV | `src/db/backup.ts` |
| Sincronização | `src/sync/engine.ts` (regras), `src/sync/supabase.ts` (servidor) |
| Janela do Windows | `electron/main.cjs` |

**Campo novo numa tabela:** mude `src/domain/types.ts`, `src/domain/validate.ts` e crie `supabase/migrations/002_nome.sql`. Não altere o `001` depois de usá-lo. `npm run check` mostra o que faltou.

## Testes

- `tests/unit`: contas, cronômetro, banco local, backup e sincronização. O SQL roda num Postgres de verdade, sem instalar nada.
- `tests/e2e`: app no Edge, sem internet, no celular e em dois aparelhos.
- `tests/exe`: o programa do Windows, inclusive encerrado à força.
