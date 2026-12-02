-- Minimal stand-in for Supabase's auth schema and roles, so migrations and RLS tests can run
-- against a plain PostgreSQL instance (CI or a laptop without Docker). Never run on Supabase.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
grant usage on schema auth to anon, authenticated;
grant usage on schema public to anon, authenticated;
create table auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  raw_user_meta_data jsonb,
  created_at timestamptz default now()
);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claims', true)::jsonb ->> 'sub', '')::uuid
$$;
grant execute on function auth.uid() to anon, authenticated;
-- Supabase grants table privileges to API roles by default; RLS is what restricts them.
alter default privileges in schema public grant all on tables to anon, authenticated;
