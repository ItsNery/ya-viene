-- Ya viene: pégalo completo en Supabase > SQL Editor > Run. Se puede correr varias veces.
-- No se guarda latitud, longitud ni identidad: solo a cuántos metros va el camión sobre la línea.
-- Los viajes duran una hora cuando mucho, así que al actualizar se empieza de cero.
drop function if exists public.camiones();
drop function if exists public.compartir(uuid, int, real);
drop table if exists public.reportes;
drop table if exists public.viajes;
create table public.viajes (
  id uuid primary key,               -- lo inventa el teléfono en cada viaje; nunca se le muestra a nadie
  linea smallint not null check (linea between 1 and 4),
  sentido smallint not null check (sentido in (0, 1)),
  metros real not null check (metros between 0 and 60000),
  inicio timestamptz not null default now(),
  metros_inicio real not null,
  visto timestamptz not null default now()
);
create table public.reportes (
  viaje uuid not null references public.viajes on delete cascade,
  tipo text not null check (tipo in ('lleno', 'clima', 'wifi')),
  valor smallint not null check (valor between 0 and 2),
  hora timestamptz not null default now(),
  primary key (viaje, tipo)
);
-- Sin políticas: nadie lee ni escribe las tablas directo, solo por las funciones de abajo.
alter table public.viajes enable row level security;
alter table public.reportes enable row level security;

create or replace function public.compartir(p_viaje uuid, p_linea int, p_sentido int, p_metros real)
returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.viajes (id, linea, sentido, metros, metros_inicio)
  values (p_viaje, p_linea, p_sentido, p_metros, p_metros)
  on conflict (id) do update set metros = excluded.metros, visto = now();
  delete from public.viajes where visto < now() - interval '1 hour';
end $$;

create or replace function public.reportar(p_viaje uuid, p_tipo text, p_valor int)
returns void language sql security definer set search_path = '' as $$
  insert into public.reportes (viaje, tipo, valor) values (p_viaje, p_tipo, p_valor)
  on conflict (viaje, tipo) do update set valor = excluded.valor, hora = now();
$$;

create or replace function public.bajar(p_viaje uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.viajes where id = p_viaje;
$$;

-- Junta en un camión a quienes van en la misma línea y sentido a menos de 150 m uno de otro.
create or replace function public.camiones()
returns table (id text, linea int, sentido int, metros real, hace int, personas int, velocidad real, reportes jsonb)
language sql stable security definer set search_path = '' as $$
  with vivos as (
    select v.*, case when v.metros - lag(v.metros) over w <= 150 then 0 else 1 end as corte
    from public.viajes v where v.visto > now() - interval '90 seconds'
    window w as (partition by v.linea, v.sentido order by v.metros)
  ), grupos as (
    select x.*, sum(x.corte) over (partition by x.linea, x.sentido order by x.metros, x.id) as g from vivos x
  ), ultimos as (
    select distinct on (g.linea, g.sentido, g.g, r.tipo) g.linea, g.sentido, g.g, r.tipo, r.valor, r.hora
    from grupos g join public.reportes r on r.viaje = g.id
    where r.hora > now() - case r.tipo when 'lleno' then interval '10 minutes'
      when 'clima' then interval '30 minutes' else interval '1 day' end
    order by g.linea, g.sentido, g.g, r.tipo, r.hora desc
  )
  select left(md5((array_agg(g.id order by g.inicio, g.id))[1]::text), 8),
    g.linea::int, g.sentido::int,
    (array_agg(g.metros order by g.visto desc))[1],
    extract(epoch from now() - max(g.visto))::int,
    count(*)::int,
    -- m/s promedio; nulo hasta tener 3 minutos de viaje
    avg(abs(g.metros - g.metros_inicio) / nullif(extract(epoch from g.visto - g.inicio), 0))
      filter (where g.visto - g.inicio > interval '3 minutes')::real,
    coalesce((select jsonb_object_agg(u.tipo, jsonb_build_object('valor', u.valor,
      'hace', extract(epoch from now() - u.hora)::int))
      from ultimos u where u.linea = g.linea and u.sentido = g.sentido and u.g = g.g), '{}'::jsonb)
  from grupos g group by g.linea, g.sentido, g.g;
$$;

revoke execute on function public.compartir(uuid, int, int, real), public.reportar(uuid, text, int), public.bajar(uuid), public.camiones() from public;
grant execute on function public.compartir(uuid, int, int, real), public.reportar(uuid, text, int), public.bajar(uuid), public.camiones() to anon, authenticated;
