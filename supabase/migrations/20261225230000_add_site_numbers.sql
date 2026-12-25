-- Numbers of the site for the administrator: totals only, no player is named.

-- Answer of the mail service: null while waiting, 0 when it did not answer.
alter table private.email_log add column if not exists status_code integer;

-- Same as before, but it keeps the answers and skips suspended players.
create or replace function private.send_email_alerts()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  service record;
  alert record;
  new_request_id bigint;
  total integer := 0;
begin
  select * into service from private.email_service();
  if not found then
    return 0;
  end if;

  delete from private.email_log log where log.sent_at < now() - interval '7 days';

  -- pg_net forgets the answers after a few hours: the numbers page needs them.
  update private.email_log log
  set status_code = coalesce(response.status_code, 0)
  from net._http_response response
  where response.id = log.request_id and log.status_code is null;

  for alert in
    with events as (
      select
        game.invited_id as user_id,
        'invite' as kind,
        game.id::text as reference,
        game.host_id as other_id,
        '/online' as path,
        game.created_at as happened_at,
        interval '2 minutes' as patience
      from public.games game
      where game.status = 'waiting' and game.invited_id is not null and not game.invite_declined
      union all
      select
        request.receiver_id,
        'request',
        request.id::text,
        request.sender_id,
        '/friends',
        request.sent_at,
        interval '2 minutes'
      from public.friend_requests request
      union all
      -- Every started game, then each turn of the daily ones.
      select
        turn.player_id,
        case when turn.ply = 0 then 'start' else 'turn' end,
        game.id::text || '/' || turn.ply,
        case when turn.player_id = game.host_id then game.guest_id else game.host_id end,
        '/chessboard?mode=online&gameId=' || game.id || '&time=' || game."time",
        coalesce(turn.last_at, game.started_at, game.created_at),
        case when turn.ply = 0 then interval '2 minutes' else interval '10 minutes' end
      from public.games game
      cross join lateral (
        select
          coalesce(max(move.ply), 0) as ply,
          max(move.created_at) as last_at,
          case when coalesce(max(move.ply), 0) % 2 = 0 then game.host_id else game.guest_id end as player_id
        from public.game_moves move
        where move.game_id = game.id
      ) turn
      where game.status = 'playing'
        and (turn.ply = 0 or private.game_category(game."time") = 'daily')
    )
    select event.*, profile.language, other.username as other_name, account.email
    from events event
    join public.users profile on profile.id = event.user_id
    join auth.users account on account.id = profile.auth_user_id
    join public.users other on other.id = event.other_id
    left join private.email_log log
      on log.user_id = event.user_id and log.kind = event.kind and log.reference = event.reference
    left join net._http_response response on response.id = log.request_id
    where coalesce(profile.notifications_email, true)
      and profile.suspended_at is null
      and (event.kind <> 'invite' or coalesce(profile.game_invites, true))
      and (event.kind <> 'request' or coalesce(profile.friend_requests, true))
      and account.email is not null
      and event.happened_at between now() - interval '1 day' and now() - event.patience
      -- Who has opened the site since then has already seen it there.
      and coalesce(profile.last_seen < event.happened_at, true)
      -- A refused request is tried again twice, five minutes apart.
      and (
        log.user_id is null
        or (
          log.attempts < 3
          and log.sent_at < now() - interval '5 minutes'
          and (response.status_code >= 400 or response.timed_out or response.error_msg is not null)
        )
      )
    order by event.happened_at
    limit 50
  loop
    -- Nobody gets more than ten emails a day.
    continue when (
      select count(*)
      from private.email_log log
      where log.user_id = alert.user_id and log.sent_at > now() - interval '1 day'
    ) >= 10;

    new_request_id := net.http_post(
      url := 'https://api.brevo.com/v3/smtp/email',
      body := private.email_alert_message(
        alert.kind, alert.language, alert.other_name, alert.email, service.sender, alert.path
      ),
      headers := jsonb_build_object('Content-Type', 'application/json', 'api-key', service.api_key),
      timeout_milliseconds := 10000
    );

    insert into private.email_log as log (user_id, kind, reference, request_id)
    values (alert.user_id, alert.kind, alert.reference, new_request_id)
    on conflict (user_id, kind, reference) do update
    set request_id = excluded.request_id, status_code = null, sent_at = now(), attempts = log.attempts + 1;
    total := total + 1;
  end loop;

  return total;
end;
$$;

create or replace function public.admin_get_numbers()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform private.require_admin();
  return (
    select jsonb_build_object(
      'members', count(*),
      'newMembers', count(*) filter (where profile.created_at > now() - interval '30 days'),
      'suspended', count(*) filter (where profile.suspended_at is not null),
      'activeDay', count(*) filter (where profile.last_seen > now() - interval '1 day'),
      'activeWeek', count(*) filter (where profile.last_seen > now() - interval '7 days'),
      'activeMonth', count(*) filter (where profile.last_seen > now() - interval '30 days')
    )
    from public.users profile
    where profile.auth_user_id is not null
  ) || (
    select jsonb_build_object(
      'games', count(*) filter (where game.status = 'complete'),
      'gamesMonth', count(*) filter (
        where game.status = 'complete'
          and coalesce(game.completed_at, game.created_at) > now() - interval '30 days'
      ),
      'gamesRunning', count(*) filter (where game.status = 'playing')
    )
    from public.games game
  ) || jsonb_build_object(
    'challengesSolved', (select count(*) from public.challenge_completed),
    'dailySolvedMonth', (
      select count(*) from public.daily_challenge_completed completed
      where completed.day > (now() at time zone 'Europe/Rome')::date - 30
    )
  ) || (
    -- The log keeps one week.
    select jsonb_build_object(
      'emailsSent', count(*) filter (where log.status_code between 200 and 299),
      'emailsFailed', count(*) filter (where log.status_code not between 200 and 299),
      'emailsWaiting', count(*) filter (where log.status_code is null)
    )
    from private.email_log log
    where log.sent_at > now() - interval '7 days'
  );
end;
$$;

revoke all on function private.send_email_alerts() from public, anon, authenticated;
revoke all on function public.admin_get_numbers() from public, anon;
grant execute on function public.admin_get_numbers() to authenticated;
