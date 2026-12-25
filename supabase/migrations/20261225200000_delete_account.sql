-- Players can delete their own account. Personal data, friends and messages go
-- away with it; finished games stay in the history of the opponent, where the
-- deleted player is replaced by one nameless profile shared by everybody.

-- Its email is not an address, so nobody can sign up with it and claim it. The
-- empty username tells the site to show "deleted player".
insert into public.users (
  full_name, email, username, profile_visibility, show_online_status, show_play_history,
  allow_friend_requests, friend_requests, game_invites, notifications_email, notifications_app
)
values ('', 'deleted-player', '', 'private', false, false, false, false, false, false, false)
on conflict (email) do nothing;

create or replace function private.deleted_player_id()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select profile.id from public.users profile where profile.email = 'deleted-player';
$$;

-- The caller must have typed the password in the last five minutes: a session
-- left open is not enough.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.current_profile_id();
  caller_account constant uuid := (select auth.uid());
  nobody constant integer := private.deleted_player_id();
  sign_ins constant jsonb := auth.jwt() -> 'amr';
  signed_in_at double precision;
  running record;
begin
  if caller_id is null or caller_id = nobody then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  if jsonb_typeof(sign_ins) = 'array' then
    select max((sign_in ->> 'timestamp')::double precision)
    into signed_in_at
    from jsonb_array_elements(sign_ins) sign_in;
  end if;
  if signed_in_at is null or to_timestamp(signed_in_at) < now() - interval '5 minutes' then
    raise insufficient_privilege using message = 'Recent sign-in required';
  end if;

  -- Whoever leaves resigns the games still being played.
  for running in
    select game.id, game.host_id
    from public.games game
    where game.status = 'playing' and caller_id in (game.host_id, game.guest_id)
    order by game.id
  loop
    perform private.finish_game(
      running.id,
      case when running.host_id = caller_id then 'black' else 'white' end,
      'resignation'
    );
  end loop;

  -- Nobody is left to look at a game between two deleted players.
  delete from public.game_moves move
  using public.games game
  where move.game_id = game.id
    and game.host_id in (caller_id, nobody)
    and game.guest_id in (caller_id, nobody);

  delete from public.games game
  where (game.status = 'waiting' and game.host_id = caller_id)
    or (game.host_id in (caller_id, nobody) and game.guest_id in (caller_id, nobody));

  update public.games game
  set invite_declined = true
  where game.status = 'waiting' and game.invited_id = caller_id;

  update public.game_moves move
  set moved_by = nobody
  where move.moved_by = caller_id;

  -- The name of a game often holds the names of the players.
  update public.games game
  set
    name = 'BoardVerse',
    host_id = case when game.host_id = caller_id then nobody else game.host_id end,
    guest_id = case when game.guest_id = caller_id then nobody else game.guest_id end,
    winner_id = case when game.winner_id = caller_id then nobody else game.winner_id end,
    invited_id = case when game.invited_id = caller_id then nobody else game.invited_id end,
    draw_offer_by = nullif(game.draw_offer_by, caller_id),
    rematch_offer_by = nullif(game.rematch_offer_by, caller_id)
  where caller_id in (game.host_id, game.guest_id, game.invited_id);

  delete from public.messages message where caller_id in (message.sender_id, message.receiver_id);
  delete from public.friend_requests request where caller_id in (request.sender_id, request.receiver_id);
  delete from public.friendships friendship where caller_id in (friendship.user_id, friendship.friend_id);
  delete from public.challenge_completed completed where completed.user_id = caller_id;

  -- The sign-in log keeps the email address.
  delete from auth.audit_log_entries entry where entry.payload ->> 'actor_id' = caller_account::text;
  -- The profile, its ratings, statistics and sessions go with the account.
  delete from auth.users account where account.id = caller_account;
end;
$$;

revoke all on function private.deleted_player_id() from public, anon, authenticated;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
