-- Ya viene: pégalo completo en Supabase > SQL Editor > Run. Se puede correr varias veces.
-- No se guarda latitud, longitud ni identidad: solo a cuántos metros va el camión sobre la línea.
-- Contra el abuso se guarda por un rato una huella de la conexión, nunca la IP, y sin ligarla a ningún viaje.
-- Los viajes duran una hora cuando mucho, así que al actualizar se empieza de cero.
drop function if exists public.camiones();
drop function if exists public.compartir(uuid, int, real);
drop table if exists public.reportes;
drop table if exists public.viajes;
drop schema if exists privado cascade;
create table public.viajes (
  id uuid primary key,               -- lo inventa el teléfono en cada viaje; nunca se le muestra a nadie
  linea smallint not null check (linea between 1 and 4),
  sentido smallint not null check (sentido in (0, 1)),
  metros real not null check (metros between 0 and 60000),
  inicio timestamptz not null default now(),
  metros_inicio real not null,
  visto timestamptz not null default now(),
  -- Última vez que avanzó 100 m y dónde. Mientras avance_hora sea nula, el camión no se muestra.
  avance_metros real not null,
  avance_hora timestamptz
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

-- Fuera de "public" la API no lo alcanza.
create schema privado;
revoke all on schema privado from public;
create table privado.sal (valor text not null);
insert into privado.sal values (gen_random_uuid()::text || gen_random_uuid()::text);
create table privado.intentos (origen text not null, hora timestamptz not null default now());
create index on privado.intentos (origen, hora);
-- Cuándo pasó el último camión por cada tramo de 250 m. No dice cuál camión ni qué viaje.
create table privado.pasos (
  linea smallint, sentido smallint, tramo int, hora timestamptz not null,
  primary key (linea, sentido, tramo)
);
alter table privado.pasos enable row level security;
alter table privado.sal enable row level security;
alter table privado.intentos enable row level security;

-- Huella de quien llama. Cloudflare pone cf-connecting-ip y no deja falsificarlo; x-forwarded-for sí se puede.
create function privado.origen() returns text language plpgsql stable set search_path = '' as $$
declare ip inet;
begin
  ip := nullif(current_setting('request.headers', true), '')::json ->> 'cf-connecting-ip';
  if ip is null then return 'desconocido'; end if;
  if family(ip) = 6 then ip := network(set_masklen(ip, 64)); end if; -- una casa tiene un /64 entero
  return (select encode(sha256(convert_to(s.valor || ip::text, 'UTF8')), 'hex') from privado.sal s);
end $$;

create or replace function public.compartir(p_viaje uuid, p_linea int, p_sentido int, p_metros real)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.viajes;
  -- Largo de cada línea en metros, por sentido. Una prueba revisa que cuadre con src/lineas.json.
  largo int := (array[[18205, 18069], [13251, 13022], [14530, 14503], [32407, 31366]])[p_linea][p_sentido + 1];
  pasaron real;
  avanzo timestamptz;
  o text;
begin
  if largo is null or p_metros is null or not (p_metros between 0 and largo + 50) then
    raise exception 'Esa posición no existe en la línea';
  end if;
  select * into v from public.viajes where id = p_viaje for update;
  if not found then
    -- Las redes celulares juntan a mucha gente en una IP, por eso el tope es amplio.
    o := privado.origen();
    delete from privado.intentos where hora < now() - interval '10 minutes';
    if (select count(*) from privado.intentos i where i.origen = o) >= 40 then
      raise exception 'Demasiados viajes nuevos desde esta conexión. Intenta en unos minutos.';
    end if;
    insert into privado.intentos (origen) values (o);
    delete from public.viajes where visto < now() - interval '1 hour';
    insert into public.viajes (id, linea, sentido, metros, metros_inicio, avance_metros)
    values (p_viaje, p_linea, p_sentido, p_metros, p_metros, p_metros)
    on conflict (id) do nothing;
    return;
  end if;
  pasaron := extract(epoch from now() - v.visto);
  if pasaron < 2 then return; end if;
  if v.linea <> p_linea or v.sentido <> p_sentido then raise exception 'Un viaje no cambia de línea'; end if;
  -- 300 m de margen por el GPS más 20 m/s, igual que en la app. Tras un hueco sin señal el margen crece solo.
  if p_metros > v.metros + 300 + 20 * pasaron or p_metros < v.metros - 600 then
    raise exception 'Ese salto no es posible';
  end if;
  avanzo := case when p_metros >= v.avance_metros + 100 then now() else v.avance_hora end;
  update public.viajes set metros = p_metros, visto = now(), avance_hora = avanzo,
    avance_metros = case when p_metros >= v.avance_metros + 100 then p_metros else v.avance_metros end
  where id = p_viaje;
  if avanzo is not null then
    insert into privado.pasos (linea, sentido, tramo, hora)
    select p_linea, p_sentido, t, now()
    from generate_series(floor((case when v.avance_hora is null then v.metros_inicio else v.metros end) / 250)::int + (case when v.avance_hora is null then 0 else 1 end),
      floor(p_metros / 250)::int) t
    on conflict (linea, sentido, tramo) do update set hora = excluded.hora;
  end if;
end $$;

create or replace function public.reportar(p_viaje uuid, p_tipo text, p_valor int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.viajes where id = p_viaje and visto > now() - interval '5 minutes') then
    raise exception 'Solo opina quien va compartiendo';
  end if;
  if p_tipo = 'wifi' and p_valor > 1 then raise exception 'Respuesta no válida'; end if;
  insert into public.reportes (viaje, tipo, valor) values (p_viaje, p_tipo, p_valor)
  on conflict (viaje, tipo) do update set valor = excluded.valor, hora = now();
end $$;

create or replace function public.bajar(p_viaje uuid)
returns void language sql security definer set search_path = '' as $$
  delete from public.viajes where id = p_viaje;
$$;

-- Junta en un camión a quienes van en la misma línea y sentido a menos de 150 m uno de otro.
-- Solo cuenta a quien ya avanzó 100 m y lo sigue haciendo: así no salen camiones inventados de un
-- solo envío, ni quien se bajó sin avisar y se quedó junto a la ruta.
create or replace function public.camiones()
returns table (id text, linea int, sentido int, metros real, hace int, personas int, velocidad real, reportes jsonb)
language sql stable security definer set search_path = '' as $$
  with vivos as (
    select v.*, case when v.metros - lag(v.metros) over w <= 150 then 0 else 1 end as corte
    from public.viajes v where v.visto > now() - interval '90 seconds' and v.avance_hora > now() - interval '10 minutes'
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

-- Hace cuántos segundos pasó por ahí el último camión compartido; nulo si no se sabe o fue hace más de 6 horas.
create or replace function public.ultimo_paso(p_linea int, p_sentido int, p_metros real)
returns int language sql stable security definer set search_path = '' as $$
  select extract(epoch from now() - hora)::int from privado.pasos
  where linea = p_linea and sentido = p_sentido and tramo = floor(p_metros / 250)::int and hora > now() - interval '6 hours';
$$;

revoke execute on function public.compartir(uuid, int, int, real), public.reportar(uuid, text, int), public.bajar(uuid), public.camiones(), public.ultimo_paso(int, int, real) from public;
grant execute on function public.compartir(uuid, int, int, real), public.reportar(uuid, text, int), public.bajar(uuid), public.camiones(), public.ultimo_paso(int, int, real) to anon, authenticated;
