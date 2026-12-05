-- Run separately after the replacement gateway and MFA have passed staging verification.
begin;

do $$
begin
  if to_regprocedure('public.phase4_store_manage(uuid,uuid,text,jsonb)') is null then
    raise exception 'The replacement Store gateway must be installed before contract';
  end if;
end;
$$;

revoke execute on function
  public.phase3_store_admin_overview(),
  public.phase3_store_admin_product_save(uuid,jsonb),
  public.phase3_store_admin_variant_save(uuid,uuid,jsonb),
  public.phase3_store_admin_publish(uuid,boolean),
  public.phase3_store_admin_batch_receive(uuid,uuid,jsonb),
  public.phase3_store_admin_batch_adjust(uuid,integer,text),
  public.phase3_store_admin_batch_status(uuid,text),
  private.phase3_store_admin_overview(),
  private.phase3_store_admin_product_save(uuid,jsonb),
  private.phase3_store_admin_variant_save(uuid,uuid,jsonb),
  private.phase3_store_admin_publish(uuid,boolean),
  private.phase3_store_admin_batch_receive(uuid,uuid,jsonb),
  private.phase3_store_admin_batch_adjust(uuid,integer,text),
  private.phase3_store_admin_batch_status(uuid,text)
from public, anon, authenticated;

commit;
