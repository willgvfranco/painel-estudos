# Plano: Painel de Estudos (PWA)

Data: 03/12/2026. Situação: primeira versão pronta (ver `README.md`). A maquete está em `maquete.html`.

**O que mudou em relação a este plano:**

- App do Windows em Electron, com login por e-mail e senha. Google só no site.
- Gráficos próprios em SVG no lugar do Chart.js: menos código para baixar.
- Flashcards usam FSRS-6 (biblioteca ts-fsrs) e guardam a dificuldade inicial. Não há `algorithm_version`.
- O endereço do banco pode ser digitado no app.

## 1. Resumo

- **App:** um único site instalável no iPhone e no Windows.
- **Stack:** Vite, React, TypeScript, Dexie (IndexedDB), Supabase e Vercel.
- **Custo:** R$ 0 nos planos gratuitos de hoje.
- **Maior mudança que sugiro:** peso por concurso. Auditor e Economista podem dar pesos diferentes à mesma matéria.
- **Maior limite:** no iPhone bloqueado, o tempo continua certo, mas o aviso do pomodoro não toca na hora.

## 2. O que existe no mercado

Li cinco páginas de produtos. São textos de venda; não testei os produtos. "Não vi" quer dizer que a página não mostrava.

| Produto | Preço visto | O que tem | O que aproveitar |
|---|---|---|---|
| [Papel de Trabalho](https://papeldetrabalho.com.br/) (Excel, só Windows) | R$ 99,99 | Cronômetro, ciclos, 32 tipos de gráfico, simulados, edital por tópicos, revisões | Abas separadas e acerto por matéria no simulado |
| [Spíndola](https://spindola-planilha.netlify.app/) (Google Sheets; página lida em parte) | R$ 57 | Ciclo por peso e dificuldade, revisões em 24h, 7 e 30 dias. Não vi cronômetro | Números principais no topo |
| [AprovAÇÃO](https://aprovacaoapp.com/) (web) | Grátis; Pro R$ 9,90/mês | Cronômetro que segue entre telas, metas por peso, sequência de dias. Não vi simulados | Cronômetro sempre vivo |
| [Estudei](https://estudei.com.br/) (web) | Não vi na página | Tempo, desempenho, progresso no edital, revisões | Um resumo do dia numa só tela |
| [Concurseiro do Excel](https://planilha-controle.com/concurseiro-do/) | Não vi | Filtros e simulados por matéria | Filtros fáceis |

O Deltinha bloqueou a leitura. Não encontrei planilhas da Hotmart na busca.

**Conclusão:** o básico do mercado é cronômetro, peso, questões e gráficos. O que vale fazer melhor é comparar meta e real sem trabalho manual, funcionar offline e guardar os dados com você. Se quiser começar a medir hoje, o AprovAÇÃO grátis serve até o app ficar pronto.

## 3. O concurso hoje

- **Não encontrei o edital de Auditor** até 03/12/2026. O [Estratégia, em 05/11](https://concursos.estrategia.com/portal/concurso-iss-blumenau-sc/), dizia que a FURB já estava contratada e que o edital viria em breve. Confira em [concursos.furb.br](https://concursos.furb.br/).
- **Prévia de 2026:** 40 questões: 10 de Português, 10 de Conhecimentos Gerais e 20 específicas.
- **A conta da prévia não fecha:** 40 × 0,2 dá 8 pontos, mas a notícia fala em 10. Espere o edital.
- **Prova de 2021 de Auditor:** 50 questões, 30 delas específicas. Matérias: Constitucional Tributário, Administrativo, Civil e Empresarial, Tributário Nacional, Tributário Municipal, Contabilidade e Auditoria.
- **Economista:** um resumo de busca citou 1 vaga + cadastro de reserva. Não confirmei na fonte.

**Sugestão:** acrescentar Civil e Empresarial, Auditoria e Conhecimentos Gerais à lista inicial. A prévia de 2026 e a prova de 2021 não mostram Raciocínio Lógico nem Economia para Auditor. Os pesos da maquete são inventados.

## 4. Telas

| Aba | O que você vê primeiro | Detalhes |
|---|---|---|
| Estudar | Três visões: Cronômetro, Questões e Flashcards. Abre no Cronômetro | A tela ganha a cor da matéria. Última matéria já vem escolhida: abrir e dar play usa 1 toque no app |
| Painel | Duas visões: Resumo e Evolução. No Resumo, a matéria com falta de tempo | Filtro por mês, matéria e tag; meta x real; horas por dia; semanas; horários; teoria x prática |
| Simulados | Evolução da nota | Total automático, piores matérias no topo, evolução de cada matéria |
| Matérias | Campo para adicionar e botão Remover em cada linha | Peso, cor, restaurar, tags. "+ Nova matéria" também fica no seletor do Estudar |
| Histórico | Visões Lista, Semana e Mês | Semana: matéria x dia. Mês: calendário com as matérias de cada dia. Filtros, editar, apagar, exportar, importar |

**Layout:** abas embaixo no celular e ao lado no notebook. Botões com 44 px ou mais.

**Cores:** 8 cores testadas para daltonismo entre vizinhas no fundo escuro. Da 9ª matéria em diante, a cor se repete e o nome fica sempre ao lado. O vermelho de alerta vem com ▼, para não depender da cor.

**Tags:** você cria as categorias e as tags. O app começa com Tipo (Teoria, Questões, Revisão, Lei seca), Fonte (Videoaula, PDF...) e Assunto (Juros, ISS...). Uma sessão pode ter várias tags. Remover uma tag preserva o histórico e dá para restaurar.

### Questões

- Uma linha por matéria: feitas, acertos e % na hora. Salva várias matérias de uma vez.
- Data e tags opcionais. Aparece no Painel, na Evolução e no Histórico.
- Grava em `study_sessions` com tempo zero. Não soma horas nem dias estudados.
- Se as questões já foram informadas na sessão, não repetir aqui. O app não consegue saber se são as mesmas.

### Flashcards

**Separados das questões.** Nada daqui entra em % de acerto, questões feitas ou simulados. O tempo conta só pelo cronômetro.

- **Adicionar rápido:** matéria, pergunta, resposta, dificuldade e tags na mesma tela. Salvar já abre o próximo e mantém as opções. Ctrl + Enter salva.
- **Vários de uma vez:** colar uma linha por card, no formato pergunta ; resposta. Se uma linha estiver errada, nenhuma é salva.
- **Revisar:** escolher matérias, tags (qualquer uma ou todas), Para hoje, Novos, Difíceis ou Todos, e a quantidade.
- **Dificuldade ao criar:** só define a ordem dos cards novos; os difíceis vêm antes. Não conta como revisão.

**Algoritmo: FSRS, pela biblioteca ts-fsrs.**

- Motivo: calcula a data pelo seu histórico. O preço é uma dependência e datas menos óbvias que uma regra fixa.
- Alternativa: SM-2, mais simples, com regras fixas de intervalo.
- Meta de memória: 85%, 90% (padrão) ou 95%. Quanto maior, mais revisões. É uma estimativa, não garantia.

| Botão | Quando usar | Nota no FSRS | Data |
|---|---|---|---|
| Difícil | Não lembrou ou quase não lembrou | Again (1) | Repete hoje; depois em 1 dia |
| Médio | Lembrou com esforço | Good (3) | Calculada |
| Fácil | Lembrou na hora | Easy (4) | Calculada |

- No FSRS, Hard (2) quer dizer "lembrei, mas foi difícil". Não usamos essa nota: seu Difícil cobre quem não lembrou.
- Ao repetir no mesmo dia, o card não muda de data outra vez.
- Modo Livre: embaralha e não muda datas.
- Revisar antes da data no modo FSRS conta o tempo real desde a última revisão.
- "Lembrou" = revisões Médio ou Fácil ÷ revisões feitas no FSRS. Repetições do mesmo dia ficam fora.
- A maquete usa as fórmulas e pesos padrão do FSRS-5 para mostrar o comportamento. O app usará a biblioteca, com testes.
- Isso traz para esta versão a revisão espaçada, que estava fora do escopo.

### Evolução

- **Período:** 7 dias, 30 dias, este mês, mês passado, tudo ou datas livres.
- **Filtros:** várias matérias e tags ao mesmo tempo. Entre categorias, vale E. Dentro da mesma, você escolhe qualquer uma ou todas.
- **Agrupar por:** matéria, qualquer categoria, matéria + tipo, semana ou mês.
- **Comparação:** com o período anterior de mesmo tamanho. Só aparece se houver dados desde o começo dele.
- **Mudança de acerto:** em pontos percentuais, com as questões somadas. Não é média de percentuais.
- **Amostra pequena:** menos de 20 questões recebe *.
- **Várias tags:** a sessão conta inteira em cada tag. A soma dos grupos pode passar do total; o total conta cada sessão uma vez.
- **Questões por hora:** todas as questões ÷ todas as horas do filtro. Inclui teoria e não mede velocidade de resolução.
- **Limite:** o acerto é da sessão. Se uma sessão misturar Juros e Crase, as duas recebem o mesmo resultado. Para separar, salve uma sessão para cada assunto.
- **Simulados:** continuam separados, como no seu escopo.

### Questões em todas as telas

Estudar mostra o acerto de hoje; Resumo, o geral e por matéria; Histórico, por sessão, dia e semana; Matérias, o acumulado. Ao salvar, o % aparece na hora.

### Histórico por período

- **Semana:** horas de cada matéria em cada dia, de segunda a domingo. No celular, vira uma lista por dia.
- **Mês:** calendário com as cores das matérias. Tocar num dia mostra as sessões.
- **Nas duas:** horas, dias, % do tempo e acerto de cada matéria, e quais não foram estudadas no período.
- **Dados:** não muda o banco. Usa `study_sessions.study_day`, com índice por usuário e dia.

### Remover matéria

- Remover arquiva: some dos seletores e das metas, mas o histórico fica. Dá para restaurar.
- Se o cronômetro estiver nela, é preciso salvar ou descartar antes.
- Nomes repetidos são recusados. A matéria nova entra com peso 1.

### Contas do painel

- **Meta:** peso da matéria ÷ soma dos pesos do concurso ativo.
- **Real:** tempo da matéria ÷ tempo das matérias desse concurso.
- **Alerta:** meta − real maior que 5 pontos percentuais. Usa os valores sem arredondar.
- **Acerto geral:** todos os acertos ÷ todas as questões. Não é média de percentuais.
- **Média por dia:** horas ÷ dias com tempo maior que zero.
- **Filtro de matéria:** esconde meta x real, porque a conta precisa de todas. Com filtro de tag, o real considera só o tempo daquela tag.
- **Dia da sessão:** dia em que começou, no fuso de São Paulo. Se passar da meia-noite, fica inteira no dia inicial.
- **Simulados** não entram nas horas nem nas questões do painel.

### Pomodoro

- Modos: Livre, 25 min e 50 min. A pausa de 5 ou 10 min é só sugerida.
- O pomodoro só avisa. Ele nunca pausa nem muda o tempo líquido.
- Com o app aberto, toca som e pode manter a tela acesa, se o aparelho deixar.
- Com o iPhone bloqueado, o app avisa ao voltar. Para avisar antes disso, seria preciso push, que você deixou fora do escopo. Use o timer do iPhone se precisar do som.
- Após 3h sem tocar no app, ele pergunta se você esqueceu o relógio ligado e deixa corrigir o tempo.

## 5. Tecnologia

| Escolha | Motivo | Preço da escolha |
|---|---|---|
| Vite + React + TS | Simples e com bom suporte a PWA | Mais pesado que Svelte |
| Dexie | IndexedDB com consultas fáceis e telas que se atualizam | Mais uma dependência |
| Sincronização própria | São poucas tabelas e um usuário | Precisa de bons testes |
| Chart.js, carregado só no Painel | Barras e linhas prontas, fácil no toque | Mais pesado que uPlot |
| Supabase | Login, Postgres e tempo real no mesmo lugar | Pausa por inatividade e não faz backup no grátis |
| Vercel Hobby | Deploy fácil pelo Git | Uso pessoal, sem fins comerciais |

**Alternativas de hospedagem:** Cloudflare Pages também serve, se um dia virar comercial. GitHub Pages serve, mas exige mais cuidado com as rotas. Firebase já traz modo offline, mas você perde o SQL e o Postgres.

### Limites gratuitos que importam

- **Banco:** 500 MB. Com 10 sessões por dia a cerca de 1 KB, são uns 4 MB por ano.
- **Pausa:** o Supabase pausa após 7 dias com pouca atividade. Avisa por e-mail e dá para reativar por até 1 ano ([regra](https://supabase.com/docs/guides/platform/free-project-pausing.md)). O app continua funcionando offline.
- **Backup:** [não incluído no grátis](https://supabase.com/pricing.md). Sugiro um GitHub Action diário num repositório privado, que exporta os dados e gera atividade no banco. A chave fica nos Secrets do GitHub. Antes de contar com ele, testar uma restauração.
- **Se passar do grátis:** Supabase Pro começa em US$ 25/mês. Não deve ser preciso.
- **iPhone:** o [WebKit](https://webkit.org/blog/14403/updates-to-storage-policy/) pode apagar dados locais sob pressão. O app pedirá armazenamento persistente, mas o servidor é a cópia segura.

## 6. Sincronização

```
Ação na tela
  -> Dexie: grava o registro + a fila, na mesma transação
  -> tela atualiza na hora
  -> com rede: envia a fila, depois busca as novidades
  -> outro aparelho: Realtime avisa "há novidade", e ele busca
```

1. **Enviar:** em ordem: matérias, concursos, categorias, tags, sessões, tags das sessões, flashcards, tags dos flashcards, revisões, simulados. UUID permite repetir o envio sem duplicar.
2. **Conflito:** uma função no Postgres só aceita a linha se o `updated_at` dela for mais novo. Empate: vence o maior `device_id`.
3. **Buscar:** usa `server_rev`, um número que o servidor aumenta numa transação com trava por usuário. Usar `updated_at` aqui poderia perder uma alteração feita offline e enviada tarde.
4. **Apagar:** `deleted_at`. Também passa pela regra de conflito.
5. **Quando:** ao abrir, ao voltar à tela, ao voltar a rede, após mudança e a cada 60s com o app visível.
6. **Login:** após o primeiro login, o app abre offline. Sessão expirada pede novo login, sem apagar a fila. Sair com fila pendente pede confirmação.

**Relógio errado num aparelho:** pode vencer um conflito que não deveria. Recusar horários mais de 5 min no futuro e ajustar pelo relógio do servidor quando online.

### Cronômetro ativo

- Play cria o ID da sessão. Salvar usa esse mesmo ID. Se dois aparelhos salvarem, vira uma sessão só.
- Play: `running_since = agora`. Pause: soma o intervalo em `accumulated_ms` e limpa `running_since`.
- Salvar ou descartar zera o cronômetro com um novo `updated_at`.
- Salvar grava a sessão e limpa o cronômetro na mesma transação, no aparelho e no servidor.
- Trocar de matéria com tempo no relógio salva a sessão atual e começa outra.
- Se dois aparelhos derem play offline, vence a última alteração. A outra contagem vira rascunho em "Recuperar sessão", sem perder tempo em silêncio.

## 7. Modelo de dados

Mantém suas cinco tabelas e acrescenta as novas abaixo. O que muda está abaixo. Todas as tabelas sincronizadas têm `user_id`, `updated_at`, `deleted_at`, `device_id` e `server_rev`.

```sql
-- novas
flashcards(id uuid pk, subject_id uuid, front text, back text, initial_level smallint)
flashcard_tags(id uuid pk, flashcard_id uuid, tag_id uuid, unique (user_id, flashcard_id, tag_id))
flashcard_reviews(id uuid pk, flashcard_id uuid, rating smallint check (rating in (1,3,4)),
                  kind text check (kind in ('fsrs','repeat','free')),
                  desired_retention numeric, algorithm_version text,
                  reviewed_at timestamptz)
exams(id uuid pk, name text, board text, exam_date date null, is_active bool)
exam_subjects(id uuid pk, exam_id uuid, subject_id uuid, weight int check (weight >= 1),
              unique (user_id, exam_id, subject_id))
tag_groups(id uuid pk, name text, sort int)
tags(id uuid pk, group_id uuid, name text, color text, archived bool)
session_tags(id uuid pk, session_id uuid, tag_id uuid, unique (user_id, session_id, tag_id))

-- mudanças
subjects        -- sem weight: o peso vai para exam_subjects
study_sessions  -- + study_day date, note text
                -- check (duration_ms >= 0 and questions >= 0
                --        and correct between 0 and questions)
                -- check (duration_ms > 0 or questions > 0)
mock_exams      -- + exam_id uuid null
mock_exam_results -- check (correct between 0 and questions)
                  -- unique (user_id, mock_exam_id, subject_id)
active_timer    -- + session_id uuid, pomodoro_min int, updated_at
```

- `exam_subjects`, `session_tags`, `flashcard_tags` e `mock_exam_results`: ID gerado dos próprios campos (UUID v5), para dois aparelhos offline não criarem duplicatas.
- A próxima data de um flashcard é calculada pelas revisões `fsrs`, em ordem de `reviewed_at` e `id`. Assim, duas revisões offline não se apagam. Desfazer usa `deleted_at`.
- RLS em todas: `USING` e `WITH CHECK` com `user_id = auth.uid()`.
- Chaves estrangeiras com `(user_id, id)`, para não apontar para dados de outra pessoa.
- A chave pública do Supabase pode aparecer no navegador; a RLS protege os dados. A `service_role` nunca vai para o front nem para o Git.
- Login aceita só a sua conta: desligar novos cadastros após criá-la.
- Importar JSON: valida tudo, mostra uma prévia e grava numa transação. Reimportar não duplica. CSV serve para sessões; JSON é o backup completo.

## 8. Pastas

```
src/
  app/          rotas, abas, tema
  features/     estudar, questoes, flashcards, painel, simulados, materias, historico
  domain/       cronômetro e contas; funções puras, sem React
  db/           Dexie e migrações
  sync/         fila, envio, busca, conflito
  ui/           botões, campos, gráficos
supabase/migrations/
tests/
```

## 9. Etapas

| # | Entrega | Como você testa |
|---|---|---|
| 0 | PWA vazio na Vercel + login Google | Instala no iPhone e entra. Se o login falhar, usar código por e-mail |
| 1 | Matérias + cronômetro local | Dê play, feche o app por 10 min, abra e confira |
| 2 | Sessões, Questões, Histórico, Painel, JSON/CSV | Compare o painel com uma planilha de teste; apague tudo e importe |
| 3 | Simulados + Flashcards | Lance as matérias e confira o total; revise um card e confira a próxima data |
| 4 | Supabase + sincronização | Modo avião no celular, altere, volte a rede, olhe o notebook |
| 5 | Offline completo, backup, acabamento | Teste a lista de aceite inteira |

**Única mudança na sua ordem:** a etapa 0. Login Google em PWA no iPhone já deu problema para outras pessoas. É melhor descobrir no começo.

## 10. Decisões para você aprovar

Minha sugestão vem primeiro.

1. **Peso por concurso?** Sim. Alternativa: um peso só, mais simples, mas errado se estudar para os dois cargos.
2. **Vercel?** Sim. Alternativa: Cloudflare Pages.
3. **Fazer a etapa 0?** Sim.
4. **Aviso com iPhone bloqueado?** Deixar para depois, como no seu escopo.

## 11. Boas ideias para depois

Edital por tópicos, caderno de erros, contagem até a prova e aviso push.
