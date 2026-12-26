-- Progress in the chess course. One row per player: the browser sends what it
-- knows, the database merges it with what it has and answers with the result,
-- so a lesson done on the phone is never lost to one done on the computer.

create table if not exists private.learn_progress (
  profile_id integer primary key references public.users(id) on delete cascade,
  -- One bit mask per unit, one bit per finished lesson.
  units integer[] not null default '{}',
  -- Days with at least one finished lesson, in the player's time zone.
  days date[] not null default '{}',
  -- Exercises to see again: "unit.lesson.exercise" -> [times seen, step, due day].
  review jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

alter table private.learn_progress enable row level security;
revoke all on table private.learn_progress from public, anon, authenticated;

create or replace function public.sync_learn_progress(p_units integer[], p_days date[], p_review jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller_id constant integer := private.current_profile_id();
  saved private.learn_progress%rowtype;
  merged_units integer[];
  merged_days date[];
  merged_review jsonb;
begin
  if caller_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;
  if coalesce(cardinality(p_units), 0) > 400
    or coalesce(cardinality(p_days), 0) > 1000
    or octet_length(coalesce(p_review, '{}')::text) > 40000
    or jsonb_typeof(coalesce(p_review, '{}')) <> 'object'
  then
    raise invalid_parameter_value using message = 'Invalid course progress';
  end if;

  insert into private.learn_progress (profile_id) values (caller_id) on conflict do nothing;
  select progress.* into saved
  from private.learn_progress progress
  where progress.profile_id = caller_id
  for update;

  -- Ten lessons per unit: the other bits mean nothing.
  select coalesce(array_agg((coalesce(mine.mask, 0) | coalesce(sent.mask, 0)) & 1023 order by position), '{}')
  into merged_units
  from unnest(saved.units) with ordinality mine(mask, position)
  full join unnest(p_units) with ordinality sent(mask, position) using (position);

  -- Somewhere it is already tomorrow.
  select coalesce(array_agg(latest.day order by latest.day), '{}')
  into merged_days
  from (
    select distinct known.day
    from unnest(saved.days || p_days) known(day)
    where known.day between date '2026-01-01' and current_date + 1
    order by known.day desc
    limit 800
  ) latest;

  -- The entry seen more times is the newer one. When there are too many, those
  -- already learnt leave first, then those due later.
  with entries as materialized (
    select entry.key, entry.value
    from (
      select * from jsonb_each(saved.review)
      union all
      select * from jsonb_each(coalesce(p_review, '{}'))
    ) entry
    where entry.key ~ '^\d{1,3}\.\d{1,2}\.\d{1,2}$'
      and entry.value::text ~ '^\[\d{1,4}, [0-4], "\d{4}-\d\d-\d\d"\]$'
  ), newest as (
    select distinct on (entry.key) entry.key, entry.value
    from entries entry
    order by entry.key, (entry.value ->> 0)::integer desc
  ), kept as (
    select newest.key, newest.value
    from newest
    order by newest.value ->> 1 = '4', newest.value ->> 2, newest.key
    limit 200
  )
  select coalesce(jsonb_object_agg(kept.key, kept.value), '{}') into merged_review from kept;

  if (merged_units, merged_days, merged_review) is distinct from (saved.units, saved.days, saved.review) then
    update private.learn_progress progress
    set units = merged_units, days = merged_days, review = merged_review, updated_at = now()
    where progress.profile_id = caller_id;
  end if;

  return jsonb_build_object('units', merged_units, 'days', merged_days, 'review', merged_review);
end;
$$;

revoke all on function public.sync_learn_progress(integer[], date[], jsonb) from public, anon, authenticated;
grant execute on function public.sync_learn_progress(integer[], date[], jsonb) to authenticated;
