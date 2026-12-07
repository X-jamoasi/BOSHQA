begin;

create function public.nearby_workspace_owner(p_code text)
returns uuid language sql stable security definer set search_path = '' as $$
  select id from auth.users where raw_app_meta_data->>'nearby_shop_code' = p_code
    and raw_app_meta_data->>'boshqa_kind' = 'store';
$$;

create function public.sync_nearby_store(
  p_owner uuid, p_code text, p_name text, p_address text, p_district text,
  p_latitude numeric, p_longitude numeric
) returns uuid language plpgsql security definer set search_path = '' as $$
declare target_area integer; target_store uuid;
begin
  if public.nearby_workspace_owner(p_code) is distinct from p_owner then
    raise exception 'Owner mismatch';
  end if;
  select id into strict target_area from public.store_areas
    where region = 'Jizzax viloyati' and translate(locality, '‘’', '''''') = translate(p_district, '‘’', '''''');
  insert into public.stores(owner_id, code, name, address, area_id, latitude, longitude)
    values (p_owner, p_code, p_name, p_address, target_area, p_latitude, p_longitude)
  on conflict(owner_id) do update set name=excluded.name, address=excluded.address,
    area_id=excluded.area_id, latitude=excluded.latitude, longitude=excluded.longitude
  where public.stores.code = excluded.code
  returning id into target_store;
  if target_store is null then raise exception 'Store mismatch'; end if;
  return target_store;
end;
$$;

revoke all on function public.nearby_workspace_owner(text),
  public.sync_nearby_store(uuid,text,text,text,text,numeric,numeric) from public, anon, authenticated;
grant execute on function public.nearby_workspace_owner(text),
  public.sync_nearby_store(uuid,text,text,text,text,numeric,numeric) to service_role;
notify pgrst, 'reload schema';

commit;
