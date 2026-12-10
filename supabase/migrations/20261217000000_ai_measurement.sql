-- E56 PR 1, measurement and a model per task (docs/ai-and-reviewer.md).

-- The cost log takes the per-task names. "review" and "rewrite" stay valid for the rows written
-- before E56; new code writes "critic_final" and "repair" instead.
alter table public.ai_calls drop constraint ai_calls_task_check;
alter table public.ai_calls add constraint ai_calls_task_check check (task in (
  'brief', 'directions', 'copy', 'assets', 'classify', 'critic_first', 'critic_final',
  'compliance', 'repair', 'review', 'rewrite'
));

-- The per-site ceiling (AI_MAX_COST_PER_SITE_USD): the site's total AI cost so far, summed in the
-- database so a long-lived site is never cut by a page of rows. Only the jobs call it.
create function public.ai_site_spend(p_site uuid)
returns numeric
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(sum(cost_usd), 0) from public.ai_calls where site_id = p_site;
$$;
revoke execute on function public.ai_site_spend(uuid) from public, anon, authenticated;
grant execute on function public.ai_site_spend(uuid) to service_role;

-- The real-model evaluator's runs (the manual Trigger.dev task "ai-eval"): the report and its
-- Markdown, copied by the team to docs/ai-evals/. Service role only; never a prompt or a key.
create table public.ai_eval_runs (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  report jsonb not null,
  markdown text not null,
  -- The cap is enforced by the evaluator; a paid run's record is never refused here.
  spent_usd numeric(10, 4) not null check (spent_usd >= 0),
  stopped boolean not null
);
alter table public.ai_eval_runs enable row level security;
revoke all on table public.ai_eval_runs from anon, authenticated;

-- E56: the costs panel adds cost per task and model and the last 7 days (for the projection).
-- The same function as in 20261103000000_cost_and_admin.sql, two keys added; grants unchanged.
create or replace function private.admin_costs(p_days integer)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  since timestamptz;
begin
  perform private.require_admin();
  if p_days not between 1 and 365 then raise exception 'bad_request'; end if;
  since := now() - make_interval(days => p_days);
  return jsonb_build_object(
    'byDay', (
      select coalesce(jsonb_agg(jsonb_build_object('day', day, 'usd', usd, 'calls', calls) order by day), '[]'::jsonb)
      from (
        select private.br_day(created_at) as day, sum(cost_usd) as usd, count(*) as calls
        from public.ai_calls where created_at >= since group by 1
      ) d
    ),
    'byTask', (
      select coalesce(jsonb_agg(jsonb_build_object('task', task, 'usd', usd, 'calls', calls) order by usd desc), '[]'::jsonb)
      from (select task, sum(cost_usd) as usd, count(*) as calls from public.ai_calls
            where created_at >= since group by 1) t
    ),
    'byModel', (
      select coalesce(jsonb_agg(jsonb_build_object('model', model, 'usd', usd, 'calls', calls,
        'inputTokens', input_tokens, 'outputTokens', output_tokens) order by usd desc), '[]'::jsonb)
      from (select model, sum(cost_usd) as usd, count(*) as calls, sum(input_tokens) as input_tokens,
                   sum(output_tokens) as output_tokens
            from public.ai_calls where created_at >= since group by 1) m
    ),
    'topSites', (
      select coalesce(jsonb_agg(jsonb_build_object('siteId', c.site_id, 'name', c.name,
        'status', c.status, 'usd', c.usd) order by c.usd desc), '[]'::jsonb)
      from (
        select a.site_id, s.status, sc.draft #>> '{business,name}' as name, sum(a.cost_usd) as usd
        from public.ai_calls a
        join public.sites s on s.id = a.site_id
        left join public.site_configs sc on sc.site_id = a.site_id
        where a.created_at >= since
        group by a.site_id, s.status, sc.draft
        order by usd desc limit 20
      ) c
    ),
    'topAccounts', (
      select coalesce(jsonb_agg(jsonb_build_object('userId', c.account_id, 'email', c.email,
        'usd', c.usd) order by c.usd desc), '[]'::jsonb)
      from (
        select a.account_id, u.email, sum(a.cost_usd) as usd
        from public.ai_calls a join auth.users u on u.id = a.account_id
        where a.created_at >= since
        group by a.account_id, u.email
        order by usd desc limit 20
      ) c
    ),
    'perSite', (
      select jsonb_build_object(
        'sites', count(*),
        'average', round(avg(usd), 6),
        'median', round((percentile_cont(0.5) within group (order by usd))::numeric, 6),
        'paidUsd', coalesce(sum(usd) filter (where paid), 0),
        'unpaidUsd', coalesce(sum(usd) filter (where not paid), 0),
        'paidSites', count(*) filter (where paid),
        'unpaidSites', count(*) filter (where not paid)
      )
      from (
        select a.site_id, sum(a.cost_usd) as usd, private.site_paid(a.site_id) as paid
        from public.ai_calls a where a.created_at >= since and a.site_id is not null
        group by a.site_id
      ) p
    ),
    'removedUsd', (select coalesce(sum(cost_usd), 0) from public.ai_calls
                   where created_at >= since and site_id is null),
    -- E56: cost per task and model, with the tokens read from the prompt cache (the panel works
    -- out the saving from the prices), and the last 7 days for the month projection.
    'byTaskModel', (
      select coalesce(jsonb_agg(jsonb_build_object('task', task, 'model', model, 'usd', usd,
        'calls', calls, 'cacheReadTokens', cache_read) order by usd desc, task, model), '[]'::jsonb)
      from (select task, model, sum(cost_usd) as usd, count(*) as calls,
                   sum(cache_read_tokens) as cache_read
            from public.ai_calls where created_at >= since group by 1, 2) tm
    ),
    'last7Usd', (select coalesce(sum(cost_usd), 0) from public.ai_calls
                 where created_at >= now() - interval '7 days'),
    'jobs', (
      select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'runs', runs,
        'averageSeconds', avg_s, 'maxSeconds', max_s) order by kind), '[]'::jsonb)
      from (
        select kind, count(*) as runs,
               round(avg(extract(epoch from finished_at - started_at))::numeric, 1) as avg_s,
               round(max(extract(epoch from finished_at - started_at))::numeric, 1) as max_s
        from public.jobs
        where created_at >= since and started_at is not null and finished_at is not null
          and kind in ('directions', 'build', 'publish')
        group by kind
      ) j
    )
  );
end;
$$;
