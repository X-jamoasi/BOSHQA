begin;

create sequence public.firm_store_code_number;
alter table public.stores add column legacy_code text unique;

create function public.next_firm_store_code()
returns text language sql volatile set search_path = '' as $$
  select 'BQ-0' || lpad(number, greatest(5, length(number)), '0')
  from (select nextval('public.firm_store_code_number'::regclass)::text as number) generated;
$$;

alter table public.stores alter column code set default public.next_firm_store_code();

update public.stores
set legacy_code = code, code = public.next_firm_store_code()
where code !~ '^BQ-[0-9]{6,}$';

alter table public.stores add constraint stores_public_code_format
  check (code ~ '^BQ-[0-9]{6,}$');

revoke all on function public.next_firm_store_code() from public, anon, authenticated;

create or replace function public.link_store_by_code(p_company uuid,p_code text) returns void
language plpgsql security definer set search_path='' as $$
declare v_store public.stores;
begin
  if public.company_role(p_company) is distinct from 'customer' then raise exception 'Ruxsat yo‘q'; end if;
  select * into v_store from public.stores where account_status='active' and (code=upper(trim(p_code)) or legacy_code=upper(trim(p_code))) for share;
  if not found then raise exception 'Bu ID bo‘yicha do‘kon topilmadi'; end if;
  if v_store.address is null then raise exception 'Do‘kon egasi avval profilini to‘ldirishi kerak'; end if;
  insert into public.company_store_links(company_id,store_id,linked_by) values(p_company,v_store.id,auth.uid())
  on conflict(company_id,store_id) do nothing;
  if not exists(select 1 from public.company_store_links where company_id=p_company and store_id=v_store.id and active) then
    raise exception 'Firma bu do‘kon bilan aloqani uzgan. Menejerga murojaat qiling.';
  end if;
  insert into public.customer_shops(company_id,created_by,name,legal_type,legal_name,phone,address,latitude,longitude,store_id)
  values(p_company,auth.uid(),v_store.name,v_store.legal_type,v_store.legal_name,v_store.phone,v_store.address,v_store.latitude,v_store.longitude,v_store.id)
  on conflict(company_id,created_by,store_id) where store_id is not null do nothing;
end
$$;
create or replace function public.platform_business_directory(p_kind text,p_query text,p_status text,p_offset integer)
returns table(id uuid,name text,details text,account_status text)
language sql stable security definer set search_path='' as $$
 select b.id,b.name,b.details,b.account_status
 from (
   select c.id,c.name,c.sector details,c.account_status, null::text code from public.companies c where p_kind='company'
   union all
   select s.id,s.name,concat_ws(' · ',s.code,a.region,a.locality),s.account_status,s.code from public.stores s
     left join public.store_areas a on a.id=s.area_id where p_kind='store'
 ) b
 where public.is_platform_admin() and (p_status is null or b.account_status=p_status)
   and (p_query is null or (b.id::text=p_query or b.code=upper(trim(p_query)) or strpos(lower(b.name),lower(p_query))>0))
 order by b.name,b.id limit 25 offset greatest(0,p_offset)
$$;

notify pgrst, 'reload schema';
commit;
