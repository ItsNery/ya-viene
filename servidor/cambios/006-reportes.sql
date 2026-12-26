-- Reportes desde la parada. Correr una vez, si tu servidor es anterior a la 0.5.0.
begin;
-- Reportes desde la parada. Se borran solos y no dicen quién los hizo: el id es al azar, uno por reporte.
create table privado.reportes_parada (
  id uuid primary key, linea smallint not null, sentido smallint not null, estacion text not null,
  tipo text not null check (tipo in ('acaba', 'paso', 'espera', 'cerrada', 'trafico')),
  sigue boolean not null, hora timestamptz not null default now()
);
alter table privado.reportes_parada enable row level security;
create or replace function public.reportar_parada(p_id uuid, p_linea int, p_sentido int, p_estacion text, p_tipo text, p_sigue boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare o text := 'parada ' || privado.origen();
begin
  if not exists (select 1 from privado.estaciones e where e.linea = p_linea and e.sentido = p_sentido and e.nombre = p_estacion) then
    raise exception 'Esa parada no existe';
  end if;
  delete from privado.intentos where hora < now() - interval '10 minutes';
  delete from privado.reportes_parada where hora < now() - interval '3 hours';
  -- Amplio, porque las redes celulares juntan a mucha gente en una IP.
  if (select count(*) from privado.intentos i where i.origen = o) >= 30 then
    raise exception 'Demasiados reportes desde esta conexión. Intenta en unos minutos.';
  end if;
  insert into privado.intentos (origen) values (o);
  insert into privado.reportes_parada as r (id, linea, sentido, estacion, tipo, sigue) values (p_id, p_linea, p_sentido, p_estacion, p_tipo, p_sigue)
  on conflict (id) do update set sigue = excluded.sigue, hora = now()
    where r.linea = excluded.linea and r.sentido = excluded.sentido and r.estacion = excluded.estacion and r.tipo = excluded.tipo;
end $$;
-- Los vigentes. Uno se quita cuando los "ya no" alcanzan a los "sigue igual".
create or replace function public.reportes_parada()
returns table (linea int, sentido int, estacion text, tipo text, personas int, hace int)
language sql stable security definer set search_path = '' as $$
  select r.linea::int, r.sentido::int, r.estacion, r.tipo, (count(*) filter (where r.sigue))::int,
    extract(epoch from now() - max(r.hora) filter (where r.sigue))::int
  from privado.reportes_parada r
  where r.hora > now() - case r.tipo when 'cerrada' then interval '2 hours' when 'trafico' then interval '1 hour' when 'acaba' then interval '15 minutes' else interval '20 minutes' end
  group by r.linea, r.sentido, r.estacion, r.tipo
  having count(*) filter (where r.sigue) > count(*) filter (where not r.sigue)
  order by 6;
$$;
revoke execute on function public.reportar_parada(uuid, int, int, text, text, boolean), public.reportes_parada() from public;
grant execute on function public.reportar_parada(uuid, int, int, text, text, boolean), public.reportes_parada() to anon, authenticated;
commit;
