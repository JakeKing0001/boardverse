-- Friend requests that work, game invites, player profiles, presence and the
-- Elo leaderboard. The privacy settings are now applied here, by the database.

create or replace function private.current_profile_id()
returns integer
language sql
stable
security definer
set search_path = ''
as $$
  select profile.id
  from public.users profile
  where profile.auth_user_id = (select auth.uid());
$$;

create or replace function private.are_friends(first_id integer, second_id integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.friendships friendship
    where (friendship.user_id = first_id and friendship.friend_id = second_id)
      or (friendship.user_id = second_id and friendship.friend_id = first_id)
  );
$$;

-- Who can open a profile: everyone, friends only, or nobody but its owner.
create or replace function private.can_see_profile(viewer_id integer, target_id integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.users profile
    where profile.id = target_id
      and (
        profile.id = viewer_id
        or coalesce(profile.profile_visibility, 'public') = 'public'
        or (profile.profile_visibility = 'friends' and private.are_friends(viewer_id, target_id))
      )
  );
$$;

-- 1. Friend requests ---------------------------------------------------------
-- The insert policy looked for the receiver in public.users, where row level
-- security only shows your own row: since 20260721001010 every request was
-- refused. Requests now go through functions that can check the receiver.

drop policy if exists friend_requests_insert_sender on public.friend_requests;
drop policy if exists friendships_insert_recipient on public.friendships;
revoke insert on table public.friend_requests, public.friendships from authenticated;

create or replace function public.send_friend_request(target_user_id integer)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.current_profile_id();
  accepts_requests boolean;
begin
  if caller_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;
  if target_user_id = caller_id then
    raise check_violation using message = 'You cannot add yourself';
  end if;

  select coalesce(profile.allow_friend_requests, true)
  into accepts_requests
  from public.users profile
  where profile.id = target_user_id;

  if accepts_requests is null then
    raise no_data_found using message = 'Player not found';
  end if;
  if private.are_friends(caller_id, target_user_id) then
    return 'friends';
  end if;

  -- The other player had already asked: both want it.
  delete from public.friend_requests request
  where request.sender_id = target_user_id and request.receiver_id = caller_id;
  if found then
    delete from public.friend_requests request
    where request.sender_id = caller_id and request.receiver_id = target_user_id;
    insert into public.friendships (user_id, friend_id) values (caller_id, target_user_id);
    return 'friends';
  end if;

  if not accepts_requests then
    raise check_violation using message = 'This player does not accept friend requests';
  end if;

  if not exists (
    select 1
    from public.friend_requests request
    where request.sender_id = caller_id and request.receiver_id = target_user_id
  ) then
    insert into public.friend_requests (sender_id, receiver_id) values (caller_id, target_user_id);
  end if;
  return 'sent';
end;
$$;

create or replace function public.answer_friend_request(request_id integer, accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.current_profile_id();
  requester_id integer;
begin
  delete from public.friend_requests request
  where request.id = request_id and request.receiver_id = caller_id
  returning request.sender_id into requester_id;

  if requester_id is null then
    raise no_data_found using message = 'Friend request not found';
  end if;

  if accept and not private.are_friends(caller_id, requester_id) then
    insert into public.friendships (user_id, friend_id) values (caller_id, requester_id);
  end if;
end;
$$;

-- 2. Game invites ------------------------------------------------------------
-- An invite is a private waiting game reserved for one friend.

alter table public.games
  add column if not exists invited_id integer references public.users(id),
  add column if not exists invite_declined boolean not null default false;

create index if not exists games_pending_invites_idx
  on public.games (invited_id)
  where status = 'waiting' and invited_id is not null;

drop policy if exists games_select_visible on public.games;
create policy games_select_visible on public.games
for select to authenticated
using (
  (status = 'waiting' and is_private = false)
  or (select profile.id from public.users profile where profile.auth_user_id = (select auth.uid()))
    in (host_id, guest_id, invited_id)
);

drop policy if exists games_insert_host on public.games;
create policy games_insert_host on public.games
for insert to authenticated
with check (
  host_id = (
    select profile.id from public.users profile where profile.auth_user_id = (select auth.uid())
  )
  and guest_id is null
  and invited_id is null
  and status = 'waiting'
);

create or replace function public.join_game(
  target_game_id uuid default null,
  target_join_code uuid default null
)
returns table (
  id uuid,
  name text,
  host_id integer,
  guest_id integer,
  status text,
  is_private boolean,
  join_code uuid,
  "time" bigint,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_profile_id integer;
  target_game public.games%rowtype;
begin
  if (select auth.uid()) is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  select profile.id
  into current_profile_id
  from public.users profile
  where profile.auth_user_id = (select auth.uid());

  if current_profile_id is null then
    raise insufficient_privilege using message = 'Authenticated profile not found';
  end if;

  select game.*
  into target_game
  from public.games game
  where (
    target_join_code is not null
    and game.join_code = target_join_code
  ) or (
    target_join_code is null
    and target_game_id is not null
    and game.id = target_game_id
    and game.is_private = false
  )
  for update;

  if not found then
    raise no_data_found using message = 'Game not found';
  end if;

  if target_game.host_id = current_profile_id then
    raise check_violation using message = 'The host cannot join as guest';
  end if;

  if target_game.status <> 'waiting'
    or target_game.guest_id is not null
    or target_game.invited_id <> current_profile_id
  then
    raise check_violation using message = 'Game is no longer available';
  end if;

  return query
  update public.games game
  set
    guest_id = current_profile_id,
    status = 'playing'
  where game.id = target_game.id
  returning
    game.id,
    game.name,
    game.host_id,
    game.guest_id,
    game.status,
    game.is_private,
    game.join_code,
    game."time",
    game.created_at;
end;
$$;

create or replace function public.invite_friend(friend_user_id integer, game_seconds integer)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.current_profile_id();
  new_game_id uuid;
begin
  if caller_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;
  if not private.are_friends(caller_id, friend_user_id) then
    raise insufficient_privilege using message = 'You can only invite friends';
  end if;
  if game_seconds is null or game_seconds not between 30 and 31536000 then
    raise check_violation using message = 'Invalid game duration';
  end if;

  -- A new invite replaces the one still waiting for an answer.
  delete from public.games game
  where game.host_id = caller_id
    and game.invited_id = friend_user_id
    and game.status = 'waiting';

  insert into public.games (name, host_id, invited_id, status, is_private, "time")
  select
    left(concat_ws(' - ', host.username, friend.username), 80),
    host.id, friend.id, 'waiting', true, game_seconds
  from public.users host
  join public.users friend on friend.id = friend_user_id
  where host.id = caller_id
  returning id into new_game_id;

  return new_game_id;
end;
$$;

create or replace function public.answer_game_invite(target_game_id uuid, accept boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.current_profile_id();
begin
  update public.games game
  set
    guest_id = case when accept then caller_id end,
    status = case when accept then 'playing' else 'waiting' end,
    invite_declined = not accept
  where game.id = target_game_id
    and game.invited_id = caller_id
    and game.status = 'waiting'
    and not game.invite_declined;

  if not found then
    raise no_data_found using message = 'Invite not found';
  end if;
end;
$$;

-- The host can withdraw a game that nobody has joined yet.
create or replace function public.cancel_waiting_game(target_game_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.games game
  where game.id = target_game_id
    and game.host_id = private.current_profile_id()
    and game.guest_id is null
    and game.status = 'waiting';

  if not found then
    raise no_data_found using message = 'Waiting game not found';
  end if;
end;
$$;

-- 3. Directory and presence --------------------------------------------------
-- Friends, opponents and people who sent a request always need a name and an
-- avatar. Everything else follows the privacy settings of the profile.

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
  rating integer,
  online boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with viewer as (
    select private.current_profile_id() as id
  ),
  contacts as (
    select case when friendship.user_id = viewer.id then friendship.friend_id else friendship.user_id end as id
    from public.friendships friendship, viewer
    where viewer.id in (friendship.user_id, friendship.friend_id)
    union
    select case when request.sender_id = viewer.id then request.receiver_id else request.sender_id end
    from public.friend_requests request, viewer
    where viewer.id in (request.sender_id, request.receiver_id)
    union
    select case
      when game.host_id = viewer.id then coalesce(game.guest_id, game.invited_id)
      else game.host_id
    end
    from public.games game, viewer
    where viewer.id in (game.host_id, game.guest_id, game.invited_id)
  )
  select
    profile.id,
    case when access.full_profile then profile.full_name end,
    case when access.full_profile then profile.created_at end,
    profile.avatar,
    profile.username,
    case when access.full_profile then profile.bio end,
    case when access.full_profile then profile.location end,
    coalesce(profile.profile_visibility, 'public'),
    coalesce(profile.show_online_status, true),
    coalesce(profile.show_play_history, true),
    coalesce(profile.allow_friend_requests, true),
    case when access.presence then profile.last_seen end,
    coalesce(statistic.rating, 1200),
    access.presence and coalesce(profile.last_seen > now() - interval '2 minutes', false)
  from viewer
  cross join public.users profile
  left join public.user_statistics statistic on statistic.user_id = profile.id
  cross join lateral (
    select
      private.can_see_profile(viewer.id, profile.id) as full_profile,
      profile.id = viewer.id
        or (coalesce(profile.show_online_status, true) and private.can_see_profile(viewer.id, profile.id)) as presence
  ) access
  where viewer.id is not null
    and (access.full_profile or profile.id in (select contacts.id from contacts));
$$;

-- Called once a minute by every open page: records the visit and returns what
-- is waiting for the player.
create or replace function public.check_in()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id integer;
begin
  update public.users profile
  set last_seen = now()
  where profile.auth_user_id = (select auth.uid())
  returning profile.id into caller_id;

  if caller_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  return jsonb_build_object(
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', friend.id,
        'name', friend.username,
        'online', presence.visible and coalesce(friend.last_seen > now() - interval '2 minutes', false),
        'lastSeen', case when presence.visible then friend.last_seen end
      ) order by friend.id)
      from public.friendships friendship
      join public.users friend
        on friend.id = case
          when friendship.user_id = caller_id then friendship.friend_id
          else friendship.user_id
        end
      cross join lateral (
        select coalesce(friend.show_online_status, true)
          and private.can_see_profile(caller_id, friend.id) as visible
      ) presence
      where caller_id in (friendship.user_id, friendship.friend_id)
    ), '[]'::jsonb),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', request.id,
        'senderId', sender.id,
        'name', sender.username
      ) order by request.id)
      from public.friend_requests request
      join public.users sender on sender.id = request.sender_id
      where request.receiver_id = caller_id
    ), '[]'::jsonb),
    'invites', coalesce((
      select jsonb_agg(jsonb_build_object(
        'gameId', game.id,
        'name', host.username,
        'time', game."time"
      ) order by game.created_at desc)
      from public.games game
      join public.users host on host.id = game.host_id
      where game.invited_id = caller_id
        and game.status = 'waiting'
        and not game.invite_declined
        and game.created_at > now() - interval '1 day'
    ), '[]'::jsonb),
    -- Games of the caller that nobody has joined yet, invites included.
    'waiting', coalesce((
      select jsonb_agg(to_jsonb(waiting) - 'created_at' order by waiting.created_at desc)
      from (
        select
          game.id as "gameId",
          game.name,
          invited.username as "invitedName",
          game.invite_declined as declined,
          game."time",
          game.created_at
        from public.games game
        left join public.users invited on invited.id = game.invited_id
        where game.host_id = caller_id and game.status = 'waiting'
        order by game.created_at desc
        limit 20
      ) waiting
    ), '[]'::jsonb),
    'games', coalesce((
      select jsonb_agg(to_jsonb(running) - 'last_at' order by running.last_at desc)
      from (
        select
          game.id as "gameId",
          opponent.username as name,
          game."time",
          (coalesce(progress.ply, 0) % 2 = 0) = (game.host_id = caller_id) as "myTurn",
          coalesce(progress.last_at, game.created_at) as last_at
        from public.games game
        join public.users opponent
          on opponent.id = case when game.host_id = caller_id then game.guest_id else game.host_id end
        cross join lateral (
          select max(move.ply) as ply, max(move.created_at) as last_at
          from public.game_moves move
          where move.game_id = game.id
        ) progress
        where game.status = 'playing'
          and caller_id in (game.host_id, game.guest_id)
          -- Games nobody has started are dropped after a week.
          and (progress.ply is not null or game.created_at > now() - interval '7 days')
        order by last_at desc
        limit 20
      ) running
    ), '[]'::jsonb),
    'unread', coalesce((
      select jsonb_agg(jsonb_build_object('friendId', inbox.sender_id, 'name', sender.username, 'count', inbox.total))
      from (
        select message.sender_id, count(*) as total
        from public.messages message
        where message.receiver_id = caller_id and message.unread > 0
        group by message.sender_id
      ) inbox
      join public.users sender on sender.id = inbox.sender_id
      where private.are_friends(caller_id, inbox.sender_id)
    ), '[]'::jsonb)
  );
end;
$$;

-- 4. Player profile and leaderboard ------------------------------------------

-- One ranking for the whole site: public profiles with at least one finished
-- online game, by Elo rating.
create or replace function private.ranked_players()
returns table (user_id integer, "position" integer)
language sql
stable
security definer
set search_path = ''
as $$
  select statistic.user_id, rank() over (order by statistic.rating desc)::integer
  from public.user_statistics statistic
  join public.users profile on profile.id = statistic.user_id
  where statistic.matches_played > 0
    and coalesce(profile.profile_visibility, 'public') = 'public';
$$;

-- Null when the profile does not exist or the caller cannot see it.
create or replace function public.get_player_profile(target_user_id integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.current_profile_id();
begin
  if caller_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;
  if not private.can_see_profile(caller_id, target_user_id) then
    return null;
  end if;

  return (
    select jsonb_build_object(
      'id', profile.id,
      'username', profile.username,
      'fullName', profile.full_name,
      'avatar', profile.avatar,
      'bio', profile.bio,
      'location', profile.location,
      'createdAt', profile.created_at,
      'online', coalesce(profile.show_online_status, true)
        and coalesce(profile.last_seen > now() - interval '2 minutes', false),
      'lastSeen', case when coalesce(profile.show_online_status, true) then profile.last_seen end,
      'rating', coalesce(statistic.rating, 1200),
      'wins', coalesce(statistic.wins, 0),
      'losses', coalesce(statistic.losses, 0),
      'draws', coalesce(statistic.draws, 0),
      'position', (select ranked.position from private.ranked_players() ranked where ranked.user_id = profile.id),
      'relation', case
        when profile.id = caller_id then 'self'
        when private.are_friends(caller_id, profile.id) then 'friend'
        when exists (
          select 1 from public.friend_requests request
          where request.sender_id = caller_id and request.receiver_id = profile.id
        ) then 'sent'
        when exists (
          select 1 from public.friend_requests request
          where request.sender_id = profile.id and request.receiver_id = caller_id
        ) then 'received'
        when coalesce(profile.allow_friend_requests, true) then 'none'
        else 'closed'
      end,
      -- Null: the player keeps the history private.
      'games', case when profile.id = caller_id or coalesce(profile.show_play_history, true) then coalesce((
        select jsonb_agg(to_jsonb(finished) order by finished."playedAt" desc)
        from (
          select
            game.id,
            case when private.can_see_profile(caller_id, opponent.id) then opponent.id end as "opponentId",
            case when private.can_see_profile(caller_id, opponent.id) then opponent.username end as "opponentName",
            game.host_id = profile.id as "playedWhite",
            case
              when game.winner_id is null then 'draw'
              when game.winner_id = profile.id then 'win'
              else 'loss'
            end as result,
            case when game.host_id = profile.id then game.host_rating_change else game.guest_rating_change end as "ratingChange",
            game."time",
            coalesce(game.completed_at, game.created_at) as "playedAt"
          from public.games game
          join public.users opponent
            on opponent.id = case when game.host_id = profile.id then game.guest_id else game.host_id end
          where game.status = 'complete'
            and profile.id in (game.host_id, game.guest_id)
          order by "playedAt" desc
          limit 20
        ) finished
      ), '[]'::jsonb) end
    )
    from public.users profile
    left join public.user_statistics statistic on statistic.user_id = profile.id
    where profile.id = target_user_id
  );
end;
$$;

-- The first 100 players and the caller's own row. With only_friends the
-- positions are counted among the caller and the friends whose profile is open.
create or replace function public.get_leaderboard(only_friends boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.current_profile_id();
begin
  if caller_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  return (
    with ranked as (
      select
        profile.id,
        profile.username,
        statistic.rating,
        statistic.wins,
        statistic.losses,
        statistic.draws,
        rank() over (order by statistic.rating desc)::integer as "position"
      from public.user_statistics statistic
      join public.users profile on profile.id = statistic.user_id
      where statistic.matches_played > 0
        and case
          when only_friends then profile.id = caller_id
            or (private.are_friends(caller_id, profile.id) and private.can_see_profile(caller_id, profile.id))
          else coalesce(profile.profile_visibility, 'public') = 'public'
        end
    )
    select jsonb_build_object(
      'total', (select count(*) from ranked),
      'players', coalesce((
        select jsonb_agg(to_jsonb(top) order by top.position, top.wins desc, top.username)
        from (
          select * from ranked order by ranked.position, ranked.wins desc, ranked.username limit 100
        ) top
      ), '[]'::jsonb),
      'me', (select to_jsonb(ranked) from ranked where ranked.id = caller_id),
      'hasPlayed', exists (
        select 1 from public.user_statistics statistic
        where statistic.user_id = caller_id and statistic.matches_played > 0
      )
    )
  );
end;
$$;

-- The position in the statistics page is now the one of the leaderboard.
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
    'ranking', ranked.position,
    'totalPlayers', (select count(*) from private.ranked_players()),
    'monthly', coalesce((select jsonb_agg(to_jsonb(monthly_activity)) from monthly_activity), '[]'::jsonb),
    'weekly', coalesce((select jsonb_agg(to_jsonb(weekly_activity)) from weekly_activity), '[]'::jsonb)
  )
  into response
  from public.user_statistics statistic
  left join private.ranked_players() ranked on ranked.user_id = statistic.user_id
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
      'ranking', null,
      'totalPlayers', (select count(*) from private.ranked_players()),
      'monthly', '[]'::jsonb,
      'weekly', '[]'::jsonb
    )
  );
end;
$$;

-- 5. Grants and realtime -----------------------------------------------------

revoke all on function private.current_profile_id() from public, anon, authenticated;
revoke all on function private.are_friends(integer, integer) from public, anon, authenticated;
revoke all on function private.can_see_profile(integer, integer) from public, anon, authenticated;
revoke all on function private.ranked_players() from public, anon, authenticated;

revoke all on function public.send_friend_request(integer) from public, anon;
revoke all on function public.answer_friend_request(integer, boolean) from public, anon;
revoke all on function public.invite_friend(integer, integer) from public, anon;
revoke all on function public.answer_game_invite(uuid, boolean) from public, anon;
revoke all on function public.cancel_waiting_game(uuid) from public, anon;
revoke all on function public.get_user_directory() from public, anon;
revoke all on function public.check_in() from public, anon;
revoke all on function public.get_player_profile(integer) from public, anon;
revoke all on function public.get_leaderboard(boolean) from public, anon;

grant execute on function public.send_friend_request(integer) to authenticated;
grant execute on function public.answer_friend_request(integer, boolean) to authenticated;
grant execute on function public.invite_friend(integer, integer) to authenticated;
grant execute on function public.answer_game_invite(uuid, boolean) to authenticated;
grant execute on function public.cancel_waiting_game(uuid) to authenticated;
grant execute on function public.get_user_directory() to authenticated;
grant execute on function public.check_in() to authenticated;
grant execute on function public.get_player_profile(integer) to authenticated;
grant execute on function public.get_leaderboard(boolean) to authenticated;

do $$
declare
  table_name text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    return;
  end if;

  foreach table_name in array array['friend_requests', 'friendships'] loop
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
