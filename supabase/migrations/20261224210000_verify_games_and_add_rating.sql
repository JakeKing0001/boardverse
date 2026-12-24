-- The database now referees online games: it checks every move, detects mate,
-- draws and lost time by itself, and updates an Elo rating. Clients can no
-- longer write results.
--
-- Boards are 64 characters in FEN order (a8 = 0 ... h1 = 63), '.' for empty.

-- 1. Chess rules -------------------------------------------------------------

create or replace function private.chess_attacked(b text, sq integer, by_white boolean)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  sq_row constant integer := sq / 8;
  sq_col constant integer := sq % 8;
  row_steps constant integer[] := array[-1, 1, 0, 0, -1, -1, 1, 1];
  col_steps constant integer[] := array[0, 0, -1, 1, -1, 1, -1, 1];
  knight_rows constant integer[] := array[-2, -2, -1, -1, 1, 1, 2, 2];
  knight_cols constant integer[] := array[-1, 1, -2, 2, -2, 2, -1, 1];
  pawn_row constant integer := sq_row + case when by_white then 1 else -1 end;
  piece text;
  r integer;
  c integer;
begin
  for i in 1..8 loop
    r := sq_row + knight_rows[i];
    c := sq_col + knight_cols[i];
    if r between 0 and 7 and c between 0 and 7
      and substr(b, r * 8 + c + 1, 1) = (case when by_white then 'N' else 'n' end)
    then
      return true;
    end if;
  end loop;

  if pawn_row between 0 and 7 then
    if sq_col > 0 and substr(b, pawn_row * 8 + sq_col, 1) = (case when by_white then 'P' else 'p' end)
      or sq_col < 7 and substr(b, pawn_row * 8 + sq_col + 2, 1) = (case when by_white then 'P' else 'p' end)
    then
      return true;
    end if;
  end if;

  -- Directions 1-4 are straight, 5-8 diagonal.
  for i in 1..8 loop
    r := sq_row + row_steps[i];
    c := sq_col + col_steps[i];
    while r between 0 and 7 and c between 0 and 7 loop
      piece := substr(b, r * 8 + c + 1, 1);
      if piece <> '.' then
        if (piece = upper(piece)) = by_white then
          piece := upper(piece);
          if piece = 'Q'
            or piece = (case when i <= 4 then 'R' else 'B' end)
            or piece = 'K' and greatest(abs(r - sq_row), abs(c - sq_col)) = 1
          then
            return true;
          end if;
        end if;
        exit;
      end if;
      r := r + row_steps[i];
      c := c + col_steps[i];
    end loop;
  end loop;

  return false;
end;
$$;

-- The board after a move, or null when the move is illegal. A pawn reaching
-- the last rank becomes the given piece.
create or replace function private.chess_board_after(
  b text,
  white boolean,
  castling text,
  ep integer,
  f integer,
  t integer,
  promotion text default 'q'
)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  piece text := substr(b, f + 1, 1);
  target constant text := substr(b, t + 1, 1);
  kind constant text := upper(piece);
  rows_moved constant integer := t / 8 - f / 8;
  cols_moved constant integer := t % 8 - f % 8;
  forward constant integer := case when white then -1 else 1 end;
  step integer;
  square integer;
  result text := b;
begin
  if f = t or piece = '.' or (piece = kind) <> white
    or target <> '.' and (target = upper(target)) = white
  then
    return null;
  end if;

  if kind = 'N' then
    if abs(rows_moved * cols_moved) <> 2 then
      return null;
    end if;

  elsif kind = 'P' then
    if cols_moved = 0 then
      if target <> '.' then
        return null;
      end if;
      if rows_moved = 2 * forward then
        if f / 8 <> (case when white then 6 else 1 end)
          or substr(b, f + 8 * forward + 1, 1) <> '.'
        then
          return null;
        end if;
      elsif rows_moved <> forward then
        return null;
      end if;
    elsif abs(cols_moved) = 1 and rows_moved = forward then
      if target = '.' then
        if t is distinct from ep then
          return null;
        end if;
        result := overlay(result placing '.' from (f / 8) * 8 + t % 8 + 1 for 1);
      end if;
    else
      return null;
    end if;
    if t / 8 in (0, 7) then
      piece := case when white then upper(promotion) else lower(promotion) end;
    end if;

  elsif kind = 'K' and rows_moved = 0 and abs(cols_moved) = 2 then
    if f <> (case when white then 60 else 4 end)
      or strpos(castling, case
        when white then case when cols_moved > 0 then 'K' else 'Q' end
        else case when cols_moved > 0 then 'k' else 'q' end
      end) = 0
      or cols_moved > 0 and substr(b, f + 2, 2) <> '..'
      or cols_moved < 0 and substr(b, f - 2, 3) <> '...'
      or private.chess_attacked(b, f, not white)
      or private.chess_attacked(b, (f + t) / 2, not white)
    then
      return null;
    end if;
    result := overlay(result placing '.' from case when cols_moved > 0 then f + 4 else f - 3 end for 1);
    result := overlay(result placing case when white then 'R' else 'r' end from (f + t) / 2 + 1 for 1);

  elsif kind = 'K' then
    if greatest(abs(rows_moved), abs(cols_moved)) <> 1 then
      return null;
    end if;

  else
    if rows_moved = 0 or cols_moved = 0 then
      if kind = 'B' then
        return null;
      end if;
    elsif abs(rows_moved) <> abs(cols_moved) or kind = 'R' then
      return null;
    end if;
    step := sign(rows_moved)::integer * 8 + sign(cols_moved)::integer;
    square := f + step;
    while square <> t loop
      if substr(b, square + 1, 1) <> '.' then
        return null;
      end if;
      square := square + step;
    end loop;
  end if;

  result := overlay(result placing '.' from f + 1 for 1);
  result := overlay(result placing piece from t + 1 for 1);
  if private.chess_attacked(
    result,
    strpos(result, case when white then 'K' else 'k' end) - 1,
    not white
  ) then
    return null;
  end if;

  return result;
end;
$$;

create or replace function private.chess_square(name text)
returns integer
language sql
immutable
set search_path = ''
as $$
  select case
    when name ~ '^[a-h][1-8]$'
      then (8 - substr(name, 2, 1)::integer) * 8 + ascii(name) - 97
  end;
$$;

create or replace function private.chess_board(fen text)
returns text
language sql
immutable
set search_path = ''
as $$
  select replace(replace(replace(replace(replace(replace(replace(replace(replace(
    split_part(fen, ' ', 1),
    '/', ''), '1', '.'), '2', '..'), '3', '...'), '4', '....'), '5', '.....'),
    '6', '......'), '7', '.......'), '8', '........');
$$;

-- The FEN after a move, or null when the move is illegal. Like chess.js, the en
-- passant square is written only when the capture is really possible.
create or replace function private.chess_play(
  fen text,
  from_sq text,
  to_sq text,
  promotion text default null
)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  b constant text := private.chess_board(fen);
  white constant boolean := split_part(fen, ' ', 2) = 'w';
  castling text := split_part(fen, ' ', 3);
  f constant integer := private.chess_square(from_sq);
  t constant integer := private.chess_square(to_sq);
  kind constant text := upper(substr(b, f + 1, 1));
  board text;
  ep_square integer;
  ep_name text := '-';
  placement text := '';
begin
  if f is null or t is null
    or (kind = 'P' and t / 8 in (0, 7)) <> (promotion is not null)
    or promotion not in ('q', 'r', 'b', 'n')
  then
    return null;
  end if;

  board := private.chess_board_after(
    b, white, castling, private.chess_square(split_part(fen, ' ', 4)), f, t, promotion
  );
  if board is null then
    return null;
  end if;

  if kind = 'K' then
    castling := translate(castling, case when white then 'KQ' else 'kq' end, '');
  end if;
  if 63 in (f, t) then castling := replace(castling, 'K', ''); end if;
  if 56 in (f, t) then castling := replace(castling, 'Q', ''); end if;
  if 7 in (f, t) then castling := replace(castling, 'k', ''); end if;
  if 0 in (f, t) then castling := replace(castling, 'q', ''); end if;

  if kind = 'P' and abs(t - f) = 16 then
    ep_square := (f + t) / 2;
    if t % 8 > 0
        and private.chess_board_after(board, not white, '-', ep_square, t - 1, ep_square) is not null
        and upper(substr(board, t, 1)) = 'P'
      or t % 8 < 7
        and private.chess_board_after(board, not white, '-', ep_square, t + 1, ep_square) is not null
        and upper(substr(board, t + 2, 1)) = 'P'
    then
      ep_name := chr(97 + ep_square % 8) || (8 - ep_square / 8);
    end if;
  end if;

  for i in 0..7 loop
    placement := placement || case when i > 0 then '/' else '' end || substr(board, i * 8 + 1, 8);
  end loop;
  for run in reverse 8..1 loop
    placement := replace(placement, repeat('.', run), run::text);
  end loop;

  return concat_ws(' ',
    placement,
    case when white then 'b' else 'w' end,
    coalesce(nullif(castling, ''), '-'),
    ep_name,
    case
      when kind = 'P' or substr(b, t + 1, 1) <> '.' then 0
      else split_part(fen, ' ', 5)::integer + 1
    end,
    split_part(fen, ' ', 6)::integer + case when white then 0 else 1 end
  );
end;
$$;

-- How the position ends the game, or null when play goes on. Repetition needs
-- the whole game and is checked in submit_game_move.
create or replace function private.chess_ending(fen text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  b constant text := private.chess_board(fen);
  white constant boolean := split_part(fen, ' ', 2) = 'w';
  castling constant text := split_part(fen, ' ', 3);
  ep constant integer := private.chess_square(split_part(fen, ' ', 4));
  others constant text := upper(translate(b, '.Kk', ''));
  piece text;
  bishop_colours integer;
begin
  <<search>>
  begin
    for f in 0..63 loop
      piece := substr(b, f + 1, 1);
      continue when piece = '.' or (piece = upper(piece)) <> white;
      for t in 0..63 loop
        exit search when private.chess_board_after(b, white, castling, ep, f, t) is not null;
      end loop;
    end loop;

    return case
      when private.chess_attacked(b, strpos(b, case when white then 'K' else 'k' end) - 1, not white)
        then 'checkmate'
      else 'stalemate'
    end;
  end;

  if others in ('', 'N', 'B') then
    return 'insufficient_material';
  end if;
  if others ~ '^B+$' then
    select count(distinct (i / 8 + i % 8) % 2)
    into bishop_colours
    from generate_series(0, 63) i
    where upper(substr(b, i + 1, 1)) = 'B';
    if bishop_colours = 1 then
      return 'insufficient_material';
    end if;
  end if;

  if split_part(fen, ' ', 5)::integer >= 100 then
    return 'fifty_moves';
  end if;

  return null;
end;
$$;

-- 2. Verified games ----------------------------------------------------------

alter table public.game_moves
  add column if not exists fen text;

alter table public.games
  add column if not exists host_rating_change integer,
  add column if not exists guest_rating_change integer;

alter table public.games drop constraint if exists games_end_reason_check;
alter table public.games
  add constraint games_end_reason_check
  check (end_reason is null or end_reason in (
    'checkmate', 'timeout', 'resignation', 'agreement',
    'stalemate', 'repetition', 'fifty_moves', 'insufficient_material'
  ));

alter table public.user_statistics
  add column if not exists rating integer not null default 1200;

-- Positions for the games that are still being played.
do $$
declare
  current_game uuid;
  position_fen text;
  move record;
begin
  for move in
    select stored.*
    from public.game_moves stored
    join public.games game on game.id = stored.game_id
    where game.status = 'playing'
    order by stored.game_id, stored.ply
  loop
    if move.game_id is distinct from current_game then
      current_game := move.game_id;
      position_fen := 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    end if;
    position_fen := private.chess_play(position_fen, move.from_sq, move.to_sq, move.promotion);
    update public.game_moves set fen = position_fen where id = move.id;
  end loop;
end;
$$;

-- Closes a game and moves the Elo ratings (K = 32). Games abandoned before both
-- players have moved do not count for the rating.
create or replace function private.finish_game(
  target_game_id uuid,
  final_result text,
  reason text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  game public.games%rowtype;
  host_rating integer;
  guest_rating integer;
  host_change integer;
begin
  select candidate.* into game
  from public.games candidate
  where candidate.id = target_game_id
  for update;

  if (select count(*) from public.game_moves move where move.game_id = target_game_id) >= 2 then
    insert into public.user_statistics (user_id)
    values (game.host_id), (game.guest_id)
    on conflict (user_id) do nothing;

    perform 1
    from public.user_statistics statistic
    where statistic.user_id in (game.host_id, game.guest_id)
    order by statistic.user_id
    for update;

    select statistic.rating into host_rating
    from public.user_statistics statistic where statistic.user_id = game.host_id;
    select statistic.rating into guest_rating
    from public.user_statistics statistic where statistic.user_id = game.guest_id;

    host_change := round(32 * (
      case final_result when 'white' then 1.0 when 'draw' then 0.5 else 0.0 end
      - 1 / (1 + power(10::numeric, (guest_rating - host_rating) / 400.0))
    ))::integer;

    update public.user_statistics
    set rating = rating + case when user_id = game.host_id then host_change else -host_change end
    where user_id in (game.host_id, game.guest_id);
  end if;

  update public.games
  set
    status = 'complete',
    result = final_result,
    winner_id = case final_result when 'white' then game.host_id when 'black' then game.guest_id end,
    end_reason = reason,
    draw_offer_by = null,
    host_rating_change = host_change,
    guest_rating_change = -host_change
  where id = target_game_id;
end;
$$;

-- Seconds used so far by the player to move. The clock starts after White's
-- first move.
create or replace function private.seconds_used(target_game_id uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  with timed as (
    select
      move.ply,
      extract(epoch from move.created_at - lag(move.created_at) over (order by move.ply)) as seconds,
      max(move.ply) over () as last_ply,
      max(move.created_at) over () as last_at
    from public.game_moves move
    where move.game_id = target_game_id
  )
  select coalesce(
    sum(seconds) filter (where (last_ply - ply) % 2 = 1)
      , 0
  ) + coalesce(extract(epoch from now() - max(last_at)), 0)
  from timed;
$$;

create or replace function public.submit_game_move(
  target_game_id uuid,
  target_from_sq text,
  target_to_sq text,
  target_promotion text default null
)
returns setof public.game_moves
language plpgsql
security definer
set search_path = ''
as $$
declare
  start_fen constant text := 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  locked record;
  last_move public.game_moves%rowtype;
  move_count integer;
  new_fen text;
  ending text;
  inserted_move public.game_moves%rowtype;
begin
  select * into locked from private.lock_own_game(target_game_id, 'playing');

  select move.* into last_move
  from public.game_moves move
  where move.game_id = target_game_id
  order by move.ply desc
  limit 1;
  move_count := coalesce(last_move.ply, 0);

  if locked.caller_id <> (case
    when move_count % 2 = 0 then (locked.game).host_id
    else (locked.game).guest_id
  end) then
    raise insufficient_privilege using message = 'It is not your turn';
  end if;

  -- One second of tolerance for the time the move spends on the network.
  if private.seconds_used(target_game_id) > (locked.game)."time" + 1 then
    perform private.finish_game(
      target_game_id, case when move_count % 2 = 0 then 'black' else 'white' end, 'timeout'
    );
    return;
  end if;

  new_fen := private.chess_play(
    case when move_count = 0 then start_fen else last_move.fen end,
    target_from_sq, target_to_sq, target_promotion
  );
  if new_fen is null then
    raise check_violation using message = 'Illegal move';
  end if;

  insert into public.game_moves (
    game_id, from_sq, to_sq, moved_by, created_at, promotion, ply, fen
  )
  values (
    target_game_id, target_from_sq, target_to_sq, locked.caller_id, now(),
    target_promotion, move_count + 1, new_fen
  )
  returning * into inserted_move;

  ending := private.chess_ending(new_fen);
  if ending is null and 3 <= (
    select count(*)
    from (
      select start_fen as fen
      union all
      select move.fen from public.game_moves move where move.game_id = target_game_id
    ) reached
    where split_part(reached.fen, ' ', 1) = split_part(new_fen, ' ', 1)
      and split_part(reached.fen, ' ', 2) = split_part(new_fen, ' ', 2)
      and split_part(reached.fen, ' ', 3) = split_part(new_fen, ' ', 3)
      and split_part(reached.fen, ' ', 4) = split_part(new_fen, ' ', 4)
  ) then
    ending := 'repetition';
  end if;

  if ending is not null then
    perform private.finish_game(
      target_game_id,
      case
        when ending <> 'checkmate' then 'draw'
        when move_count % 2 = 0 then 'white'
        else 'black'
      end,
      ending
    );
  end if;

  return next inserted_move;
end;
$$;

-- Either player can ask to close a game whose clock has run out.
create or replace function public.claim_timeout(target_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  locked record;
  move_count integer;
begin
  select * into locked from private.lock_own_game(target_game_id, 'playing');

  select count(*)::integer into move_count
  from public.game_moves move
  where move.game_id = target_game_id;

  if move_count = 0 or private.seconds_used(target_game_id) < (locked.game)."time" then
    raise check_violation using message = 'There is still time on the clock';
  end if;

  perform private.finish_game(
    target_game_id, case when move_count % 2 = 0 then 'black' else 'white' end, 'timeout'
  );
end;
$$;

create or replace function public.resign_game(target_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  locked record;
begin
  select * into locked from private.lock_own_game(target_game_id, 'playing');
  perform private.finish_game(
    target_game_id,
    case when locked.caller_id = (locked.game).host_id then 'black' else 'white' end,
    'resignation'
  );
end;
$$;

create or replace function public.offer_draw(target_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  locked record;
begin
  select * into locked from private.lock_own_game(target_game_id, 'playing');

  if (select count(*) from public.game_moves move where move.game_id = target_game_id) < 2 then
    raise check_violation using message = 'Both players must move before a draw';
  end if;

  if (locked.game).draw_offer_by = locked.opponent_id then
    perform private.finish_game(target_game_id, 'draw', 'agreement');
  else
    update public.games
    set draw_offer_by = locked.caller_id
    where id = target_game_id;
  end if;
end;
$$;

-- Results are written only by the functions above.
revoke update on table public.games from authenticated;
drop policy if exists games_update_participant on public.games;
drop trigger if exists enforce_game_update on public.games;
drop function if exists private.enforce_game_update();

-- 3. Ratings in the directory and in the statistics --------------------------

drop function if exists public.get_user_directory();
create function public.get_user_directory()
returns table (
  id integer,
  full_name text,
  created_at timestamptz,
  avatar text,
  username text,
  bio text,
  location text,
  profile_visibility text,
  show_online_status boolean,
  show_play_history boolean,
  allow_friend_requests boolean,
  last_seen timestamptz,
  rating integer
)
language sql
stable
security definer
set search_path = ''
as $$
  with current_profile as (
    select profile.id
    from public.users profile
    where profile.auth_user_id = (select auth.uid())
  )
  select
    profile.id,
    profile.full_name,
    profile.created_at,
    profile.avatar,
    profile.username,
    profile.bio,
    profile.location,
    profile.profile_visibility,
    profile.show_online_status,
    profile.show_play_history,
    profile.allow_friend_requests,
    profile.last_seen,
    coalesce(statistic.rating, 1200)
  from public.users profile
  left join public.user_statistics statistic on statistic.user_id = profile.id
  where profile.profile_visibility = 'public'
    or profile.id = (select id from current_profile)
    or exists (
      select 1
      from public.friendships friendship
      where (
        friendship.user_id = (select id from current_profile)
        and friendship.friend_id = profile.id
      ) or (
        friendship.friend_id = (select id from current_profile)
        and friendship.user_id = profile.id
      )
    )
    or exists (
      select 1
      from public.friend_requests request
      where (
        request.sender_id = (select id from current_profile)
        and request.receiver_id = profile.id
      ) or (
        request.receiver_id = (select id from current_profile)
        and request.sender_id = profile.id
      )
    )
    or exists (
      select 1
      from public.games game
      where (
        game.host_id = (select id from current_profile)
        and game.guest_id = profile.id
      ) or (
        game.guest_id = (select id from current_profile)
        and game.host_id = profile.id
      )
    );
$$;

revoke all on function public.get_user_directory() from public, anon;
grant execute on function public.get_user_directory() to authenticated;

create or replace function public.get_my_statistics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  current_user_id integer;
  response jsonb;
begin
  if (select auth.uid()) is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  select profile.id
  into current_user_id
  from public.users profile
  where profile.auth_user_id = (select auth.uid());

  if current_user_id is null then
    raise no_data_found using message = 'Authenticated profile not found';
  end if;

  with month_buckets as (
    select generate_series(
      date_trunc('month', now()) - interval '5 months',
      date_trunc('month', now()),
      interval '1 month'
    )::date as bucket
  ),
  monthly_activity as (
    select
      to_char(month.bucket, 'YYYY-MM') as period,
      count(game.id)::integer as matches,
      count(game.id) filter (where game.winner_id = current_user_id)::integer as wins
    from month_buckets month
    left join public.games game
      on game.status = 'complete'
      and game.guest_id is not null
      and current_user_id in (game.host_id, game.guest_id)
      and game.completed_at >= month.bucket
      and game.completed_at < month.bucket + interval '1 month'
    group by month.bucket
    order by month.bucket
  ),
  day_buckets as (
    select generate_series(
      current_date - 6,
      current_date,
      interval '1 day'
    )::date as bucket
  ),
  weekly_activity as (
    select
      to_char(day.bucket, 'YYYY-MM-DD') as day,
      count(game.id)::integer as matches
    from day_buckets day
    left join public.games game
      on game.status = 'complete'
      and game.guest_id is not null
      and current_user_id in (game.host_id, game.guest_id)
      and game.completed_at >= day.bucket
      and game.completed_at < day.bucket + interval '1 day'
    group by day.bucket
    order by day.bucket
  ),
  leaderboard as (
    select
      statistic.user_id,
      rank() over (
        order by
          statistic.experience_points desc,
          statistic.wins desc,
          statistic.challenges_completed desc
      )::integer as position,
      count(*) over ()::integer as player_count
    from public.user_statistics statistic
  )
  select jsonb_build_object(
    'matchesPlayed', statistic.matches_played,
    'wins', statistic.wins,
    'losses', statistic.losses,
    'draws', statistic.draws,
    'challengesCompleted', statistic.challenges_completed,
    'currentWinStreak', statistic.current_win_streak,
    'bestWinStreak', statistic.best_win_streak,
    'averageGameDurationSeconds', case
      when statistic.matches_played = 0 then 0
      else round(statistic.total_game_duration_seconds::numeric / statistic.matches_played)::integer
    end,
    'experiencePoints', statistic.experience_points,
    'rating', statistic.rating,
    'ranking', coalesce(leaderboard.position, 1),
    'totalPlayers', coalesce(leaderboard.player_count, 1),
    'monthly', coalesce((select jsonb_agg(to_jsonb(monthly_activity)) from monthly_activity), '[]'::jsonb),
    'weekly', coalesce((select jsonb_agg(to_jsonb(weekly_activity)) from weekly_activity), '[]'::jsonb)
  )
  into response
  from public.user_statistics statistic
  left join leaderboard on leaderboard.user_id = statistic.user_id
  where statistic.user_id = current_user_id;

  return coalesce(
    response,
    jsonb_build_object(
      'matchesPlayed', 0,
      'wins', 0,
      'losses', 0,
      'draws', 0,
      'challengesCompleted', 0,
      'currentWinStreak', 0,
      'bestWinStreak', 0,
      'averageGameDurationSeconds', 0,
      'experiencePoints', 0,
      'rating', 1200,
      'ranking', 1,
      'totalPlayers', 1,
      'monthly', '[]'::jsonb,
      'weekly', '[]'::jsonb
    )
  );
end;
$$;

revoke all on function private.chess_attacked(text, integer, boolean) from public, anon, authenticated;
revoke all on function private.chess_board_after(text, boolean, text, integer, integer, integer, text) from public, anon, authenticated;
revoke all on function private.chess_square(text) from public, anon, authenticated;
revoke all on function private.chess_board(text) from public, anon, authenticated;
revoke all on function private.chess_play(text, text, text, text) from public, anon, authenticated;
revoke all on function private.chess_ending(text) from public, anon, authenticated;
revoke all on function private.finish_game(uuid, text, text) from public, anon, authenticated;
revoke all on function private.seconds_used(uuid) from public, anon, authenticated;
revoke all on function public.claim_timeout(uuid) from public, anon;
grant execute on function public.claim_timeout(uuid) to authenticated;
