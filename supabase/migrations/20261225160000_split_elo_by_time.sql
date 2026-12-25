-- One Elo rating per kind of game. Quick games last under 5 minutes, daily
-- games a day or more, standard games everything in between.

create or replace function private.game_category(game_seconds bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when game_seconds < 300 then 'quick'
    when game_seconds < 86400 then 'standard'
    else 'daily'
  end;
$$;

-- A row appears with the first game that counts for the rating.
create table if not exists public.user_ratings (
  user_id integer not null references public.users(id) on delete cascade,
  category text not null check (category in ('quick', 'standard', 'daily')),
  rating integer not null default 1200,
  wins integer not null default 0,
  losses integer not null default 0,
  draws integer not null default 0,
  primary key (user_id, category)
);

create index if not exists user_ratings_leaderboard_idx
  on public.user_ratings (category, rating desc);

-- Read through the functions below, which apply the privacy settings.
alter table public.user_ratings enable row level security;
revoke all on table public.user_ratings from anon, authenticated;

-- Moves the Elo ratings of both players (K = 32) and returns the host's change.
create or replace function private.rate_game(target_game_id uuid, final_result text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  game public.games%rowtype;
  game_category text;
  host_rating integer;
  guest_rating integer;
  host_change integer;
begin
  select candidate.* into game
  from public.games candidate
  where candidate.id = target_game_id;
  game_category := private.game_category(game."time");

  -- Always in the same order, so that two games ending together cannot block each other.
  insert into public.user_ratings (user_id, category)
  select player.id, game_category
  from unnest(array[game.host_id, game.guest_id]) as player(id)
  order by player.id
  on conflict (user_id, category) do nothing;

  perform 1
  from public.user_ratings standing
  where standing.user_id in (game.host_id, game.guest_id) and standing.category = game_category
  order by standing.user_id
  for update;

  select standing.rating into host_rating
  from public.user_ratings standing
  where standing.user_id = game.host_id and standing.category = game_category;
  select standing.rating into guest_rating
  from public.user_ratings standing
  where standing.user_id = game.guest_id and standing.category = game_category;

  host_change := round(32 * (
    case final_result when 'white' then 1.0 when 'draw' then 0.5 else 0.0 end
    - 1 / (1 + power(10::numeric, (guest_rating - host_rating) / 400.0))
  ))::integer;

  update public.user_ratings standing
  set
    rating = standing.rating + case when standing.user_id = game.host_id then host_change else -host_change end,
    draws = standing.draws + (final_result = 'draw')::integer,
    wins = standing.wins
      + (final_result = case when standing.user_id = game.host_id then 'white' else 'black' end)::integer,
    losses = standing.losses
      + (final_result = case when standing.user_id = game.host_id then 'black' else 'white' end)::integer
  where standing.user_id in (game.host_id, game.guest_id) and standing.category = game_category;

  return host_change;
end;
$$;

-- Closes a game. Games abandoned before both players have moved do not count
-- for the rating.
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
  host_change integer;
begin
  select candidate.* into game
  from public.games candidate
  where candidate.id = target_game_id
  for update;

  if (select count(*) from public.game_moves move where move.game_id = target_game_id) >= 2 then
    host_change := private.rate_game(target_game_id, final_result);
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

-- Games finished while there was a single rating are counted again, in order.
do $$
declare
  game record;
  host_change integer;
begin
  if exists (select 1 from public.user_ratings) then
    return;
  end if;

  for game in
    select finished.id, finished.result
    from public.games finished
    where finished.status = 'complete' and finished.host_rating_change is not null
    order by finished.completed_at, finished.id
  loop
    host_change := private.rate_game(game.id, game.result);
    update public.games
    set host_rating_change = host_change, guest_rating_change = -host_change
    where id = game.id;
  end loop;
end;
$$;

alter table public.user_statistics drop column if exists rating;

-- Reading ----------------------------------------------------------------------

-- The three ratings of a player, 1200 where they have not played yet.
create or replace function private.player_ratings(target_id integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_object_agg(category.name, coalesce(standing.rating, 1200))
  from unnest(array['quick', 'standard', 'daily']) as category(name)
  left join public.user_ratings standing
    on standing.user_id = target_id and standing.category = category.name;
$$;

-- One ranking per kind of game, with the public profiles only.
drop function if exists private.ranked_players();
create function private.ranked_players()
returns table (user_id integer, category text, "position" integer)
language sql
stable
security definer
set search_path = ''
as $$
  select
    standing.user_id,
    standing.category,
    rank() over (partition by standing.category order by standing.rating desc)::integer
  from public.user_ratings standing
  join public.users profile on profile.id = standing.user_id
  where coalesce(profile.profile_visibility, 'public') = 'public';
$$;

-- Ratings of a player with their place in each leaderboard, null if they are not in it.
create or replace function private.player_standings(target_id integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with ranked as (
    select * from private.ranked_players()
  )
  select jsonb_agg(jsonb_build_object(
    'category', category.name,
    'rating', coalesce(standing.rating, 1200),
    'games', coalesce(standing.wins + standing.losses + standing.draws, 0),
    'position', (
      select ranked.position from ranked
      where ranked.user_id = target_id and ranked.category = category.name
    ),
    'total', (select count(*) from ranked where ranked.category = category.name)
  ) order by category.place)
  from unnest(array['quick', 'standard', 'daily']) with ordinality as category(name, place)
  left join public.user_ratings standing
    on standing.user_id = target_id and standing.category = category.name;
$$;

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
  ratings jsonb,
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
    private.player_ratings(profile.id),
    access.presence and coalesce(profile.last_seen > now() - interval '2 minutes', false)
  from viewer
  cross join public.users profile
  cross join lateral (
    select
      private.can_see_profile(viewer.id, profile.id) as full_profile,
      profile.id = viewer.id
        or (coalesce(profile.show_online_status, true) and private.can_see_profile(viewer.id, profile.id)) as presence
  ) access
  where viewer.id is not null
    and (access.full_profile or profile.id in (select contacts.id from contacts));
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
      'ratings', private.player_standings(profile.id),
      'wins', coalesce(statistic.wins, 0),
      'losses', coalesce(statistic.losses, 0),
      'draws', coalesce(statistic.draws, 0),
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

-- The first 100 players of one kind of game and the caller's own row. With
-- only_friends the positions are counted among the caller and the friends
-- whose profile is open.
drop function if exists public.get_leaderboard(boolean);
create or replace function public.get_leaderboard(
  game_category text default 'standard',
  only_friends boolean default false
)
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
        standing.rating,
        standing.wins,
        standing.losses,
        standing.draws,
        rank() over (order by standing.rating desc)::integer as "position"
      from public.user_ratings standing
      join public.users profile on profile.id = standing.user_id
      where standing.category = game_category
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
        select 1 from public.user_ratings standing
        where standing.user_id = caller_id and standing.category = game_category
      )
    )
  );
end;
$$;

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
    'ratings', private.player_standings(statistic.user_id),
    'monthly', coalesce((select jsonb_agg(to_jsonb(monthly_activity)) from monthly_activity), '[]'::jsonb),
    'weekly', coalesce((select jsonb_agg(to_jsonb(weekly_activity)) from weekly_activity), '[]'::jsonb)
  )
  into response
  from public.user_statistics statistic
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
      'ratings', private.player_standings(current_user_id),
      'monthly', '[]'::jsonb,
      'weekly', '[]'::jsonb
    )
  );
end;
$$;

revoke all on function private.game_category(bigint) from public, anon, authenticated;
revoke all on function private.rate_game(uuid, text) from public, anon, authenticated;
revoke all on function private.player_ratings(integer) from public, anon, authenticated;
revoke all on function private.ranked_players() from public, anon, authenticated;
revoke all on function private.player_standings(integer) from public, anon, authenticated;
revoke all on function public.get_user_directory() from public, anon;
revoke all on function public.get_leaderboard(text, boolean) from public, anon;
grant execute on function public.get_user_directory() to authenticated;
grant execute on function public.get_leaderboard(text, boolean) to authenticated;
