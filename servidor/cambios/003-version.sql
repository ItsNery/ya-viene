-- La app pregunta si hay una versión nueva.
-- Última versión publicada. Al sacar una: update privado.version set numero = '0.5.0';
create table privado.version (unica boolean primary key default true check (unica), numero text not null check (numero ~ '^\d+\.\d+\.\d+$'));
insert into privado.version (numero) values ('0.4.1');
create or replace function public.version_app() returns text language sql stable security definer set search_path = '' as $$
  select numero from privado.version;
$$;
revoke execute on function public.version_app() from public;
grant execute on function public.version_app() to anon, authenticated;
