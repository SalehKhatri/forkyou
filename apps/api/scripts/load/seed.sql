-- Load-test data: 2,000 users with API keys, browser sessions, friends and 30 days of coding
-- sessions (~2.7M rows). Only for a throwaway database. See apps/api/scripts/load/README.md.
--
-- Each user gets 0-89 four-minute sessions a day, drawn anew for every user and day (about 3
-- hours on average), between 09:00 and 16:30 UTC, never overlapping, on each of the last 30 days.
-- Today is left empty for the load test's own uploads. User N's API key is `fy_load_N` and their
-- session cookie `fy_load_session_N`.
--
-- Friends (ADR 0027): user N is friends with N+1 … N+5, so most people have about 10. Every
-- hundredth user is also friends with the next 200, and load1 with everyone
-- (1,999), the worst case for a friends board. One profile in ten is switched off, so friends'
-- views of hidden profiles get exercised.

\set ON_ERROR_STOP on
\timing on

begin;

insert into users (github_id, username)
select 8000000 + i, 'load' || i
from generate_series(1, 2000) as i;

insert into api_keys (user_id, name, key_hash, key_prefix)
select id, 'load test', encode(sha256(convert_to('fy_load_' || substr(username, 5), 'UTF8')), 'hex'), 'fy_load'
from users
where username like 'load%';

-- Login sessions, stored as the SHA-256 of the cookie token like real ones. They expire in 30
-- days, so validating them never renews them: the test measures reads, not cookie writes.
insert into auth_sessions (id, user_id, expires_at)
select encode(sha256(convert_to('fy_load_session_' || substr(username, 5), 'UTF8')), 'hex'),
       id, now() + interval '30 days'
from users
where username like 'load%';

update users set profile_public = false
where username like 'load%' and substr(username, 5)::int % 10 = 0;

with n as (
  select id, substr(username, 5)::int as i from users where username like 'load%'
),
pairs as (
  select a.i as x, a.i + s as y
  from n a
  cross join lateral generate_series(
    1,
    case when a.i = 1 then 1999 when a.i % 100 = 0 then 200 else 5 end
  ) as s
  where a.i + s <= 2000
)
insert into friendships (user_a, user_b, requested_by, status, accepted_at)
select least(ux.id, uy.id), greatest(ux.id, uy.id), ux.id, 'accepted', now()
from (select distinct x, y from pairs) p
join n ux on ux.i = p.x
join n uy on uy.i = p.y
on conflict do nothing;

insert into coding_sessions (id, user_id, started_at, ended_at, duration_seconds, language, project, editor)
select gen_random_uuid(),
       u.id,
       s.started_at,
       s.started_at + interval '240 seconds',
       240,
       (array['typescript', 'python', 'rust', 'go', 'java', 'typescriptreact'])[1 + floor(random() * 6)::int],
       'project-' || floor(random() * 5)::int,
       'vscode'
from users u
cross join generate_series(1, 30) as d
-- Postgres reruns a lateral function only when a column it references changes, so naming both u
-- and d draws a new random count for every user-day. Naming only d drew one count per day for all.
cross join lateral generate_series(0, (floor(random() * 90) + 0 * (u.github_id + d))::int - 1) as k
cross join lateral (
  select date_trunc('day', now()) - make_interval(days => d) + interval '9 hours'
         + make_interval(mins => k * 5) as started_at
) as s
where u.username like 'load%';

-- Sessions were inserted directly rather than through the API, so fill the rollup the way the
-- backfill migration does (ADR 0023).
insert into daily_stats (user_id, day, language, seconds)
select user_id, (started_at at time zone 'UTC')::date, language, sum(duration_seconds)::int
from coding_sessions
where user_id in (select id from users where username like 'load%')
group by 1, 2, 3;

commit;

vacuum analyze;

select count(*) as users from users where username like 'load%';
select count(*) as friendships from friendships;
select count(*) as sessions, pg_size_pretty(pg_total_relation_size('coding_sessions')) as table_size
from coding_sessions;
