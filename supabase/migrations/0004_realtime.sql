-- 0004_realtime.sql
-- Add ledger tables to the Supabase Realtime publication for live group sync.
-- Uses a guarded DO block so migrations are safe on databases where the
-- supabase_realtime publication is missing or tables are already added.

do $$
declare
  v_table text;
  v_tables text[] := array[
    'groups',
    'group_members',
    'expenses',
    'expense_splits',
    'settlements'
  ];
begin
  if not exists (
    select 1 from pg_publication where pubname = 'supabase_realtime'
  ) then
    create publication supabase_realtime;
  end if;

  foreach v_table in array v_tables loop
    if to_regclass(format('public.%I', v_table)) is not null
       and not exists (
         select 1
         from pg_publication_tables pt
         where pt.pubname = 'supabase_realtime'
           and pt.schemaname = 'public'
           and pt.tablename = v_table
       ) then
      execute format('alter publication supabase_realtime add table public.%I', v_table);
    end if;
  end loop;
end;
$$;
