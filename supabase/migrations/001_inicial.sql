-- Painel de Estudos: cole tudo no SQL Editor do Supabase e rode uma vez.
begin;

create table public.sync_counters (user_id uuid primary key references auth.users(id) on delete cascade, rev bigint not null default 0);

create table public.subjects (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  name text not null check (length(trim(name)) between 1 and 60), color text not null check (color ~* '^#[0-9a-f]{6}$'), archived boolean not null, sort integer not null);
create table public.exams (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  name text not null check (length(trim(name)) between 1 and 80), board text not null, exam_date date);
create table public.exam_subjects (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  exam_id uuid not null, subject_id uuid not null, weight integer not null check (weight >= 1));
create table public.tag_groups (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  name text not null check (length(trim(name)) between 1 and 40), sort integer not null);
create table public.tags (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  group_id uuid not null, name text not null check (length(trim(name)) between 1 and 40), archived boolean not null);
create table public.study_sessions (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  subject_id uuid not null, started_at timestamptz not null, study_day date not null, duration_ms bigint not null check (duration_ms >= 0),
  questions integer not null check (questions >= 0), correct integer not null check (correct >= 0), note text not null check (length(note) <= 2000),
  check (correct <= questions));
create table public.session_tags (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null, session_id uuid not null, tag_id uuid not null);
create table public.mock_exams (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  exam_id uuid, date date not null, name text not null check (length(trim(name)) between 1 and 80), board text not null, duration_min integer not null check (duration_min >= 0));
create table public.mock_exam_results (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  mock_exam_id uuid not null, subject_id uuid not null, questions integer not null check (questions >= 0), correct integer not null check (correct >= 0), check (correct <= questions));
create table public.flashcards (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  subject_id uuid not null, front text not null check (length(front) between 1 and 4000), back text not null check (length(back) between 1 and 8000), initial_level smallint not null check (initial_level between 0 and 2));
create table public.flashcard_tags (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null, flashcard_id uuid not null, tag_id uuid not null);
create table public.flashcard_reviews (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  flashcard_id uuid not null, rating smallint not null check (rating in (1,3,4)), reviewed_at timestamptz not null,
  kind text not null check (kind in ('fsrs','repeat','free')), retention double precision not null check (retention between 0.7 and 0.99));
create table public.active_timer (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  session_id uuid not null, subject_id uuid, running_since timestamptz, accumulated_ms bigint not null check (accumulated_ms >= 0), started_at timestamptz);
create table public.settings (user_id uuid not null references auth.users(id) on delete cascade, id uuid not null,
  active_exam_id uuid, daily_goal_min integer not null, pomodoro_min integer not null, retention double precision not null);

-- Colunas, chave, índice e segurança iguais em todas.
do $$
declare t text;
begin
  foreach t in array array['subjects','exams','exam_subjects','tag_groups','tags','study_sessions','session_tags','mock_exams','mock_exam_results',
    'flashcards','flashcard_tags','flashcard_reviews','active_timer','settings'] loop
    execute format('alter table public.%I add column updated_at timestamptz not null, add column deleted_at timestamptz, add column device_id text not null check (length(device_id) between 1 and 60), add column server_rev bigint not null, add primary key (user_id, id)', t);
    execute format('create unique index on public.%I (user_id, server_rev)', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy so_meus on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;
alter table public.sync_counters enable row level security;
create policy so_meus on public.sync_counters for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.sync_counters from anon, authenticated;
grant select on public.sync_counters to authenticated;

alter table public.exam_subjects add foreign key (user_id, exam_id) references public.exams (user_id, id), add foreign key (user_id, subject_id) references public.subjects (user_id, id);
alter table public.tags add foreign key (user_id, group_id) references public.tag_groups (user_id, id);
alter table public.study_sessions add foreign key (user_id, subject_id) references public.subjects (user_id, id);
alter table public.study_sessions add check (deleted_at is not null or duration_ms > 0 or questions > 0);
alter table public.session_tags add foreign key (user_id, session_id) references public.study_sessions (user_id, id), add foreign key (user_id, tag_id) references public.tags (user_id, id);
alter table public.mock_exams add foreign key (user_id, exam_id) references public.exams (user_id, id);
alter table public.mock_exam_results add foreign key (user_id, mock_exam_id) references public.mock_exams (user_id, id), add foreign key (user_id, subject_id) references public.subjects (user_id, id);
alter table public.flashcards add foreign key (user_id, subject_id) references public.subjects (user_id, id);
alter table public.flashcard_tags add foreign key (user_id, flashcard_id) references public.flashcards (user_id, id), add foreign key (user_id, tag_id) references public.tags (user_id, id);
alter table public.flashcard_reviews add foreign key (user_id, flashcard_id) references public.flashcards (user_id, id);
alter table public.active_timer add foreign key (user_id, subject_id) references public.subjects (user_id, id);
alter table public.settings add foreign key (user_id, active_exam_id) references public.exams (user_id, id);
create index on public.study_sessions (user_id, study_day);

-- Recebe mudanças. A trava no contador põe as gravações do usuário em fila,
-- então quem busca nunca pula um número que ainda não foi confirmado.
create function public.sync_push(changes jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid(); c jsonb; r jsonb; t text; n bigint; done boolean; cols text; sets text; cur jsonb; out jsonb := '[]';
begin
  if uid is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  if jsonb_typeof(changes) <> 'array' or jsonb_array_length(changes) > 500 then raise exception 'Lote inválido.'; end if;
  insert into public.sync_counters (user_id) values (uid) on conflict do nothing;
  perform 1 from public.sync_counters where user_id = uid for update;
  for c in select * from jsonb_array_elements(changes) loop
    t := c->>'table'; r := c->'row';
    begin
      if t is null or t not in ('subjects','exams','exam_subjects','tag_groups','tags','study_sessions','session_tags','mock_exams','mock_exam_results',
        'flashcards','flashcard_tags','flashcard_reviews','active_timer','settings') then raise exception 'Tabela desconhecida.'; end if;
      update public.sync_counters set rev = rev + 1 where user_id = uid returning rev into n;
      -- Relógio adiantado não ganha para sempre: no máximo 5 min no futuro.
      r := r || jsonb_build_object('user_id', uid, 'server_rev', n, 'updated_at', least((r->>'updated_at')::timestamptz, now() + interval '5 minutes'));
      select string_agg(format('%I', column_name), ',' order by ordinal_position),
             string_agg(format('%I = excluded.%I', column_name, column_name), ',' order by ordinal_position) filter (where column_name not in ('user_id','id'))
        into cols, sets from information_schema.columns where table_schema = 'public' and table_name = t;
      execute format('insert into public.%I as x (%s) select %s from jsonb_populate_record(null::public.%I, $1)
        on conflict (user_id, id) do update set %s
        where excluded.updated_at > x.updated_at or (excluded.updated_at = x.updated_at and excluded.device_id collate "C" >= x.device_id collate "C")
        returning true', t, cols, cols, t, sets) into done using r;
      if done then out := out || jsonb_build_object('table', t, 'id', r->>'id', 'status', 'ok');
      else
        execute format('select to_jsonb(x) from public.%I x where user_id = $1 and id = $2', t) into cur using uid, (r->>'id')::uuid;
        out := out || jsonb_build_object('table', t, 'id', r->>'id', 'status', 'stale', 'row', cur);
      end if;
      done := null;
    exception when others then
      out := out || jsonb_build_object('table', t, 'id', r->>'id', 'status', 'error', 'message', sqlerrm);
    end;
  end loop;
  return out;
end $$;

create function public.sync_pull(since bigint, lim integer) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid(); q text; out jsonb;
begin
  if uid is null then raise exception 'Entre na sua conta.' using errcode = '28000'; end if;
  select string_agg(format('(select %L as tab, x.server_rev as rev, to_jsonb(x) as row from public.%I x where x.user_id = $1 and x.server_rev > $2 order by x.server_rev limit $3)', t, t), ' union all ')
    into q from unnest(array['subjects','exams','exam_subjects','tag_groups','tags','study_sessions','session_tags','mock_exams','mock_exam_results',
    'flashcards','flashcard_tags','flashcard_reviews','active_timer','settings']) t;
  execute 'select coalesce(jsonb_agg(jsonb_build_object(''table'', tab, ''rev'', rev, ''row'', row) order by rev), ''[]'') from (select * from (' || q || ') u order by rev limit $3) v'
    into out using uid, coalesce(since, 0), least(greatest(coalesce(lim, 500), 1), 1000);
  return out;
end $$;

revoke all on function public.sync_push(jsonb), public.sync_pull(bigint, integer) from public, anon;
grant execute on function public.sync_push(jsonb), public.sync_pull(bigint, integer) to authenticated;

-- Aviso em tempo real: só diz "há novidade"; os dados vêm pelo sync_pull.
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then alter publication supabase_realtime add table public.sync_counters; end if;
end $$;
commit;
