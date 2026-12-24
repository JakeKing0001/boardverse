-- Resignation, draw by agreement and rematch for online games.
-- The new columns are written only by the functions below: authenticated users
-- have no update grant on them, and the update trigger rejects direct changes.

alter table public.games
  add column if not exists end_reason text,
  add column if not exists draw_offer_by integer,
  add column if not exists rematch_offer_by integer,
  add column if not exists rematch_game_id uuid references public.games(id) on delete set null;

alter table public.games drop constraint if exists games_end_reason_check;
alter table public.games
  add constraint games_end_reason_check
  check (end_reason is null or end_reason in ('resignation', 'agreement'));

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
  -- join_game, resign_game and the other game functions run as their owner and
  -- check the player themselves. Only direct client updates are checked here.
  if current_user not in ('anon', 'authenticated') then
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
    or new.guest_id is distinct from old.guest_id
    or new.created_at is distinct from old.created_at
    or new.is_private is distinct from old.is_private
    or new.join_code is distinct from old.join_code
    or new."time" is distinct from old."time"
    or new.end_reason is distinct from old.end_reason
    or new.draw_offer_by is distinct from old.draw_offer_by
    or new.rematch_offer_by is distinct from old.rematch_offer_by
    or new.rematch_game_id is distinct from old.rematch_game_id
  then
    raise insufficient_privilege using message = 'Game settings cannot be changed';
  end if;

  if current_profile_id is distinct from old.host_id
    and current_profile_id is distinct from old.guest_id
  then
    raise insufficient_privilege using message = 'Only players can update a game';
  end if;

  if old.status = 'waiting' then
    raise insufficient_privilege using message = 'The game has not started';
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

-- Locks the game and checks that the caller plays in it.
create or replace function private.lock_own_game(
  target_game_id uuid,
  required_status text,
  out caller_id integer,
  out opponent_id integer,
  out game public.games
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  select profile.id
  into caller_id
  from public.users profile
  where profile.auth_user_id = (select auth.uid());

  if caller_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  select candidate.*
  into game
  from public.games candidate
  where candidate.id = target_game_id
    and caller_id in (candidate.host_id, candidate.guest_id)
  for update;

  if game.id is null then
    raise no_data_found using message = 'Game not found';
  end if;

  if game.status is distinct from required_status then
    raise check_violation using message = 'The game is not in the expected state';
  end if;

  opponent_id := case when caller_id = game.host_id then game.guest_id else game.host_id end;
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

  update public.games
  set
    status = 'complete',
    result = case when locked.caller_id = (locked.game).host_id then 'black' else 'white' end,
    winner_id = locked.opponent_id,
    end_reason = 'resignation',
    draw_offer_by = null
  where id = target_game_id;
end;
$$;

-- Offers a draw, or accepts it when the opponent has already offered one.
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
    update public.games
    set
      status = 'complete',
      result = 'draw',
      winner_id = null,
      end_reason = 'agreement',
      draw_offer_by = null
    where id = target_game_id;
  else
    update public.games
    set draw_offer_by = locked.caller_id
    where id = target_game_id;
  end if;
end;
$$;

create or replace function public.decline_draw(target_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  locked record;
begin
  select * into locked from private.lock_own_game(target_game_id, 'playing');

  update public.games
  set draw_offer_by = null
  where id = target_game_id
    and draw_offer_by = locked.opponent_id;
end;
$$;

-- Asks for a rematch. When both players have asked, creates it with the colours
-- swapped and returns its id.
create or replace function public.request_rematch(target_game_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  locked record;
  new_game_id uuid;
begin
  select * into locked from private.lock_own_game(target_game_id, 'complete');

  if (locked.game).rematch_game_id is not null then
    return (locked.game).rematch_game_id;
  end if;

  if (locked.game).rematch_offer_by is distinct from locked.opponent_id then
    update public.games
    set rematch_offer_by = locked.caller_id
    where id = target_game_id;
    return null;
  end if;

  insert into public.games (name, host_id, guest_id, status, is_private, "time")
  values (
    (locked.game).name,
    (locked.game).guest_id,
    (locked.game).host_id,
    'playing',
    (locked.game).is_private,
    (locked.game)."time"
  )
  returning id into new_game_id;

  update public.games
  set rematch_game_id = new_game_id
  where id = target_game_id;

  return new_game_id;
end;
$$;

-- Playing on declines the opponent's draw offer.
create or replace function private.clear_draw_offer()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.games
  set draw_offer_by = null
  where id = new.game_id
    and draw_offer_by <> new.moved_by;
  return null;
end;
$$;

drop trigger if exists clear_draw_offer on public.game_moves;
create trigger clear_draw_offer
after insert on public.game_moves
for each row execute function private.clear_draw_offer();

revoke all on function private.lock_own_game(uuid, text) from public, anon, authenticated;
revoke all on function private.clear_draw_offer() from public, anon, authenticated;
revoke all on function public.resign_game(uuid) from public, anon;
revoke all on function public.offer_draw(uuid) from public, anon;
revoke all on function public.decline_draw(uuid) from public, anon;
revoke all on function public.request_rematch(uuid) from public, anon;
grant execute on function public.resign_game(uuid) to authenticated;
grant execute on function public.offer_draw(uuid) to authenticated;
grant execute on function public.decline_draw(uuid) to authenticated;
grant execute on function public.request_rematch(uuid) to authenticated;
