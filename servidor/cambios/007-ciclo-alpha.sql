-- Ciclo Alpha-16 de Septiembre de la Línea 3, guardado como línea 6, y limpieza automática. Correr una vez, si tu servidor es anterior a la 0.5.0.
-- Las apps anteriores siguen igual: no muestran los camiones de la línea 6.
begin;
alter table public.viajes drop constraint viajes_linea_check, add constraint viajes_linea_check check (linea between 1 and 6);
insert into privado.estaciones
select (l->>0)::int, (l->>1)::int, e.n, e.x->>0, (e.x->>1)::real
from jsonb_array_elements('[[6,0,[["Alpha",20],["Prados Agua Azul",757],["C.C. Camacho Espíritu",1280],["16 de Septiembre",1622]]],[6,1,[["16 de Septiembre",60],["Prados Agua Azul",1022],["Alpha",1658]]]]'::jsonb) l, jsonb_array_elements(l->2) with ordinality e(x, n);
create or replace function public.compartir(p_viaje uuid, p_linea int, p_sentido int, p_metros real)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v public.viajes;
  -- Largo de cada línea en metros, por sentido. Una prueba revisa que cuadre con src/lineas.json.
  largo int := (array[[18205, 18069], [13251, 13022], [14530, 14503], [32407, 31366], [7488, 7496], [1707, 1659]])[p_linea][p_sentido + 1];
  pasaron real;
  avanzo timestamptz;
  cruce timestamptz;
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
  if avanzo is not null and v.avance_hora is null then
    -- Ya se ve que va en un camión: subió en la última estación que dejó atrás.
    perform privado.contar(p_linea, p_sentido, (select coalesce(max(e.estacion) filter (where e.metros <= v.metros_inicio + 100), 1)
      from privado.estaciones e where e.linea = p_linea and e.sentido = p_sentido), 1, 0);
  end if;
  if pasaron > 120 then v.cruce_tramo := null; end if; -- tras un hueco sin señal no se sabe a qué hora cruzó
  for t in coalesce(v.cruce_tramo, floor(greatest(v.metros, v.metros_inicio) / 250)::int) + 1 .. floor(p_metros / 250)::int loop
    cruce := v.visto + (now() - v.visto) * least(1, greatest(0, (t * 250 - v.metros) / nullif(p_metros - v.metros, 0)));
    if avanzo is not null and pasaron <= 120 then
      perform privado.sumar(p_linea, p_sentido, t - 1, v.cruce_hora, extract(epoch from cruce - v.cruce_hora)::real, null) where v.cruce_tramo = t - 1;
      perform privado.sumar(p_linea, p_sentido, t, cruce, null, (select extract(epoch from cruce - p.hora)::real from privado.pasos p
        where p.linea = p_linea and p.sentido = p_sentido and p.tramo = t));
    end if;
    v.cruce_tramo := t; v.cruce_hora := cruce;
  end loop;
  update public.viajes set cruce_tramo = case when pasaron > 120 then null else v.cruce_tramo end, cruce_hora = v.cruce_hora where id = p_viaje;
  if avanzo is not null then
    insert into privado.pasos (linea, sentido, tramo, hora)
    select p_linea, p_sentido, t, now()
    from generate_series(floor((case when v.avance_hora is null then v.metros_inicio else v.metros end) / 250)::int + (case when v.avance_hora is null then 0 else 1 end),
      floor(p_metros / 250)::int) t
    on conflict (linea, sentido, tramo) do update set hora = excluded.hora;
  end if;
end $$;
-- Borra lo vencido cada 5 minutos, aunque nadie abra la app: viajes que no alcanzaron a despedirse, huellas y reportes.
create or replace function privado.limpiar() returns void language sql set search_path = '' as $$
  delete from public.viajes where visto < now() - interval '1 hour';
  delete from privado.intentos where hora < now() - interval '10 minutes';
  delete from privado.reportes_parada where hora < now() - interval '3 hours';
$$;
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('ya-viene-limpiar', '*/5 * * * *', 'select privado.limpiar()');
  end if;
end $$;
commit;
