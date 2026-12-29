-- La fecha del ciclo Alpha-16 de Septiembre la dice el servidor: se mueve o se cancela sin publicar otra versión. Correr antes de publicar la 0.6.
-- Para ponerla: update privado.version set ciclo_desde = '2027-01-15 00:00 America/Mexico_City';
-- Para quitarla: update privado.version set ciclo_desde = null;
alter table privado.version add column ciclo_desde timestamptz;
create or replace function public.ciclo_app() returns bigint language sql stable security definer set search_path = '' as $$
  select (extract(epoch from ciclo_desde) * 1000)::bigint from privado.version;
$$;
revoke execute on function public.ciclo_app() from public;
grant execute on function public.ciclo_app() to anon, authenticated;
