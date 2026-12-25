-- Moderation: players can report and block each other; the administrator reads
-- the reports, suspends accounts and removes offensive profile details.
--
-- The role belongs to a profile, not to an email address. Give it by hand:
--   update public.users set is_admin = true where username = '...';

-- 1. Tables ------------------------------------------------------------------

alter table public.users
  add column if not exists is_admin boolean not null default false,
  add column if not exists suspended_at timestamptz,
  add column if not exists suspension_reason text,
  -- What an administrator took away: the player is told at the next visit.
  add column if not exists removed_by_admin text[] not null default '{}';

-- Players read only their own row and cannot write these columns.
grant select (is_admin, suspended_at, suspension_reason, removed_by_admin)
  on public.users to authenticated;

create table if not exists private.blocks (
  blocker_id integer not null references public.users(id) on delete cascade,
  blocked_id integer not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);
create index if not exists blocks_blocked_idx on private.blocks (blocked_id);

create table if not exists private.reports (
  id bigint generated always as identity primary key,
  -- Null once the reporter has deleted the account.
  reporter_id integer references public.users(id) on delete set null,
  reported_id integer not null references public.users(id) on delete cascade,
  reason text not null check (reason in ('message', 'profile', 'cheating', 'other')),
  details text check (char_length(details) <= 500),
  -- Copy of the reported message, the only one an administrator can read.
  message_id bigint references public.messages(id) on delete set null,
  message_text text,
  message_sent_at timestamptz,
  created_at timestamptz not null default now(),
  closed_at timestamptz
);
create index if not exists reports_reported_idx on private.reports (reported_id);
create index if not exists reports_reporter_idx on private.reports (reporter_id);
create index if not exists reports_message_idx on private.reports (message_id);

create table if not exists private.admin_log (
  id bigint generated always as identity primary key,
  admin_id integer references public.users(id) on delete set null,
  action text not null,
  target_id integer references public.users(id) on delete set null,
  details text,
  created_at timestamptz not null default now()
);
create index if not exists admin_log_target_idx on private.admin_log (target_id);

alter table private.blocks enable row level security;
alter table private.reports enable row level security;
alter table private.admin_log enable row level security;
revoke all on table private.blocks, private.reports, private.admin_log from public, anon, authenticated;

-- 2. Blocks ------------------------------------------------------------------

create or replace function private.are_blocked(first_id integer, second_id integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from private.blocks block
    where (block.blocker_id = first_id and block.blocked_id = second_id)
      or (block.blocker_id = second_id and block.blocked_id = first_id)
  );
$$;

-- Two players do not see each other after a block, and nobody sees a suspended one.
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
        or (
          profile.suspended_at is null
          and not private.are_blocked(viewer_id, target_id)
          and (
            coalesce(profile.profile_visibility, 'public') = 'public'
            or (profile.profile_visibility = 'friends' and private.are_friends(viewer_id, target_id))
          )
        )
      )
  );
$$;

create or replace function private.ranked_players()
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
  where coalesce(profile.profile_visibility, 'public') = 'public'
    and profile.suspended_at is null;
$$;

-- Arguments: the column of the first player, then those of the players they meet.
create or replace function private.refuse_blocked_players()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  written constant jsonb := to_jsonb(new);
begin
  for i in 1..tg_nargs - 1 loop
    if private.are_blocked((written ->> tg_argv[0])::integer, (written ->> tg_argv[i])::integer) then
      raise check_violation using message = 'This player is not available';
    end if;
  end loop;
  return new;
end;
$$;

drop trigger if exists refuse_blocked_players on public.friend_requests;
create trigger refuse_blocked_players before insert on public.friend_requests
for each row execute function private.refuse_blocked_players('sender_id', 'receiver_id');

drop trigger if exists refuse_blocked_players on public.friendships;
create trigger refuse_blocked_players before insert on public.friendships
for each row execute function private.refuse_blocked_players('user_id', 'friend_id');

drop trigger if exists refuse_blocked_players on public.messages;
create trigger refuse_blocked_players before insert on public.messages
for each row execute function private.refuse_blocked_players('sender_id', 'receiver_id');

-- A game already being played goes on; a new one or a rematch does not start.
drop trigger if exists refuse_blocked_players on public.games;
create trigger refuse_blocked_players
before insert or update of guest_id, invited_id, rematch_offer_by on public.games
for each row execute function private.refuse_blocked_players('host_id', 'guest_id', 'invited_id');

create or replace function public.can_play_with(player_id integer)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select not private.are_blocked(private.current_profile_id(), player_id);
$$;

drop policy if exists games_select_visible on public.games;
create policy games_select_visible on public.games
for select to authenticated
using (
  (status = 'waiting' and is_private = false and public.can_play_with(host_id))
  or (select profile.id from public.users profile where profile.auth_user_id = (select auth.uid()))
    in (host_id, guest_id, invited_id)
);

create or replace function public.block_player(target_user_id integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.current_profile_id();
begin
  if caller_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;
  if target_user_id = caller_id then
    raise check_violation using message = 'You cannot block yourself';
  end if;
  if target_user_id = private.deleted_player_id()
    or not exists (select 1 from public.users profile where profile.id = target_user_id)
  then
    raise no_data_found using message = 'Player not found';
  end if;

  insert into private.blocks (blocker_id, blocked_id)
  values (caller_id, target_user_id)
  on conflict do nothing;

  delete from public.friendships friendship
  where (friendship.user_id = caller_id and friendship.friend_id = target_user_id)
    or (friendship.user_id = target_user_id and friendship.friend_id = caller_id);
  delete from public.friend_requests request
  where (request.sender_id = caller_id and request.receiver_id = target_user_id)
    or (request.sender_id = target_user_id and request.receiver_id = caller_id);
  delete from public.games game
  where game.status = 'waiting'
    and (
      (game.host_id = caller_id and game.invited_id = target_user_id)
      or (game.host_id = target_user_id and game.invited_id = caller_id)
    );
end;
$$;

create or replace function public.unblock_player(target_user_id integer)
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.blocks block
  where block.blocker_id = private.current_profile_id()
    and block.blocked_id = target_user_id;
$$;

create or replace function public.get_blocked_players()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', profile.id,
    'name', profile.username,
    'avatar', profile.avatar_link
  ) order by lower(profile.username)), '[]'::jsonb)
  from private.blocks block
  join public.users profile on profile.id = block.blocked_id
  where block.blocker_id = private.current_profile_id();
$$;

-- 3. Reports -----------------------------------------------------------------

create or replace function public.report_player(
  target_user_id integer,
  report_reason text,
  report_details text default null,
  target_message_id bigint default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.current_profile_id();
  written_details constant text := nullif(trim(report_details), '');
  reported_text text;
  reported_sent_at timestamptz;
begin
  if caller_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;
  if target_user_id = caller_id then
    raise check_violation using message = 'You cannot report yourself';
  end if;
  if target_user_id = private.deleted_player_id()
    or not exists (select 1 from public.users profile where profile.id = target_user_id)
  then
    raise no_data_found using message = 'Player not found';
  end if;

  -- Only who received a message can show it to an administrator.
  if target_message_id is not null then
    select
      coalesce(
        message.text ->> 'content',
        message.text ->> 'message',
        message.text ->> 'text',
        message.text::text
      ),
      message.sent_at
    into reported_text, reported_sent_at
    from public.messages message
    where message.id = target_message_id
      and message.sender_id = target_user_id
      and message.receiver_id = caller_id;
    if reported_text is null then
      raise no_data_found using message = 'Message not found';
    end if;
  end if;

  -- The same thing reported again only updates the note.
  update private.reports report
  set details = coalesce(written_details, report.details)
  where report.reporter_id = caller_id
    and report.reported_id = target_user_id
    and report.reason = report_reason
    and report.message_id is not distinct from target_message_id
    and report.closed_at is null;
  if found then
    return;
  end if;

  if (
    select count(*)
    from private.reports report
    where report.reporter_id = caller_id and report.created_at > now() - interval '1 day'
  ) >= 20 then
    raise check_violation using message = 'Too many reports today';
  end if;

  insert into private.reports (
    reporter_id, reported_id, reason, details, message_id, message_text, message_sent_at
  )
  values (
    caller_id, target_user_id, report_reason, written_details,
    target_message_id, reported_text, reported_sent_at
  );
end;
$$;

-- 4. Suspension --------------------------------------------------------------
-- A suspended player can sign in to read the reason or delete the account, and
-- cannot write anything else. The clocks of the games in progress keep running,
-- so the opponents win on time: no result is written by the administrator.

create or replace function private.refuse_suspended_player()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (
    select 1
    from public.users profile
    where profile.auth_user_id = (select auth.uid()) and profile.suspended_at is not null
  ) then
    raise insufficient_privilege using message = 'Account suspended';
  end if;
  return null;
end;
$$;

do $$
declare
  guarded record;
begin
  for guarded in
    select *
    from (values
      ('public.games', 'insert or update'),
      ('public.game_moves', 'insert'),
      ('public.messages', 'insert or update'),
      ('public.friend_requests', 'insert or delete'),
      ('public.friendships', 'insert or delete'),
      ('public.challenge_completed', 'insert'),
      ('private.blocks', 'insert or delete'),
      ('private.reports', 'insert'),
      ('public.users', 'update of full_name, username, avatar, bio, location, birthdate,
        notifications_email, notifications_app, newsletter, game_invites, friend_requests,
        profile_visibility, show_online_status, show_play_history, allow_friend_requests,
        language, theme, color_blind_mode, text_size, last_seen')
    ) as list (table_name, events)
  loop
    execute format('drop trigger if exists refuse_suspended_player on %s', guarded.table_name);
    execute format(
      'create trigger refuse_suspended_player before %s on %s
       for each statement execute function private.refuse_suspended_player()',
      guarded.events, guarded.table_name
    );
  end loop;
end;
$$;

-- 5. Administrator -----------------------------------------------------------

create or replace function private.require_admin()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_id integer;
begin
  select profile.id into caller_id
  from public.users profile
  where profile.auth_user_id = (select auth.uid()) and profile.is_admin;
  if caller_id is null then
    raise insufficient_privilege using message = 'Administrators only';
  end if;
  return caller_id;
end;
$$;

-- The caller must have typed the password in the last five minutes: a session
-- left open is not enough.
create or replace function private.require_recent_sign_in()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  sign_ins constant jsonb := auth.jwt() -> 'amr';
  signed_in_at double precision;
begin
  if jsonb_typeof(sign_ins) = 'array' then
    select max((sign_in ->> 'timestamp')::double precision)
    into signed_in_at
    from jsonb_array_elements(sign_ins) sign_in;
  end if;
  if signed_in_at is null or to_timestamp(signed_in_at) < now() - interval '5 minutes' then
    raise insufficient_privilege using message = 'Recent sign-in required';
  end if;
end;
$$;

-- Administrators cannot act on each other or on the profile shared by the
-- deleted players.
create or replace function private.require_member(target_user_id integer)
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.users profile
    where profile.id = target_user_id
      and not profile.is_admin
      and profile.id is distinct from private.deleted_player_id()
  ) then
    raise no_data_found using message = 'Member not found';
  end if;
end;
$$;

create or replace function private.member_card(target_user_id integer)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', profile.id,
    'username', profile.username,
    'fullName', profile.full_name,
    'avatar', profile.avatar_link,
    'bio', profile.bio,
    'location', profile.location,
    'createdAt', profile.created_at,
    'hasAccount', profile.auth_user_id is not null,
    'isAdmin', profile.is_admin,
    'suspendedAt', profile.suspended_at,
    'suspensionReason', profile.suspension_reason,
    'openReports', (
      select count(*) from private.reports report
      where report.reported_id = profile.id and report.closed_at is null
    )
  )
  from public.users profile
  where profile.id = target_user_id;
$$;

create or replace function public.admin_count_open_reports()
returns integer
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (select count(*) from private.reports report where report.closed_at is null);
end;
$$;

-- Thirty at a time, newest first; `before_id` is the last one already shown.
create or replace function public.admin_list_reports(
  closed boolean default false,
  before_id bigint default null
)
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
      'id', report.id,
      'reason', report.reason,
      'details', report.details,
      'messageText', report.message_text,
      'messageSentAt', report.message_sent_at,
      'createdAt', report.created_at,
      'closedAt', report.closed_at,
      'reporterId', report.reporter_id,
      'reporterName', (select profile.username from public.users profile where profile.id = report.reporter_id),
      'member', private.member_card(report.reported_id)
    ) order by report.id desc)
    from (
      select listed.*
      from private.reports listed
      where (listed.closed_at is not null) = closed
        and (before_id is null or listed.id < before_id)
      order by listed.id desc
      limit 30
    ) report
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_close_report(target_report_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.require_admin();
  reported integer;
begin
  update private.reports report
  set closed_at = now()
  where report.id = target_report_id and report.closed_at is null
  returning report.reported_id into reported;
  if reported is null then
    raise no_data_found using message = 'Report not found';
  end if;

  insert into private.admin_log (admin_id, action, target_id, details)
  values (caller_id, 'close_report', reported, null);
end;
$$;

create or replace function public.admin_list_members(
  search text default '',
  before_id integer default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  wanted constant text := lower(trim(coalesce(search, '')));
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(private.member_card(member.id) order by member.id desc)
    from (
      select profile.id
      from public.users profile
      where profile.id is distinct from private.deleted_player_id()
        and (before_id is null or profile.id < before_id)
        and (
          wanted = ''
          or position(wanted in lower(coalesce(profile.username, ''))) > 0
          or position(wanted in lower(profile.full_name)) > 0
        )
      order by profile.id desc
      limit 30
    ) member
  ), '[]'::jsonb);
end;
$$;

create or replace function public.admin_suspend_member(target_user_id integer, reason text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.require_admin();
  written_reason constant text := trim(coalesce(reason, ''));
begin
  perform private.require_recent_sign_in();
  perform private.require_member(target_user_id);
  -- The player reads it on the page that replaces the site.
  if char_length(written_reason) not between 1 and 300 then
    raise check_violation using message = 'A reason of at most 300 characters is required';
  end if;

  update public.users profile
  set suspended_at = coalesce(profile.suspended_at, now()), suspension_reason = written_reason
  where profile.id = target_user_id;
  delete from public.games game
  where game.host_id = target_user_id and game.status = 'waiting';

  insert into private.admin_log (admin_id, action, target_id, details)
  values (caller_id, 'suspend', target_user_id, written_reason);
end;
$$;

create or replace function public.admin_reactivate_member(target_user_id integer)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.require_admin();
begin
  update public.users profile
  set suspended_at = null, suspension_reason = null
  where profile.id = target_user_id and profile.suspended_at is not null;
  if not found then
    raise no_data_found using message = 'Member not suspended';
  end if;

  insert into private.admin_log (admin_id, action, target_id)
  values (caller_id, 'reactivate', target_user_id);
end;
$$;

-- `parts`: avatar, username, full_name, bio, location. The username is replaced
-- by a neutral one, that the player can change in the settings.
create or replace function public.admin_clear_profile(target_user_id integer, parts text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.require_admin();
  old_username text;
  new_username text := 'player-' || target_user_id;
begin
  perform private.require_member(target_user_id);
  if coalesce(cardinality(parts), 0) = 0
    or not parts <@ array['avatar', 'username', 'full_name', 'bio', 'location']
  then
    raise check_violation using message = 'Unknown profile details';
  end if;

  select profile.username into old_username
  from public.users profile
  where profile.id = target_user_id;
  while exists (
    select 1 from public.users profile
    where lower(profile.username) = new_username and profile.id <> target_user_id
  ) loop
    new_username := 'player-' || target_user_id || '-' || substr(md5(random()::text), 1, 5);
  end loop;

  update public.users profile
  set
    avatar = case when 'avatar' = any (parts) then null else profile.avatar end,
    username = case when 'username' = any (parts) then new_username else profile.username end,
    full_name = case when 'full_name' = any (parts) then '' else profile.full_name end,
    bio = case when 'bio' = any (parts) then null else profile.bio end,
    location = case when 'location' = any (parts) then null else profile.location end,
    removed_by_admin = array(
      select distinct part from unnest(profile.removed_by_admin || parts) part order by part
    )
  where profile.id = target_user_id;

  -- The name of a game often holds the names of the players.
  if 'username' = any (parts) and old_username <> '' then
    update public.games game
    set name = left(replace(game.name, old_username, new_username), 80)
    where target_user_id in (game.host_id, game.guest_id, game.invited_id)
      and position(old_username in game.name) > 0;
  end if;

  insert into private.admin_log (admin_id, action, target_id, details)
  values (
    caller_id, 'clear_profile', target_user_id,
    array_to_string(parts, ',')
      || case when 'username' = any (parts) then ':' || coalesce(old_username, '') else '' end
  );
end;
$$;

-- The player has read what was removed.
create or replace function public.dismiss_removed_notice()
returns void
language sql
security definer
set search_path = ''
as $$
  update public.users profile
  set removed_by_admin = '{}'
  where profile.auth_user_id = (select auth.uid());
$$;

create or replace function public.admin_get_log(before_id bigint default null)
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
      'id', entry.id,
      'action', entry.action,
      'adminName', (select profile.username from public.users profile where profile.id = entry.admin_id),
      'targetId', entry.target_id,
      'targetName', (select profile.username from public.users profile where profile.id = entry.target_id),
      'details', entry.details,
      'createdAt', entry.created_at
    ) order by entry.id desc)
    from (
      select listed.*
      from private.admin_log listed
      where before_id is null or listed.id < before_id
      order by listed.id desc
      limit 30
    ) entry
  ), '[]'::jsonb);
end;
$$;

-- 6. Leaving and cleaning up -------------------------------------------------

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
  running record;
begin
  if caller_id is null or caller_id = nobody then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  perform private.require_recent_sign_in();

  -- A suspended player can still leave.
  update public.users profile set suspended_at = null where profile.id = caller_id;
  -- The details of a forced change can hold the old username.
  update private.admin_log entry set details = null where entry.target_id = caller_id;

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

create or replace function private.clean_moderation_records()
returns void
language sql
security definer
set search_path = ''
as $$
  delete from private.reports report where report.closed_at < now() - interval '6 months';
  delete from private.admin_log entry where entry.created_at < now() - interval '1 year';
$$;

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    perform cron.schedule('moderation-cleanup', '20 3 * * *', 'select private.clean_moderation_records()');
  end if;
end;
$$;

do $$
declare
  listed record;
begin
  for listed in
    select function.oid::regprocedure as signature, namespace.nspname, function.proname
    from pg_proc function
    join pg_namespace namespace on namespace.oid = function.pronamespace
    where (namespace.nspname, function.proname) in (
      ('private', 'are_blocked'),
      ('private', 'can_see_profile'),
      ('private', 'ranked_players'),
      ('private', 'refuse_blocked_players'),
      ('private', 'refuse_suspended_player'),
      ('private', 'require_admin'),
      ('private', 'require_recent_sign_in'),
      ('private', 'require_member'),
      ('private', 'member_card'),
      ('private', 'clean_moderation_records'),
      ('public', 'can_play_with'),
      ('public', 'block_player'),
      ('public', 'unblock_player'),
      ('public', 'get_blocked_players'),
      ('public', 'report_player'),
      ('public', 'dismiss_removed_notice'),
      ('public', 'delete_my_account'),
      ('public', 'admin_count_open_reports'),
      ('public', 'admin_list_reports'),
      ('public', 'admin_close_report'),
      ('public', 'admin_list_members'),
      ('public', 'admin_suspend_member'),
      ('public', 'admin_reactivate_member'),
      ('public', 'admin_clear_profile'),
      ('public', 'admin_get_log')
    )
  loop
    execute format('revoke all on function %s from public, anon, authenticated', listed.signature);
    if listed.nspname = 'public' then
      execute format('grant execute on function %s to authenticated', listed.signature);
    end if;
  end loop;
end;
$$;
