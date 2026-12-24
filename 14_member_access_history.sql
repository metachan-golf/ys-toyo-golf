-- v1.19.1: run once in Supabase SQL Editor (safe to rerun).
-- Existing member activity data/functions remain unchanged.
begin;
create table if not exists public.golf_member_access_history (
 id bigint generated always as identity primary key,
 member_id uuid not null references public.members(id) on delete cascade,
 accessed_at timestamptz not null default clock_timestamp(),
 page text not null check (page in ('schedule','overview','admin','activity')),
 device text not null check (device in ('Android','iPhone/iPad','PC','その他'))
);
create index if not exists golf_member_access_history_time_idx on public.golf_member_access_history (accessed_at desc,id desc);
alter table public.golf_member_access_history enable row level security;
revoke all on table public.golf_member_access_history from public, anon, authenticated;

create or replace function public.record_member_access_history(p_device text,p_page text)
returns void language plpgsql security definer set search_path = '' as $$
declare v_uid uuid := auth.uid();
begin
 if v_uid is null or public.golf_password_status() is distinct from 'ok'
    or not exists (select 1 from public.members m where m.id=v_uid) then
   raise exception '会員認証が必要です' using errcode='42501';
 end if;
 if p_page is null or p_page not in ('schedule','overview','admin','activity') then
   raise exception '不正なページです' using errcode='22023';
 end if;
 if p_page in ('admin','activity') and not exists (select 1 from public.members m where m.id=v_uid and m.admin is true) then
   raise exception '管理者専用です' using errcode='42501';
 end if;
 insert into public.golf_member_access_history(member_id,page,device)
 values(v_uid,p_page,case when p_device in ('Android','iPhone/iPad','PC') then p_device else 'その他' end);
end;
$$;
revoke all on function public.record_member_access_history(text,text) from public, anon, authenticated;
grant execute on function public.record_member_access_history(text,text) to authenticated;

create or replace function public.get_member_access_history()
returns table(member_id uuid,member_name text,accessed_at timestamptz,page text,device text)
language plpgsql security definer set search_path = '' as $$
begin
 if auth.uid() is null or public.golf_password_status() is distinct from 'ok'
    or not exists (select 1 from public.members m where m.id=auth.uid() and m.admin is true) then
   raise exception '管理者専用です' using errcode='42501';
 end if;
 return query select h.member_id,m.name::text,h.accessed_at,h.page,h.device
 from public.golf_member_access_history h join public.members m on m.id=h.member_id
 order by h.accessed_at desc,h.id desc limit 200;
end;
$$;
revoke all on function public.get_member_access_history() from public, anon, authenticated;
grant execute on function public.get_member_access_history() to authenticated;
commit;
