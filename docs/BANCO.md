# Banco de dados

## Como funciona

1. Cada ação é gravada primeiro no aparelho (IndexedDB).
2. Se você ligou a sincronização, a mudança vai para o seu banco no Supabase (Postgres).
3. Os outros aparelhos recebem essa mudança.

Sem internet, tudo fica numa fila e é enviado depois. Se dois aparelhos mudam a mesma coisa, vale a mudança mais nova. Se os dois contaram tempo, o que perdeu fica em **Recuperar sessão**.

## O que protege os dados

- **Cronômetro:** guarda a hora do play. Fechar o app não zera.
- **Windows:** toda mudança vira uma cópia em `Documentos/Painel de Estudos/Backups`. Ficam 60 arquivos diários.
- **Qualquer aparelho:** Histórico > Backup e conta > Exportar JSON.
- **Servidor:** cada pessoa só lê as próprias linhas.

**Sem Supabase, os dados ficam só naquele aparelho.** O `.exe` e o navegador têm bancos separados. Eles se juntam pela sincronização ou pelo JSON.

## Ligar a sincronização (uma vez, uns 15 minutos)

1. Crie um projeto grátis em supabase.com. Guarde a senha do banco.
2. Em **SQL Editor**, cole todo o arquivo `supabase/migrations/001_inicial.sql` e execute.
3. Em **Authentication > Users**, crie o seu usuário com e-mail e senha.
4. Em **Authentication > Sign In / Providers**, desligue novos cadastros.
5. Copie o endereço do projeto e a chave **publishable** (ou **anon**). Nunca use a chave secreta.
6. No app: Histórico > Backup e conta > Sincronização. Cole os dois e entre.
7. Repita o passo 6 em cada aparelho.

**Teste:** salve 1 questão no computador e veja no celular.

O plano grátis do Supabase pode pausar um projeto parado por dias. Os dados continuam no aparelho; reative pelo site. Confira os limites atuais antes de depender dele.

## Colocar o site na internet (para o celular)

1. Envie a pasta para um repositório privado no GitHub.
2. Na Vercel, importe o repositório. Tipo: Vite. Saída: `dist`.
3. Abra o endereço no iPhone (Safari) > Compartilhar > Adicionar à Tela de Início.
4. Opcional: defina `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY` na Vercel para não colar os dados em cada aparelho.

Login com Google é opcional e só no site: ative em Authentication > Providers e cadastre o endereço da Vercel nas URLs permitidas. No `.exe`, use e-mail e senha.
