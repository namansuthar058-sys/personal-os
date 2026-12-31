create or replace function timer_action(
  p_action text,
  p_version int,
  p_phase text default null,
  p_subject text default null,
  p_duration int default null
)
returns timers
language plpgsql
security definer
set search_path=public
as $$
declare
  t timers;
  u uuid := auth.uid();
  elapsed_s int;
begin
  if u is null then
    raise exception 'not signed in';
  end if;

  insert into timers(user_id)
  values(u)
  on conflict do nothing;

  select * into t
  from timers
  where user_id=u
  for update;

  if t.version <> p_version then
    return t;
  end if;

  if p_action='start' and t.status='idle' then
    t.status := 'running';
    t.run_id := gen_random_uuid();
    t.started_at := now();
    t.paused_s := 0;

  elsif p_action='pause' and t.status='running' then
    t.status := 'paused';
    t.paused_at := now();

  elsif p_action='resume' and t.status='paused' then
    t.paused_s := t.paused_s +
      extract(epoch from now()-t.paused_at);
    t.status := 'running';
    t.paused_at := null;

  elsif p_action='finish' and t.status in ('running','paused') then

    elapsed_s := greatest(
      0,
      floor(
        extract(epoch from (
          (case
            when t.status='paused' then t.paused_at
            else now()
          end) - t.started_at
        )) - t.paused_s
      )::int
    );

    if t.phase='focus' and elapsed_s > 0 then
      insert into focus_sessions
        (run_id,user_id,subject,duration_s,started_at)
      values
        (t.run_id,u,t.subject,elapsed_s,t.started_at)
      on conflict (run_id) do nothing;
    end if;

    t.status := 'idle';
    t.run_id := null;
    t.started_at := null;
    t.paused_at := null;
    t.paused_s := 0;

  elsif p_action in ('reset','set')
    or (
      p_action='complete'
      and t.status='running'
      and extract(epoch from now()-t.started_at)-t.paused_s
        >= t.duration_s
    ) then

    if p_action='complete' and t.phase='focus' then
      insert into focus_sessions
      values (
        t.run_id,u,t.subject,t.duration_s,t.started_at
      )
      on conflict do nothing;
    end if;

    if p_action='set' then
      t.phase := coalesce(p_phase,t.phase);
      t.subject := coalesce(p_subject,t.subject);
      t.duration_s := coalesce(p_duration,t.duration_s);
    end if;

    t.status := 'idle';
    t.run_id := null;
    t.started_at := null;
    t.paused_at := null;
    t.paused_s := 0;

  else
    return t;
  end if;

  t.version := t.version + 1;

  update timers
  set (
    status,phase,subject,duration_s,
    run_id,started_at,paused_at,paused_s,version
  ) = (
    t.status,t.phase,t.subject,t.duration_s,
    t.run_id,t.started_at,t.paused_at,t.paused_s,t.version
  )
  where user_id=u;

  return t;
end;
$$;

grant execute on function
timer_action(text,int,text,text,int)
to authenticated;
