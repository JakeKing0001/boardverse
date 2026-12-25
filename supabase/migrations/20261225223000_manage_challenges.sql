-- The administrator adds, corrects and hides challenges from the site. The
-- database replays the solution before accepting it, so a challenge that cannot
-- be solved never reaches the catalogue.

alter table public.challenges add column if not exists hidden_at timestamptz;

drop policy if exists challenges_read_public on public.challenges;
create policy challenges_read_public on public.challenges
for select to anon, authenticated
using (hidden_at is null);

-- 1. Daily challenge ---------------------------------------------------------
-- The daily challenge depends on the whole catalogue: without a note of the one
-- already shown, a new challenge would change it in the middle of the day.

create table if not exists private.daily_picks (
  day date primary key,
  challenge_id bigint not null references public.challenges(id) on delete cascade
);
alter table private.daily_picks enable row level security;
revoke all on table private.daily_picks from public, anon, authenticated;

create or replace function private.daily_challenge_id(target_day date)
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select pick.challenge_id::integer
      from private.daily_picks pick
      join public.challenges challenge on challenge.id = pick.challenge_id
      where pick.day = target_day and challenge.hidden_at is null
    ),
    (
      select shuffled.id::integer
      from (
        select
          challenge.id,
          row_number() over (order by md5(challenge.fen)) - 1 as position,
          count(*) over () as total
        from public.challenges challenge
        where challenge.hidden_at is null
      ) shuffled
      where shuffled.position = (target_day - date '2026-01-01') % shuffled.total
    )
  );
$$;

create or replace function private.keep_daily_challenge()
returns void
language sql
security definer
set search_path = ''
as $$
  with today as (select (now() at time zone 'Europe/Rome')::date as day)
  insert into private.daily_picks (day, challenge_id)
  select today.day, private.daily_challenge_id(today.day)
  from today
  where private.daily_challenge_id(today.day) is not null
  on conflict (day) do update set challenge_id = excluded.challenge_id;
$$;

-- 2. Positions ---------------------------------------------------------------

-- The functions that move the pieces trust the position they receive.
create or replace function private.is_playable_position(fen text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  board text;
  white_to_move boolean;
begin
  if fen is null
    or fen !~ '^[pnbrqkPNBRQK1-8/]+ [wb] (-|KQ?k?q?|Qk?q?|kq?|q) (-|[a-h][36]) \d{1,3} \d{1,4}$'
    or (
      select count(*) <> 8 or bool_or(char_length(private.chess_board(rank)) <> 8)
      from regexp_split_to_table(split_part(fen, ' ', 1), '/') rank
    )
  then
    return false;
  end if;

  board := private.chess_board(fen);
  white_to_move := split_part(fen, ' ', 2) = 'w';
  return char_length(replace(board, 'K', '')) = 63
    and char_length(replace(board, 'k', '')) = 63
    and left(board, 8) || right(board, 8) !~ '[pP]'
    -- The side that is not to move cannot be in check.
    and not private.chess_attacked(
      board,
      position(case when white_to_move then 'k' else 'K' end in board) - 1,
      white_to_move
    );
end;
$$;

-- 3. Administrator -----------------------------------------------------------

create or replace function public.admin_list_challenges()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', challenge.id,
      'position', challenge.sort_order,
      'fen', challenge.fen,
      'moves', challenge.solution_moves,
      'difficulty', challenge.difficulty,
      'rating', challenge.rating,
      'hidden', challenge.hidden_at is not null,
      'texts', challenge.translations || jsonb_build_object('it', jsonb_build_object(
        'title', challenge.title,
        'description', challenge.description,
        'theme', challenge.theme,
        'hint', coalesce(challenge.hint, '')
      ))
    ) order by challenge.sort_order nulls last, challenge.id)
    from public.challenges challenge
  ), '[]'::jsonb);
end;
$$;

-- `challenge`: id (missing for a new one), fen, moves (the whole line, replies
-- included), difficulty, rating and the texts in the five languages.
create or replace function public.admin_save_challenge(challenge jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.require_admin();
  saved_id bigint := (challenge ->> 'id')::bigint;
  start_fen constant text := challenge ->> 'fen';
  texts constant jsonb := challenge -> 'texts';
  position_fen text := challenge ->> 'fen';
  line text[];
  reply_moves jsonb;
  is_new constant boolean := challenge ->> 'id' is null;
  language_code text;
begin
  if not private.is_playable_position(start_fen) then
    raise check_violation using message = 'Invalid position';
  end if;

  if jsonb_typeof(challenge -> 'moves') is distinct from 'array' then
    raise check_violation using message = 'Invalid solution';
  end if;
  line := array(select jsonb_array_elements_text(challenge -> 'moves'));
  if cardinality(line) % 2 = 0 or cardinality(line) > 15 then
    raise check_violation using message = 'Invalid solution';
  end if;
  for i in 1..cardinality(line) loop
    if line[i] !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then
      raise check_violation using message = 'Invalid solution';
    end if;
    position_fen := private.chess_play(
      position_fen, substr(line[i], 1, 2), substr(line[i], 3, 2), nullif(substr(line[i], 5), '')
    );
    if position_fen is null then
      raise check_violation using message = 'Invalid solution';
    end if;
  end loop;
  if private.chess_ending(position_fen) is distinct from 'checkmate' then
    raise check_violation using message = 'Invalid solution';
  end if;

  foreach language_code in array array['it', 'en', 'es', 'fr', 'de'] loop
    if char_length(trim(coalesce(texts -> language_code ->> 'title', ''))) not between 1 and 80
      or char_length(trim(coalesce(texts -> language_code ->> 'description', ''))) not between 1 and 300
      or char_length(trim(coalesce(texts -> language_code ->> 'theme', ''))) not between 1 and 60
      or char_length(trim(coalesce(texts -> language_code ->> 'hint', ''))) not between 1 and 200
    then
      raise check_violation using message = 'Missing or too long text';
    end if;
  end loop;

  select coalesce(jsonb_agg(to_jsonb(line[i]) order by i), '[]'::jsonb)
  into reply_moves
  from generate_series(2, cardinality(line), 2) i;

  perform private.keep_daily_challenge();

  if is_new then
    insert into public.challenges (fen, number_moves, sort_order)
    select start_fen, (cardinality(line) + 1) / 2, coalesce(max(other.sort_order), 0) + 1
    from public.challenges other
    returning id into saved_id;
  end if;

  update public.challenges saved
  set
    fen = start_fen,
    number_moves = (cardinality(line) + 1) / 2,
    cpu_moves = reply_moves,
    solution_moves = to_jsonb(line),
    difficulty = challenge ->> 'difficulty',
    rating = (challenge ->> 'rating')::integer,
    title = trim(texts -> 'it' ->> 'title'),
    description = trim(texts -> 'it' ->> 'description'),
    theme = trim(texts -> 'it' ->> 'theme'),
    hint = trim(texts -> 'it' ->> 'hint'),
    translations = (
      select jsonb_object_agg(code, jsonb_build_object(
        'title', trim(texts -> code ->> 'title'),
        'description', trim(texts -> code ->> 'description'),
        'theme', trim(texts -> code ->> 'theme'),
        'hint', trim(texts -> code ->> 'hint')
      ))
      from unnest(array['en', 'es', 'fr', 'de']) code
    )
  where saved.id = saved_id;
  if not found then
    raise no_data_found using message = 'Challenge not found';
  end if;

  insert into private.admin_log (admin_id, action, details)
  values (
    caller_id,
    case when is_new then 'add_challenge' else 'edit_challenge' end,
    trim(texts -> 'it' ->> 'title')
  );
  return saved_id;
end;
$$;

create or replace function public.admin_hide_challenge(target_challenge_id integer, hidden boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.require_admin();
  changed_title text;
begin
  if hidden and (
    select count(*) from public.challenges other
    where other.hidden_at is null and other.id <> target_challenge_id
  ) = 0 then
    raise check_violation using message = 'At least one challenge must stay visible';
  end if;

  perform private.keep_daily_challenge();
  update public.challenges changed
  set hidden_at = case when hidden then now() end
  where changed.id = target_challenge_id and (changed.hidden_at is not null) <> hidden
  returning changed.title into changed_title;
  if changed_title is null then
    raise no_data_found using message = 'Challenge not found';
  end if;

  insert into private.admin_log (admin_id, action, details)
  values (caller_id, case when hidden then 'hide_challenge' else 'show_challenge' end, changed_title);
end;
$$;

revoke all on function private.daily_challenge_id(date) from public, anon, authenticated;
revoke all on function private.keep_daily_challenge() from public, anon, authenticated;
revoke all on function private.is_playable_position(text) from public, anon, authenticated;
revoke all on function public.admin_list_challenges() from public, anon;
revoke all on function public.admin_save_challenge(jsonb) from public, anon;
revoke all on function public.admin_hide_challenge(integer, boolean) from public, anon;
grant execute on function public.admin_list_challenges() to authenticated;
grant execute on function public.admin_save_challenge(jsonb) to authenticated;
grant execute on function public.admin_hide_challenge(integer, boolean) to authenticated;
