begin;
create table habits(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null default auth.uid() references auth.users on delete cascade,
 name text not null check(length(trim(name)) between 1 and 80),
 per_week int not null default 7 check(per_week between 1 and 7),
 created_at timestamptz not null default now(),
 unique(id,user_id));
create table habit_logs(
 habit_id uuid not null, user_id uuid not null default auth.uid(), day date not null,
 primary key(habit_id,day),
 foreign key(habit_id,user_id) references habits(id,user_id) on delete cascade);
alter table habits enable row level security;
alter table habit_logs enable row level security;
create policy own_habits on habits for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
create policy own_habit_logs on habit_logs for all using(auth.uid()=user_id) with check(auth.uid()=user_id);
grant select,insert,update,delete on habits,habit_logs to authenticated;
alter publication supabase_realtime add table habits,habit_logs;
commit;
