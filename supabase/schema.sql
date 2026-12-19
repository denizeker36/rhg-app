create table public.docs(col text not null, id text not null, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now(), primary key(col,id));
create table public.fin(id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz not null default now());
alter table public.docs enable row level security;
alter table public.fin enable row level security;

create or replace function public.is_staff() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.docs where col='staff' and data->>'uid' = (select auth.uid())::text)
$$;
create or replace function public.is_chef() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.docs where col='staff' and data->>'uid' = (select auth.uid())::text and data->>'role'='chef')
$$;
revoke execute on function public.is_staff() from anon;
revoke execute on function public.is_chef() from anon;

create policy docs_read on public.docs for select to authenticated using ((select public.is_staff()));
create policy docs_ins on public.docs for insert to authenticated with check ((select public.is_chef()) or ((select public.is_staff()) and col in ('jobs','items','keys','defects','pays')));
create policy docs_upd on public.docs for update to authenticated using ((select public.is_chef()) or ((select public.is_staff()) and col in ('jobs','items','keys','defects','pays'))) with check ((select public.is_chef()) or ((select public.is_staff()) and col in ('jobs','items','keys','defects','pays')));
create policy docs_del on public.docs for delete to authenticated using ((select public.is_chef()));
create policy fin_all on public.fin for all to authenticated using ((select public.is_chef())) with check ((select public.is_chef()));

create or replace function public.jsonb_deep_merge(a jsonb, b jsonb) returns jsonb language plpgsql immutable set search_path='' as $$
declare k text; r jsonb;
begin
  if a is null or jsonb_typeof(a)<>'object' or jsonb_typeof(b)<>'object' then return b; end if;
  r := a;
  for k in select jsonb_object_keys(b) loop
    if jsonb_typeof(r->k)='object' and jsonb_typeof(b->k)='object' then r := jsonb_set(r, array[k], public.jsonb_deep_merge(r->k, b->k));
    else r := jsonb_set(r, array[k], b->k, true); end if;
  end loop;
  return r;
end $$;

create or replace function public.doc_merge(p_col text, p_id text, p_patch jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare r jsonb;
begin
  if p_col='fin' then
    update public.fin set data=public.jsonb_deep_merge(data,p_patch), updated_at=now() where id=p_id returning data into r;
  else
    update public.docs set data=public.jsonb_deep_merge(data,p_patch), updated_at=now() where col=p_col and id=p_id returning data into r;
  end if;
  if r is null then raise exception 'not found or not allowed'; end if;
  return r;
end $$;
revoke execute on function public.doc_merge(text,text,jsonb) from anon;

alter publication supabase_realtime add table public.docs, public.fin;

insert into storage.buckets(id,name,public,file_size_limit) values('files','files',false,33554432) on conflict do nothing;
create policy files_read on storage.objects for select to authenticated using (bucket_id='files' and (select public.is_staff()) and (name not like 'c/%' or (select public.is_chef())));
create policy files_ins on storage.objects for insert to authenticated with check (bucket_id='files' and (select public.is_staff()) and (name not like 'c/%' or (select public.is_chef())));
create policy files_del on storage.objects for delete to authenticated using (bucket_id='files' and (select public.is_chef()));

-- Push-Benachrichtigungen (nur Edge Function "notify" mit Service-Role greift zu)
create table if not exists public.push_subs(endpoint text primary key, uid uuid not null, sub jsonb not null, created_at timestamptz not null default now());
create table if not exists public.push_cfg(id int primary key, pub text not null, priv text not null);
alter table public.push_subs enable row level security;
alter table public.push_cfg enable row level security;
create table if not exists public.push_prefs(uid uuid primary key, prefs jsonb not null default '{}'::jsonb);
alter table public.push_prefs enable row level security;
