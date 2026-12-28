begin;
drop policy if exists delete_own_sessions on focus_sessions;
create policy delete_own_sessions on focus_sessions for delete using(auth.uid()=user_id);
grant delete on focus_sessions to authenticated;
commit;
