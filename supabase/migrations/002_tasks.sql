begin;
create table tasks(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 title text not null check(length(trim(title)) between 1 and 200),
 description text not null default '',
 subject text not null default 'Other',
 due_date date,
 priority text not null default 'medium' check(priority in('low','medium','high')),
 status text not null default 'todo' check(status in('todo','doing','done')),
 version int not null default 0,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now());
create index on tasks(user_id,due_date);
alter table tasks enable row level security;
create policy own_tasks on tasks for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
create function bump_task() returns trigger language plpgsql as $$
begin new.version:=old.version+1; new.updated_at:=now(); return new; end $$;
create trigger bump before update on tasks for each row execute function bump_task();
grant select,insert,update,delete on tasks to authenticated;
alter publication supabase_realtime add table tasks;
commit;
