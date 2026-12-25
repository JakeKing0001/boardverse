-- The password reset email is written by Supabase Auth, which only reads the
-- metadata of the account. The language chosen in the settings is copied there.

create or replace function private.copy_language_to_account()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update auth.users account
  set raw_user_meta_data = coalesce(account.raw_user_meta_data, '{}'::jsonb)
    || jsonb_build_object('language', coalesce(new.language, 'it'))
  where account.id = new.auth_user_id
    and account.raw_user_meta_data ->> 'language' is distinct from coalesce(new.language, 'it');
  return null;
end;
$$;

revoke all on function private.copy_language_to_account() from public, anon, authenticated;

drop trigger if exists copy_language_to_account on public.users;
create trigger copy_language_to_account
after insert or update of language, auth_user_id on public.users
for each row
when (new.auth_user_id is not null)
execute function private.copy_language_to_account();

update auth.users account
set raw_user_meta_data = coalesce(account.raw_user_meta_data, '{}'::jsonb)
  || jsonb_build_object('language', coalesce(profile.language, 'it'))
from public.users profile
where profile.auth_user_id = account.id
  and account.raw_user_meta_data ->> 'language' is distinct from coalesce(profile.language, 'it');

-- New accounts start with the language in use when signing up, not always Italian.
create or replace function private.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  short_id text := substr(new.id::text, 1, 8);
  chosen_username text;
  chosen_language constant text := new.raw_user_meta_data ->> 'language';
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

  insert into public.users (auth_user_id, full_name, email, username, language)
  values (
    new.id,
    coalesce(
      nullif(new.raw_user_meta_data ->> 'full_name', ''),
      split_part(new.email, '@', 1)
    ),
    new.email,
    chosen_username,
    case when chosen_language in ('it', 'en', 'es', 'fr', 'de') then chosen_language else 'it' end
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
