begin;
create table stopwatches(user_id uuid primary key references auth.users on delete cascade,
 subject text not null default 'DSA', run_id uuid, started_at timestamptz, paused_at timestamptz, paused_s numeric not null default 0);
alter table stopwatches enable row level security;
create policy own_watch on stopwatches for select using(auth.uid()=user_id);
create function stopwatch_action(p_action text,p_subject text default null) returns stopwatches language plpgsql security definer set search_path=public as $$
declare w stopwatches; u uuid:=auth.uid(); secs int;
begin
 if u is null then raise exception 'not signed in'; end if;
 insert into stopwatches(user_id) values(u) on conflict do nothing;
 select * into w from stopwatches where user_id=u for update;
 if p_action='start' and w.run_id is null then
  if exists(select 1 from timers where user_id=u and status<>'idle') then raise exception 'Reset the Pomodoro first'; end if;
  w.run_id:=gen_random_uuid(); w.started_at:=now(); w.paused_s:=0; w.subject:=coalesce(p_subject,w.subject);
 elsif p_action='pause' and w.run_id is not null and w.paused_at is null then w.paused_at:=now();
 elsif p_action='resume' and w.paused_at is not null then w.paused_s:=w.paused_s+extract(epoch from now()-w.paused_at); w.paused_at:=null;
 elsif p_action in('save','discard') and w.run_id is not null then
  secs:=least(43200,floor(extract(epoch from coalesce(w.paused_at,now())-w.started_at)-w.paused_s));
  if p_action='save' and secs>=60 then insert into focus_sessions values(w.run_id,u,w.subject,secs,w.started_at) on conflict do nothing; end if;
  w.run_id:=null; w.started_at:=null; w.paused_at:=null; w.paused_s:=0;
 end if;
 update stopwatches set (subject,run_id,started_at,paused_at,paused_s)=(w.subject,w.run_id,w.started_at,w.paused_at,w.paused_s) where user_id=u;
 return w;
end $$;
create function one_clock() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status='running' and old.status='idle' and exists(select 1 from stopwatches where user_id=new.user_id and run_id is not null) then raise exception 'Stop the stopwatch first'; end if;
 return new;
end $$;
create trigger one_clock before update on timers for each row execute function one_clock();
grant select on stopwatches to authenticated;
grant execute on function stopwatch_action(text,text) to authenticated;
alter publication supabase_realtime add table stopwatches;
commit;
