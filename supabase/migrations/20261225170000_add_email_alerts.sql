-- Email alerts for players who are not on the site: game invites, friend
-- requests, started games and turns in daily games. A scheduled job looks every
-- minute for events the player has not seen and sends them through Brevo.
-- Nothing is sent until the vault holds two secrets: brevo_api_key and
-- email_sender, the address verified in Brevo.

-- Email alerts need to know when a request arrived, not only the day.
alter table public.friend_requests
  alter column sent_at drop default,
  alter column sent_at type timestamptz using sent_at::timestamptz,
  alter column sent_at set default now();

alter table public.games add column if not exists started_at timestamptz;

create or replace function private.set_game_started_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.started_at := now();
  return new;
end;
$$;

drop trigger if exists set_game_started_at on public.games;
create trigger set_game_started_at
before update on public.games
for each row
when (old.status = 'waiting' and new.status = 'playing')
execute function private.set_game_started_at();

-- One row per event and player: an event is never announced twice.
create table if not exists private.email_log (
  user_id integer not null references public.users(id) on delete cascade,
  kind text not null,
  reference text not null,
  request_id bigint not null,
  attempts integer not null default 1,
  sent_at timestamptz not null default now(),
  primary key (user_id, kind, reference)
);

alter table private.email_log enable row level security;
revoke all on table private.email_log from public, anon, authenticated;

-- What each email says. {name} is the other player.
create or replace function private.email_alert_text(alert_kind text, alert_language text)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  with texts as (
    select '{
      "it": {
        "invite": {"subject": "{name} ti invita a giocare", "body": "{name} ti aspetta su BoardVerse. L''invito vale 24 ore.", "action": "Apri l''invito"},
        "request": {"subject": "{name} ti chiede l''amicizia", "body": "Puoi accettare o rifiutare dalla pagina Amici.", "action": "Vedi la richiesta"},
        "start": {"subject": "È iniziata la partita contro {name}", "body": "Giochi con il Bianco: la prima mossa è tua.", "action": "Apri la scacchiera"},
        "turn": {"subject": "Tocca a te contro {name}", "body": "{name} ha mosso nella vostra partita.", "action": "Apri la scacchiera"},
        "footer": "Ricevi questa email perché hai gli avvisi via email attivi.", "settings": "Spegnili nelle impostazioni"
      },
      "en": {
        "invite": {"subject": "{name} invites you to play", "body": "{name} is waiting for you on BoardVerse. The invite lasts 24 hours.", "action": "Open the invite"},
        "request": {"subject": "{name} wants to be your friend", "body": "You can accept or decline on the Friends page.", "action": "See the request"},
        "start": {"subject": "Your game against {name} has started", "body": "You play White, so the first move is yours.", "action": "Open the board"},
        "turn": {"subject": "Your turn against {name}", "body": "{name} has moved in your game.", "action": "Open the board"},
        "footer": "You get this email because your email alerts are on.", "settings": "Turn them off in the settings"
      },
      "es": {
        "invite": {"subject": "{name} te invita a jugar", "body": "{name} te espera en BoardVerse. La invitación dura 24 horas.", "action": "Abrir la invitación"},
        "request": {"subject": "{name} te pide amistad", "body": "Puedes aceptar o rechazar en la página Amigos.", "action": "Ver la solicitud"},
        "start": {"subject": "Ha empezado la partida contra {name}", "body": "Juegas con blancas: la primera jugada es tuya.", "action": "Abrir el tablero"},
        "turn": {"subject": "Te toca contra {name}", "body": "{name} ha movido en vuestra partida.", "action": "Abrir el tablero"},
        "footer": "Recibes este correo porque tienes activados los avisos por correo.", "settings": "Desactívalos en los ajustes"
      },
      "fr": {
        "invite": {"subject": "{name} t''invite à jouer", "body": "{name} t''attend sur BoardVerse. L''invitation est valable 24 heures.", "action": "Ouvrir l''invitation"},
        "request": {"subject": "{name} te demande en ami", "body": "Tu peux accepter ou refuser sur la page Amis.", "action": "Voir la demande"},
        "start": {"subject": "La partie contre {name} a commencé", "body": "Tu joues les Blancs : le premier coup est à toi.", "action": "Ouvrir l''échiquier"},
        "turn": {"subject": "À toi de jouer contre {name}", "body": "{name} a joué dans votre partie.", "action": "Ouvrir l''échiquier"},
        "footer": "Tu reçois cet e-mail parce que tes alertes par e-mail sont activées.", "settings": "Désactive-les dans les paramètres"
      },
      "de": {
        "invite": {"subject": "{name} lädt dich zu einer Partie ein", "body": "{name} wartet auf BoardVerse auf dich. Die Einladung gilt 24 Stunden.", "action": "Einladung öffnen"},
        "request": {"subject": "{name} möchte mit dir befreundet sein", "body": "Annehmen oder ablehnen kannst du auf der Seite Freunde.", "action": "Anfrage ansehen"},
        "start": {"subject": "Die Partie gegen {name} hat begonnen", "body": "Du spielst mit Weiß: Der erste Zug gehört dir.", "action": "Brett öffnen"},
        "turn": {"subject": "Du bist am Zug gegen {name}", "body": "{name} hat in eurer Partie gezogen.", "action": "Brett öffnen"},
        "footer": "Du bekommst diese E-Mail, weil deine E-Mail-Benachrichtigungen aktiv sind.", "settings": "In den Einstellungen ausschalten"
      }
    }'::jsonb as content
  ),
  chosen as (
    select coalesce(content -> alert_language, content -> 'it') as content from texts
  )
  select (content -> alert_kind) || jsonb_build_object('footer', content -> 'footer', 'settings', content -> 'settings')
  from chosen;
$$;

-- The body of the request to Brevo.
create or replace function private.email_alert_message(
  alert_kind text,
  alert_language text,
  other_name text,
  recipient text,
  sender text,
  alert_path text
)
returns jsonb
language plpgsql
immutable
set search_path = ''
as $$
declare
  site constant text := 'https://board-verse-new.vercel.app';
  content constant jsonb := private.email_alert_text(alert_kind, alert_language);
  subject constant text := replace(content ->> 'subject', '{name}', other_name);
  body constant text := replace(content ->> 'body', '{name}', other_name);
  subject_html constant text := replace(replace(replace(subject, '&', '&amp;'), '<', '&lt;'), '>', '&gt;');
  body_html constant text := replace(replace(replace(body, '&', '&amp;'), '<', '&lt;'), '>', '&gt;');
begin
  return jsonb_build_object(
    'sender', jsonb_build_object('name', 'BoardVerse', 'email', sender),
    'to', jsonb_build_array(jsonb_build_object('email', recipient)),
    'subject', subject,
    'htmlContent', format(
      '<!doctype html><html><body style="margin:0;padding:24px;background:#eef1ec;color:#14241d;font-family:Arial,sans-serif;font-size:16px;line-height:1.5">'
      '<div style="max-width:480px;margin:0 auto;padding:24px;background:#ffffff;border-radius:12px">'
      '<p style="margin:0 0 16px;font-weight:bold;color:#0b5d44">BoardVerse</p>'
      '<h1 style="margin:0 0 8px;font-size:22px;line-height:1.3">%s</h1>'
      '<p style="margin:0 0 24px">%s</p>'
      '<a href="%s" style="display:inline-block;padding:12px 20px;background:#0b5d44;color:#ffffff;border-radius:8px;font-weight:bold;text-decoration:none">%s</a>'
      '<p style="margin:32px 0 0;font-size:13px;color:#55655d">%s <a href="%s" style="color:#55655d">%s</a></p>'
      '</div></body></html>',
      subject_html,
      body_html,
      site || replace(alert_path, '&', '&amp;'),
      content ->> 'action',
      content ->> 'footer',
      site || '/settingsProfile',
      content ->> 'settings'
    )
  );
end;
$$;

-- No row unless both secrets are in the vault. A pasted secret can carry a line break.
create or replace function private.email_service()
returns table (api_key text, sender text)
language sql
stable
security definer
set search_path = ''
as $$
  select brevo.value, address.value
  from (
    select btrim(secret.decrypted_secret, E' \t\r\n') as value
    from vault.decrypted_secrets secret where secret.name = 'brevo_api_key'
  ) brevo
  cross join (
    select btrim(secret.decrypted_secret, E' \t\r\n') as value
    from vault.decrypted_secrets secret where secret.name = 'email_sender'
  ) address
  where brevo.value <> '' and address.value <> '';
$$;

-- The settings page shows the email switch only when emails can be sent.
create or replace function public.email_alerts_available()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.email_service());
$$;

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
    set request_id = excluded.request_id, sent_at = now(), attempts = log.attempts + 1;
    total := total + 1;
  end loop;

  return total;
end;
$$;

revoke all on function private.set_game_started_at() from public, anon, authenticated;
revoke all on function private.email_alert_text(text, text) from public, anon, authenticated;
revoke all on function private.email_alert_message(text, text, text, text, text, text) from public, anon, authenticated;
revoke all on function private.email_service() from public, anon, authenticated;
revoke all on function private.send_email_alerts() from public, anon, authenticated;
revoke all on function public.email_alerts_available() from public, anon;
grant execute on function public.email_alerts_available() to authenticated;

-- A plain Postgres has neither extension: there the function is called by hand.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_net with schema extensions;
  end if;

  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('email-alerts', '* * * * *', 'select private.send_email_alerts()');
    perform cron.schedule(
      'cron-history-cleanup',
      '15 3 * * *',
      'delete from cron.job_run_details where end_time < now() - interval ''2 days'''
    );
  end if;
end;
$$;
