-- 1. Challenge catalog -------------------------------------------------------
-- Five of the six legacy challenges promised a mate that does not exist on the
-- board, so nobody could complete the catalog. They are replaced in place, by
-- matching the old position, which is kept here as the record of what was there.
-- Every new line has one winning move per turn and forced replies.

update public.challenges challenge
set
  fen = replacement.fen,
  number_moves = replacement.number_moves,
  cpu_moves = replacement.cpu_moves,
  solution_moves = replacement.solution_moves,
  title = replacement.title,
  description = replacement.description,
  difficulty = replacement.difficulty,
  theme = replacement.theme,
  rating = replacement.rating,
  hint = replacement.hint
from (
  values
    (
      '6k1/5ppp/8/8/2Q5/8/5PPP/6K1 w - - 0 1',
      '6k1/5ppp/8/8/2Q5/8/5PPP/6K1 w - - 0 1',
      1,
      '[]'::jsonb,
      '["c4c8"]'::jsonb,
      'Matto del corridoio',
      'I tre pedoni che proteggono il re nero gli chiudono anche ogni uscita.',
      'beginner',
      'Ultima traversa',
      620,
      'Nessun pezzo nero difende l’ottava traversa.'
    ),
    (
      'r1bqkbnr/pppppppp/2n5/8/2B5/5N2/PPPPPPPP/RNBQK2R w KQkq - 0 1',
      'r2r2k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1',
      2,
      '["a8d8"]'::jsonb,
      '["d2d8", "a8d8", "d1d8"]'::jsonb,
      'Donna per l’ottava traversa',
      'Il Nero ha due torri a guardia dell’ultima traversa, il Bianco attacca d8 due volte.',
      'intermediate',
      'Ultima traversa',
      1000,
      'Conta quante volte è difesa la casa d8.'
    ),
    (
      '8/8/8/8/8/3Q4/4K3/7k w - - 0 1',
      '5r1k/pp2N1pp/8/7Q/8/3R4/PPP2PPP/6K1 w - - 0 1',
      2,
      '["h8h7"]'::jsonb,
      '["h5h7", "h8h7", "d3h3"]'::jsonb,
      'Matto di Anastasia',
      'Il cavallo in e7 toglie al re g8 e g6. Resta da aprire la colonna h.',
      'intermediate',
      'Cavallo e torre',
      1150,
      'La torre in d3 può arrivare in h3.'
    ),
    (
      'r3k2r/pppq1ppp/2n1bn2/3pp3/3PP3/2P1BN2/PP1N1PPP/R2QKB1R w KQkq - 0 1',
      '2kr3r/pp1n1ppp/2p5/8/5B2/5Q2/PPP1BPPP/2KR3R w - - 0 1',
      2,
      '["b7c6"]'::jsonb,
      '["f3c6", "b7c6", "e2a6"]'::jsonb,
      'Matto di Boden',
      'L’alfiere in f4 controlla già b8 e c7. L’altro aspetta una diagonale libera.',
      'advanced',
      'Alfieri incrociati',
      1250,
      'Se il pedone b7 cattura in c6, la casa a6 diventa interessante.'
    ),
    (
      '6k1/5ppp/8/8/8/8/5PPP/6K1 w - - 0 1',
      '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 16',
      2,
      '["d7b8"]'::jsonb,
      '["b3b8", "d7b8", "d1d8"]'::jsonb,
      'Morphy all’Opera di Parigi',
      'Parigi, 1858: Paul Morphy contro il duca di Brunswick e il conte Isouard. Il Bianco chiude in due mosse.',
      'advanced',
      'Partita dell’Opera',
      1350,
      'Il cavallo in d7 è l’unico pezzo che copre la colonna d.'
    ),
    (
      '8/8/3k4/8/3K4/8/8/8 w - - 0 1',
      '5rk1/5Npp/8/8/2Q5/8/5PPP/6K1 w - - 0 1',
      3,
      '["g8h8", "f8g8"]'::jsonb,
      '["f7h6", "g8h8", "c4g8", "f8g8", "h6f7"]'::jsonb,
      'Matto affogato',
      'Il re nero finisce chiuso dai suoi stessi pezzi. Servono tre mosse, tutte di scacco.',
      'expert',
      'Cavallo e donna',
      1650,
      'Comincia con uno scacco doppio.'
    )
) as replacement (
  old_fen, fen, number_moves, cpu_moves, solution_moves,
  title, description, difficulty, theme, rating, hint
)
where challenge.fen = replacement.old_fen;

-- 2. Game results ------------------------------------------------------------
-- A participant could write any winner on a game, reopen a finished one, or put
-- another player in the guest seat. Statistics and ranking read those columns.

revoke insert on table public.games from authenticated;
grant insert (name, host_id, guest_id, status, is_private, "time")
  on table public.games to authenticated;

drop policy if exists games_insert_host on public.games;
create policy games_insert_host on public.games
for insert to authenticated
with check (
  host_id = (select u.id from public.users u where u.auth_user_id = (select auth.uid()))
  and guest_id is null
  and status = 'waiting'
);

create or replace function private.enforce_game_update()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  current_profile_id integer;
  ply_count integer;
begin
  -- Migrations and the SQL editor carry no player session.
  if (select auth.uid()) is null and current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  select profile.id
  into current_profile_id
  from public.users profile
  where profile.auth_user_id = (select auth.uid());

  if current_profile_id is null then
    raise insufficient_privilege using message = 'Authenticated profile not found';
  end if;

  if new.id is distinct from old.id
    or new.name is distinct from old.name
    or new.host_id is distinct from old.host_id
    or new.created_at is distinct from old.created_at
    or new.is_private is distinct from old.is_private
    or new.join_code is distinct from old.join_code
    or new."time" is distinct from old."time"
  then
    raise insufficient_privilege using message = 'Game settings cannot be changed';
  end if;

  if old.status = 'waiting' then
    if old.guest_id is null
      and new.guest_id = current_profile_id
      and current_profile_id <> old.host_id
      and new.status = 'playing'
      and new.white_time_remaining is not distinct from old.white_time_remaining
      and new.black_time_remaining is not distinct from old.black_time_remaining
      and new.winner_id is not distinct from old.winner_id
      and new.result is not distinct from old.result
    then
      return new;
    end if;

    raise insufficient_privilege using message = 'Only a clean game join is allowed';
  end if;

  if current_profile_id is distinct from old.host_id
    and current_profile_id is distinct from old.guest_id
  then
    raise insufficient_privilege using message = 'Only players can update a game';
  end if;

  if new.guest_id is distinct from old.guest_id then
    raise insufficient_privilege using message = 'Players cannot be replaced';
  end if;

  if old.status = 'complete' then
    -- Both clients report the same result, so an identical write is harmless.
    if new.status is distinct from old.status
      or new.winner_id is distinct from old.winner_id
      or new.result is distinct from old.result
    then
      raise check_violation using message = 'The game is already finished';
    end if;

    return new;
  end if;

  if new.status = 'complete' then
    if new.result is null
      or new.result not in ('white', 'black', 'draw')
      or new.winner_id is distinct from (
        case new.result
          when 'white' then old.host_id
          when 'black' then old.guest_id
        end
      )
    then
      raise check_violation using message = 'Winner and result do not match';
    end if;

    select count(*)::integer
    into ply_count
    from public.game_moves move
    where move.game_id = old.id;

    -- By mate or on time, the side to move is always the one that lost.
    if new.result = (case when ply_count % 2 = 0 then 'white' else 'black' end) then
      raise check_violation using message = 'The side to move cannot be the winner';
    end if;

    -- Threefold repetition, the quickest draw, needs eight plies.
    if new.result = 'draw' and ply_count < 8 then
      raise check_violation using message = 'Too few moves for a draw';
    end if;

    return new;
  end if;

  if new.status is distinct from old.status
    or new.winner_id is not null
    or new.result is not null
  then
    raise check_violation using message = 'Invalid game state change';
  end if;

  return new;
end;
$$;

revoke all on function private.enforce_game_update() from public, anon, authenticated;

-- 3. Sign-up -----------------------------------------------------------------
-- A username already in use no longer blocks account creation, and signing up
-- can only claim a legacy profile that has no owner yet.

create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  short_id text := substr(new.id::text, 1, 8);
  chosen_username text;
  linked_profile_id integer;
begin
  chosen_username := left(
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'username'), ''),
      'player_' || short_id
    ),
    40
  );

  if exists (
    select 1
    from public.users profile
    where lower(profile.username) = lower(chosen_username)
      and lower(profile.email) is distinct from lower(new.email)
  ) then
    chosen_username := left(chosen_username, 31) || '_' || short_id;
  end if;

  insert into public.users (auth_user_id, full_name, email, username)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(new.email, '@', 1)
    ),
    new.email,
    chosen_username
  )
  on conflict (email) do update
  set auth_user_id = excluded.auth_user_id
  where public.users.auth_user_id is null
  returning public.users.id into linked_profile_id;

  if linked_profile_id is null then
    raise unique_violation using message = 'This email already belongs to a profile';
  end if;

  return new;
end;
$$;

revoke all on function private.handle_new_auth_user() from public, anon, authenticated;

-- 4. Realtime ----------------------------------------------------------------
-- The lobby, the online board and the chat listen to these three tables.

do $$
declare
  table_name text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return;
  end if;

  foreach table_name in array array['games', 'game_moves', 'messages'] loop
    if not exists (
      select 1
      from pg_publication_tables published
      where published.pubname = 'supabase_realtime'
        and published.schemaname = 'public'
        and published.tablename = table_name
    ) then
      execute format('alter publication supabase_realtime add table public.%I', table_name);
    end if;
  end loop;
end;
$$;
