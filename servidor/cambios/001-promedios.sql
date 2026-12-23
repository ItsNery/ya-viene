-- Para un servidor de la 0.3.0 que ya está en uso. No borra nada.
begin;
alter table public.viajes add column cruce_tramo int, add column cruce_hora timestamptz;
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
[2,0,[["Diagonal Oriente",17],["Diagonal Poniente",356],["Esperanza",796],["Museo del Ferrocarril",1385],["Mercado de Sabores",1951],["Paseo Bravo",2408],["Héroes de la Reforma",2738],["Santiago",3121],["Revolución",3439],["Espinosa Yglesias",3759],["Panteones",4009],["Alpha",4536],["Juan Pablo II",4890],["Niño Poblano",5296],["Río Atoyac",5780],["Zaragoza",6107],["IMSS",6319],["Cúmulo de Virgo",6790],["Club de Golf",7103],["Tecamachalco",7474],["Torrecillas",8055],["Tarascos",8307],["Yucatán",9031],["San Bartolo",9466],["Periférico",9990],["C. C. Centro Sur",10277],["Olivos",10847],["Independencia",11334],["Pino Suárez",11726],["Azaleas",12146],["Tabachines",12533],["Terminal Margaritas",13194]]],
[2,1,[["Terminal Margaritas",0],["Tabachines",513],["Azaleas",900],["Pino Suárez",1323],["Independencia",1714],["Olivos",2201],["C. C. Centro Sur",2771],["Periférico",3058],["San Bartolo",3582],["Yucatán",4017],["Tarascos",4744],["Torrecillas",4996],["Tecamachalco",5576],["Club de Golf",5947],["Cúmulo de Virgo",6260],["IMSS",6750],["Zaragoza",6934],["Río Atoyac",7256],["Niño Poblano",7740],["Juan Pablo II",8147],["Alpha",8501],["Panteones",9028],["Espinosa Yglesias",9278],["Revolución",9599],["Santiago",9917],["Héroes de la Reforma",10301],["Paseo Bravo",10630],["Mercado de Sabores",11087],["Museo del Ferrocarril",11653],["Nacozari",12145],["Diagonal Oriente",13021]]],
[3,0,[["Terminal Valsequillo",67],["La Fragua",806],["Arboledas",1442],["Xilotzingo",2067],["Las Torres",2586],["Biblioteca Central",2891],["C.U. BUAP",3406],["Margaritas",4489],["San Baltazar",4793],["Bomberos",5316],["Cristal",5966],["C.C. Camacho Espíritu",6424],["16 de Septiembre",6766],["Parque Juárez",7345],["Fiscalía",7969],["Niños Héroes",8221],["Clínica 2",8921],["Analco",9189],["San Francisco",9864],["Túnel 5 de Mayo",10505],["San Antonio",11323],["Santa María",11801],["China Poblana",12202],["Guadalupe Victoria",12729],["Unión",13209],["Hidalgo",13617],["Boulevard Norte",13921],["Terminal CAPU",14530]]],
[3,1,[["Terminal CAPU",11],["Boulevard Norte",614],["Hidalgo",910],["Unión",1318],["Guadalupe Victoria",1787],["China Poblana",2310],["Santa María",2714],["San Antonio",3192],["Túnel 5 de Mayo",4020],["San Francisco",4629],["Analco",5178],["Clínica 2",5560],["Niños Héroes",6136],["Fiscalía",6529],["Parque Juárez",7122],["16 de Septiembre",7682],["C.C. Camacho Espíritu",8174],["Cristal",8551],["Bomberos",9201],["San Baltazar",9724],["Margaritas",10028],["C.U. BUAP",11111],["Biblioteca Central",11626],["Las Torres",11932],["Xilotzingo",12450],["Arboledas",13074],["La Fragua",13714],["Terminal Valsequillo",14423]]],
[4,0,[["FINSA",3],["Av. San Lorenzo",707],["CFE San Lorenzo",1682],["Puerta 7",2267],["Parque FINSA",2691],["Sanctórum",2924],["Puerta 3",3962],["Puerta 5",4729],["Autopista",5750],["Cuautlancingo",9795],["Huejotzingo",12155],["Forjadores",13946],["Explanada",15220],["Recta a Cholula",16518],["Camino Real",17882],["Atlixco",20175],["Ciudad Judicial",21692],["Atlixcáyotl",22953],["Carmelitas",24954],["Hospital de la Mujer",26601],["16 de Septiembre",27481],["Héroes",29214],["Villas Periférico",30961],["24 Sur",31418],["Valsequillo",32389]]],
[4,1,[["Valsequillo",38],["24 Sur",765],["Villas Periférico",1275],["Héroes",3037],["16 de Septiembre",4509],["Hospital de la Mujer",5634],["Carmelitas",7315],["Atlixcáyotl",9321],["Ciudad Judicial",10433],["Atlixco",12094],["Camino Real",14660],["Recta a Cholula",15811],["Explanada",17138],["Forjadores",18136],["Huejotzingo",20136],["Cuautlancingo",22307],["Autopista",25315],["Puerta 5",26323],["Puerta 3",27220],["Sanctórum",28246],["Parque FINSA",28591],["Puerta 7",28954],["CFE San Lorenzo",29491],["Av. San Lorenzo",30578],["FINSA",31366]]]]'::jsonb) l, jsonb_array_elements(l->2) with ordinality e(x, n);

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
  largo int := (array[[18205, 18069], [13251, 13022], [14530, 14503], [32407, 31366]])[p_linea][p_sentido + 1];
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

revoke execute on function public.tiempos() from public;
grant execute on function public.tiempos() to anon, authenticated;
notify pgrst, 'reload schema';
commit;
