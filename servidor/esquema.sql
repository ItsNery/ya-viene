-- Ya viene: pégalo completo en Supabase > SQL Editor > Run. Se puede correr varias veces.
-- No se guarda latitud, longitud ni identidad: solo a cuántos metros va el camión sobre la línea.
-- Contra el abuso se guarda por un rato una huella de la conexión, nunca la IP, y sin ligarla a ningún viaje.
-- Ojo: borra todo, también los promedios. En un servidor en uso corre solo lo nuevo de servidor/cambios/.
drop function if exists public.camiones();
drop function if exists public.compartir(uuid, int, real);
drop table if exists public.reportes;
drop table if exists public.viajes;
drop schema if exists privado cascade;
create table public.viajes (
  id uuid primary key,               -- lo inventa el teléfono en cada viaje; nunca se le muestra a nadie
  linea smallint not null check (linea between 1 and 6), -- 5 y 6 son los servicios a Alpha de la Línea 3: Valsequillo-Alpha y el ciclo Alpha-16 de Septiembre
  sentido smallint not null check (sentido in (0, 1)),
  metros real not null check (metros between 0 and 60000),
  inicio timestamptz not null default now(),
  metros_inicio real not null,
  visto timestamptz not null default now(),
  -- Última vez que avanzó 100 m y dónde. Mientras avance_hora sea nula, el camión no se muestra.
  avance_metros real not null,
  avance_hora timestamptz,
  -- Último límite de tramo que cruzó y a qué hora, para medir cuánto tarda en el siguiente.
  cruce_tramo int,
  cruce_hora timestamptz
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

-- Promedios que se quedan. Aquí no hay viajes: cada fila suma lo de todos, por mes, tipo de día y hora de Puebla.
-- dia: 0 entre semana, 1 sábado, 2 domingo.
create table privado.tramos (
  mes date, linea smallint, sentido smallint, tramo int, dia smallint, hora smallint, -- tramos de 250 m
  pasadas int not null default 0, segundos real not null default 0,       -- cuánto se tarda en cruzarlo
  intervalos int not null default 0, entre real not null default 0,       -- cuánto pasó desde el camión anterior
  primary key (linea, sentido, tramo, dia, hora, mes)
);
-- Subidas y bajadas por separado, a propósito: no se sabe quién que subió aquí bajó allá.
create table privado.conteos (
  mes date, linea smallint, sentido smallint, estacion smallint, dia smallint, hora smallint,
  subidas int not null default 0, bajadas int not null default 0,
  primary key (linea, sentido, estacion, dia, hora, mes)
);
create table privado.estaciones (
  linea smallint, sentido smallint, estacion smallint, nombre text not null, metros real not null,
  primary key (linea, sentido, estacion)
);
alter table privado.tramos enable row level security;
alter table privado.conteos enable row level security;
alter table privado.estaciones enable row level security;
-- Sale de src/lineas.json; una prueba revisa que cuadre.
insert into privado.estaciones
select (l->>0)::int, (l->>1)::int, e.n, e.x->>0, (e.x->>1)::real
from jsonb_array_elements('[[1,0,[["Terminal Tlaxcalancingo",0],["Emiliano Zapata",703],["Casa de Ángeles",1185],["Carmen Serdán",1933],["Niño Poblano",2347],["Estrellas del Sur",3011],["Las Ánimas",4043],["25 Poniente",4509],["Matamoros",5058],["Juárez-Serdán",5977],["Hermanos Serdán",6470],["San Alejandro",6743],["Defensores de la República",7244],["18 Poniente",7492],["Pestalozzi",8003],["Santa Anita",8436],["Constitución",8879],["El Rayito",9208],["China Poblana",9464],["Los Lavaderos",9908],["Puente Zaragoza",10449],["Ignacio Zaragoza",10866],["Los Fuertes",11229],["Tecnológico",11626],["La Ciénega",12013],["La Rosa",12489],["18 de Noviembre",12957],["La Resurrección",13412],["Universidad Tecnológica",14055],["Rivera Anaya",14556],["Amalucan",15197],["Bosques",15514],["Galaxia",15957],["El Pilar",16423],["Mixatlac",16850],["Santa Mago",17273],["Chachapa",17820],["Terminal Chachapa",18203]]],
[1,1,[["Terminal Chachapa",0],["Chachapa",251],["Santa Mago",798],["Mixatlac",1220],["El Pilar",1647],["Galaxia",2113],["Bosques",2556],["Amalucan",2873],["Rivera Anaya",3511],["Universidad Tecnológica",4014],["La Resurrección",4657],["18 de Noviembre",5112],["La Rosa",5580],["La Ciénega",6054],["Tecnológico",6442],["Los Fuertes",6839],["Ignacio Zaragoza",7202],["Puente Zaragoza",7619],["Los Lavaderos",8160],["China Poblana",8604],["El Rayito",8860],["Constitución",9190],["Santa Anita",9633],["Pestalozzi",10067],["18 Poniente",10578],["Defensores de la República",10826],["San Alejandro",11323],["Hermanos Serdán",11597],["Juárez-Serdán",12097],["Matamoros",13015],["25 Poniente",13565],["Las Ánimas",14034],["Estrellas del Sur",15062],["Niño Poblano",15726],["Carmen Serdán",16138],["Casa de Ángeles",16889],["Emiliano Zapata",17369],["Terminal Tlaxcalancingo",18051]]],
[2,0,[["Diagonal Poniente",356],["Esperanza",796],["Museo del Ferrocarril",1385],["Mercado de Sabores",1951],["Paseo Bravo",2408],["Héroes de la Reforma",2738],["Santiago",3121],["Revolución",3439],["Espinosa Yglesias",3759],["Panteones",4009],["Alpha",4536],["Juan Pablo II",4890],["Niño Poblano",5296],["Río Atoyac",5780],["Zaragoza",6107],["Cúmulo de Virgo",6790],["Club de Golf",7103],["Tecamachalco",7474],["Torrecillas",8055],["Tarascos",8307],["Yucatán",9031],["San Bartolo",9466],["Periférico",9990],["C. C. Centro Sur",10277],["Olivos",10847],["Independencia",11334],["Pino Suárez",11726],["Azaleas",12146],["Tabachines",12533],["Terminal Margaritas",13194]]],
[2,1,[["Terminal Margaritas",0],["Tabachines",513],["Azaleas",900],["Pino Suárez",1323],["Independencia",1714],["Olivos",2201],["C. C. Centro Sur",2771],["Periférico",3058],["San Bartolo",3582],["Yucatán",4017],["Tarascos",4744],["Torrecillas",4996],["Tecamachalco",5576],["Club de Golf",5947],["Cúmulo de Virgo",6260],["IMSS",6750],["Río Atoyac",7256],["Niño Poblano",7740],["Juan Pablo II",8147],["Alpha",8501],["Panteones",9028],["Espinosa Yglesias",9278],["Revolución",9599],["Santiago",9917],["Héroes de la Reforma",10301],["Paseo Bravo",10630],["Mercado de Sabores",11087],["Museo del Ferrocarril",11653],["Nacozari",12145],["Diagonal Oriente",13021]]],
[3,0,[["Terminal Valsequillo",67],["La Fragua",806],["Arboledas",1442],["Xilotzingo",2067],["Las Torres",2586],["Biblioteca Central",2891],["C.U. BUAP",3406],["Margaritas",4489],["San Baltazar",4793],["Bomberos",5316],["Cristal",5966],["C.C. Camacho Espíritu",6424],["16 de Septiembre",6766],["Parque Juárez",7345],["Fiscalía",7969],["Niños Héroes",8221],["Clínica 2",8921],["Analco",9189],["San Francisco",9864],["Túnel 5 de Mayo",10505],["San Antonio",11323],["Santa María",11801],["China Poblana",12202],["Guadalupe Victoria",12729],["Unión",13209],["Hidalgo",13617],["Boulevard Norte",13921],["Terminal CAPU",14530]]],
[3,1,[["Terminal CAPU",11],["Boulevard Norte",614],["Hidalgo",910],["Unión",1318],["Guadalupe Victoria",1787],["China Poblana",2310],["Santa María",2714],["San Antonio",3192],["Túnel 5 de Mayo",4020],["San Francisco",4629],["Analco",5178],["Clínica 2",5560],["Niños Héroes",6136],["Fiscalía",6529],["Parque Juárez",7122],["16 de Septiembre",7682],["C.C. Camacho Espíritu",8174],["Cristal",8551],["Bomberos",9201],["San Baltazar",9724],["Margaritas",10028],["C.U. BUAP",11111],["Biblioteca Central",11626],["Las Torres",11932],["Xilotzingo",12450],["Arboledas",13074],["La Fragua",13714],["Terminal Valsequillo",14423]]],
[4,0,[["FINSA",3],["Av. San Lorenzo",707],["CFE San Lorenzo",1682],["Puerta 7",2267],["Parque FINSA",2691],["Sanctórum",2924],["Puerta 3",3962],["Puerta 5",4729],["Autopista",5750],["Cuautlancingo",9795],["Huejotzingo",12155],["Forjadores",13946],["Recta a Cholula",16518],["Camino Real",17882],["Atlixco",20175],["Ciudad Judicial",21692],["Atlixcáyotl",22953],["Carmelitas",24954],["Hospital de la Mujer",26601],["16 de Septiembre",27481],["Héroes",29214],["Villas Periférico",30961],["24 Sur",31418],["Valsequillo",32389]]],
[4,1,[["Valsequillo",38],["24 Sur",765],["Villas Periférico",1275],["Héroes",3037],["16 de Septiembre",4509],["Hospital de la Mujer",5634],["Carmelitas",7315],["Atlixcáyotl",9321],["Ciudad Judicial",10433],["Atlixco",12094],["Camino Real",14660],["Recta a Cholula",15811],["Explanada",17138],["Forjadores",18136],["Huejotzingo",20136],["Cuautlancingo",22307],["Autopista",25315],["Puerta 5",26323],["Puerta 3",27220],["Sanctórum",28246],["Parque FINSA",28591],["Puerta 7",28954],["CFE San Lorenzo",29491],["Av. San Lorenzo",30578],["FINSA",31366]]],[5,0,[["Terminal Valsequillo",67],["La Fragua",806],["Arboledas",1442],["Xilotzingo",2067],["Las Torres",2586],["Biblioteca Central",2891],["C.U. BUAP",3406],["Margaritas",4488],["San Baltazar",4793],["Bomberos",5315],["Cristal",5966],["Prados Agua Azul",6816],["Alpha",7484]]],[5,1,[["Alpha",65],["Prados Agua Azul",694],["Cristal",1544],["Bomberos",2195],["San Baltazar",2717],["Margaritas",3021],["C.U. BUAP",4104],["Biblioteca Central",4619],["Las Torres",4924],["Xilotzingo",5443],["Arboledas",6067],["La Fragua",6707],["Terminal Valsequillo",7416]]],
[6,0,[["Alpha",20],["Prados Agua Azul",757],["C.C. Camacho Espíritu",1280],["16 de Septiembre",1622]]],[6,1,[["16 de Septiembre",60],["Prados Agua Azul",1022],["Alpha",1658]]]]'::jsonb) l, jsonb_array_elements(l->2) with ordinality e(x, n);

create function privado.contar(p_linea int, p_sentido int, p_estacion int, p_sube int, p_baja int)
returns void language sql set search_path = '' as $$
  insert into privado.conteos as c (mes, linea, sentido, estacion, dia, hora, subidas, bajadas)
  select date_trunc('month', h)::date, p_linea, p_sentido, p_estacion,
    case extract(isodow from h) when 6 then 1 when 7 then 2 else 0 end, extract(hour from h), p_sube, p_baja
  from (select now() at time zone 'America/Mexico_City' as h) x where p_estacion is not null
  on conflict (linea, sentido, estacion, dia, hora, mes) do update set subidas = c.subidas + excluded.subidas, bajadas = c.bajadas + excluded.bajadas;
$$;

-- Suma el paso de un camión por un tramo. Lo que no parezca de un camión no se suma.
create function privado.sumar(p_linea int, p_sentido int, p_tramo int, p_cuando timestamptz, p_segundos real, p_entre real)
returns void language sql set search_path = '' as $$
  insert into privado.tramos as t (mes, linea, sentido, tramo, dia, hora, pasadas, segundos, intervalos, entre)
  select date_trunc('month', h)::date, p_linea, p_sentido, p_tramo,
    case extract(isodow from h) when 6 then 1 when 7 then 2 else 0 end, extract(hour from h),
    (a is not null)::int, coalesce(a, 0), (b is not null)::int, coalesce(b, 0)
  from (select p_cuando at time zone 'America/Mexico_City' as h,
    case when p_segundos between 12 and 1200 then p_segundos end as a,
    case when p_entre between 120 and 7200 then p_entre end as b) x -- menos de 2 min es gente del mismo camión
  where a is not null or b is not null
  on conflict (linea, sentido, tramo, dia, hora, mes) do update set pasadas = t.pasadas + excluded.pasadas,
    segundos = t.segundos + excluded.segundos, intervalos = t.intervalos + excluded.intervalos, entre = t.entre + excluded.entre;
$$;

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

create or replace function public.reportar(p_viaje uuid, p_tipo text, p_valor int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.viajes where id = p_viaje and visto > now() - interval '5 minutes') then
    raise exception 'Solo opina quien va compartiendo';
  end if;
  insert into public.reportes (viaje, tipo, valor) values (p_viaje, p_tipo, p_valor)
  on conflict (viaje, tipo) do update set valor = excluded.valor, hora = now();
end $$;

create or replace function public.bajar(p_viaje uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.viajes;
begin
  delete from public.viajes where id = p_viaje returning * into v;
  if v.avance_hora is not null then
    perform privado.contar(v.linea, v.sentido, (select e.estacion from privado.estaciones e
      where e.linea = v.linea and e.sentido = v.sentido order by abs(e.metros - v.metros) limit 1), 0, 1);
  end if;
end $$;

-- Segundos que tarda un camión en cada tramo de 250 m a esta hora. Solo tramos con 3 pasadas o más;
-- si a esta hora no las hay, usa el promedio de cualquier hora. La app rellena lo que falte.
create or replace function public.tiempos()
returns table (linea int, sentido int, tramo int, segundos real)
language sql stable security definer set search_path = '' as $$
  with ahora as (
    select case extract(isodow from h) when 6 then 1 when 7 then 2 else 0 end as dia, extract(hour from h)::int as hora
    from (select now() at time zone 'America/Mexico_City' as h) x
  ), suma as (
    select t.linea, t.sentido, t.tramo, sum(t.pasadas) as n, sum(t.segundos) as s,
      sum(t.pasadas) filter (where t.dia = a.dia and abs(t.hora - a.hora) <= 1) as n1,
      sum(t.segundos) filter (where t.dia = a.dia and abs(t.hora - a.hora) <= 1) as s1
    from privado.tramos t, ahora a where t.mes > now() - interval '6 months' group by 1, 2, 3
  )
  select linea, sentido, tramo, (case when n1 >= 3 then s1 / n1 else s / n end)::real from suma where n >= 3;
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

-- Última versión publicada. Al sacar una: update privado.version set numero = '0.5.0';
create table privado.version (unica boolean primary key default true check (unica), numero text not null check (numero ~ '^\d+\.\d+\.\d+$'));
insert into privado.version (numero) values ('0.4.1');
create or replace function public.version_app() returns text language sql stable security definer set search_path = '' as $$
  select numero from privado.version;
$$;

revoke execute on function public.compartir(uuid, int, int, real), public.reportar(uuid, text, int), public.bajar(uuid), public.camiones(), public.ultimo_paso(int, int, real), public.tiempos(), public.version_app() from public;
grant execute on function public.compartir(uuid, int, int, real), public.reportar(uuid, text, int), public.bajar(uuid), public.camiones(), public.ultimo_paso(int, int, real), public.tiempos(), public.version_app() to anon, authenticated;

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
