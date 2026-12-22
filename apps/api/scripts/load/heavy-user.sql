-- One heavy user for the load-test database: a year at 6 hours a day (ninety 4-minute sessions
-- between 09:00 and 16:30 UTC on each of the last 365 days, 32,850 sessions). Run after seed.sql,
-- only on a throwaway database. See apps/api/scripts/load/README.md.
--
-- Named `heavy`, not `load…`, so seed.sql's checks and run.ts's users never include it.

\set ON_ERROR_STOP on

begin;

insert into users (github_id, username) values (8999999, 'heavy');

insert into coding_sessions (id, user_id, started_at, ended_at, duration_seconds, language, project, editor)
select gen_random_uuid(),
       u.id,
       s.started_at,
       s.started_at + interval '240 seconds',
       240,
       (array['typescript', 'python', 'rust', 'go'])[1 + (k % 4)],
       'project-' || (d % 7),
       'vscode'
from users u
cross join generate_series(1, 365) as d
cross join generate_series(0, 89) as k
cross join lateral (
  select date_trunc('day', now()) - make_interval(days => d) + interval '9 hours'
         + make_interval(mins => k * 5) as started_at
) as s
where u.username = 'heavy';

-- The same rollup seed.sql fills (ADR 0023).
insert into daily_stats (user_id, day, language, seconds)
select user_id, (started_at at time zone 'UTC')::date, language, sum(duration_seconds)::int
from coding_sessions
where user_id = (select id from users where username = 'heavy')
group by 1, 2, 3;

commit;

vacuum analyze coding_sessions;
vacuum analyze daily_stats;
