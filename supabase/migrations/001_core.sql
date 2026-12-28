create table timers(
 user_id uuid primary key references auth.users on delete cascade,
 status text not null default 'idle' check(status in('idle','running','paused')),
 phase text not null default 'focus' check(phase in('focus','short','long')),
 subject text not null default 'DSA' check(length(subject)<=60),
 duration_s int not null default 1500 check(duration_s between 60 and 14400),
 run_id uuid, started_at timestamptz, paused_at timestamptz,
 paused_s numeric not null default 0, version int not null default 0);
create table focus_sessions(
 run_id uuid primary key, user_id uuid not null references auth.users on delete cascade,
 subject text not null, duration_s int not null,
 started_at timestamptz not null, completed_at timestamptz not null default now());
create index on focus_sessions(user_id,completed_at);
alter table timers enable row level security;
alter table focus_sessions enable row level security;
create policy own_timer on timers for select using(auth.uid()=user_id);
create policy own_sessions on focus_sessions for select using(auth.uid()=user_id);

create function server_now() returns timestamptz language sql as 'select now()';

create function timer_action(p_action text,p_version int,p_phase text default null,p_subject text default null,p_duration int default null)
returns timers language plpgsql security definer set search_path=public as $$
declare t timers; u uuid:=auth.uid();
begin
 if u is null then raise exception 'not signed in'; end if;
 insert into timers(user_id) values(u) on conflict do nothing;
 select * into t from timers where user_id=u for update;
 if t.version<>p_version then return t; end if; -- stale device: send current state
 if p_action='start' and t.status='idle' then
  t.status:='running'; t.run_id:=gen_random_uuid(); t.started_at:=now(); t.paused_s:=0;
 elsif p_action='pause' and t.status='running' then t.status:='paused'; t.paused_at:=now();
 elsif p_action='resume' and t.status='paused' then
  t.paused_s:=t.paused_s+extract(epoch from now()-t.paused_at); t.status:='running'; t.paused_at:=null;
 elsif p_action in('reset','set') or (p_action='complete' and t.status='running'
   and extract(epoch from now()-t.started_at)-t.paused_s>=t.duration_s) then
  if p_action='complete' and t.phase='focus' then
   insert into focus_sessions values(t.run_id,u,t.subject,t.duration_s,t.started_at) on conflict do nothing;
  end if;
  if p_action='set' then t.phase:=coalesce(p_phase,t.phase); t.subject:=coalesce(p_subject,t.subject); t.duration_s:=coalesce(p_duration,t.duration_s); end if;
  t.status:='idle'; t.run_id:=null; t.started_at:=null; t.paused_at:=null; t.paused_s:=0;
 else return t; end if;
 t.version:=t.version+1;
 update timers set (status,phase,subject,duration_s,run_id,started_at,paused_at,paused_s,version)
  =(t.status,t.phase,t.subject,t.duration_s,t.run_id,t.started_at,t.paused_at,t.paused_s,t.version) where user_id=u;
 return t;
end $$;
alter publication supabase_realtime add table timers, focus_sessions;
grant usage on schema public to authenticated;
grant select on timers, focus_sessions to authenticated;
grant execute on function server_now(), timer_action(text,int,text,text,int) to authenticated;
