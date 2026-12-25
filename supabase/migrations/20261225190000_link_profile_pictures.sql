-- Profile pictures are stored as data URLs of up to 2.5 MB and every signed-in
-- page downloaded all of them with the player directory. The site now receives
-- a short address for each picture and loads only those it shows.

-- The version changes with the picture, so browsers can keep it forever.
alter table public.users add column if not exists avatar_link text generated always as (
  -- Null for everything else: the site shows its default picture.
  case
    when avatar like 'data:image/%' then '/api/avatar/' || id::text || '/' || left(md5(avatar), 16)
  end
) stored;

grant select (avatar_link) on public.users to authenticated;

-- Pictures are requested without a session: the version, known only to who can
-- see the profile, works as the key.
create or replace function public.get_avatar(target_user_id integer, picture_version text)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select profile.avatar
  from public.users profile
  where profile.id = target_user_id
    and profile.avatar_link = '/api/avatar/' || target_user_id::text || '/' || picture_version;
$$;

revoke all on function public.get_avatar(integer, text) from public;
grant execute on function public.get_avatar(integer, text) to anon, authenticated;

create or replace function public.get_user_directory()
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
    profile.avatar_link,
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
      'avatar', profile.avatar_link,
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

-- "Luca" and "luca" are the same player for whoever searches for them.
create unique index if not exists users_username_lower_key on public.users (lower(username));
