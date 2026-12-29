-- Ya viene: pégalo completo en Supabase > SQL Editor > Run. Se puede correr varias veces.
-- No se guarda latitud, longitud ni identidad: solo a cuántos metros va el camión sobre la línea.
-- Contra el abuso se guarda por un rato una huella de la conexión, nunca la IP, y sin ligarla a ningún viaje.
-- Ojo: borra todo, también los promedios. En un servidor en uso corre solo lo nuevo de servidor/cambios/.
drop function if exists public.camiones();
drop function if exists public.camiones(boolean);
drop function if exists public.compartir(uuid, int, real);
drop table if exists public.reportes;
drop table if exists public.viajes;
drop schema if exists privado cascade;
create table public.viajes (
  id uuid primary key,               -- lo inventa el teléfono en cada viaje; nunca se le muestra a nadie
  linea smallint not null, -- 5 y 6 son los servicios a Alpha de la Línea 3: Valsequillo-Alpha y el ciclo Alpha-16 de Septiembre; de 1000 en adelante, alimentadoras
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

-- Alimentadoras: [línea, sentido, largo, metros de cada parada]. Sale de scripts/alimentadoras.py --sql; una prueba revisa que cuadre. El nombre de cada parada está en src/alimentadoras.json.
create table privado.alimentadoras (linea smallint, sentido smallint, largo int not null, primary key (linea, sentido));
alter table privado.alimentadoras enable row level security;
with d as (select x from jsonb_array_elements('[[1010,0,10396,[0,593,859,1304,1760,2042,2338,2817,3181,3661,4297,4520,4924,5375,5958,6248,6711,8278,8719,9114,9329,9491,9870,10055]],
[1010,1,10242,[2,303,515,887,1054,1255,1621,2071,2997,3684,4133,4382,5009,5463,5905,6065,6623,6992,7653,7884,8230,8449,8893,9397,9614,10242]],
[1020,0,9089,[0,588,854,1298,1753,2037,2333,2811,3296,3920,4466,4867,5182,5572,6019,7620,7769,8130,8601,9083]],
[1020,1,9089,[19,452,502,983,1347,1491,3071,3519,3924,4230,4567,4660,5159,5828,6496,6726,7071,7290,7734,8240,8457,9084]],
[1030,0,7112,[0,585,852,1295,1750,2033,2329,2807,3171,3651,4287,4510,4786,5143,5464,5751,6165,6628,6946,7084]],
[1030,1,7894,[187,472,921,985,1366,1669,2010,2326,2608,3000,3558,3718,4275,4644,5305,5535,5880,6099,6543,7048,7265,7891]],
[1040,0,6898,[0,589,893,1105,1322,1531,1738,1933,2002,2362,2526,2758,3015,3329,3655,4023,4302,4629,5018,5358,5675,6054,6286,6438,6799,6896]],
[1040,1,6107,[0,116,452,622,854,1274,1484,1839,2187,2481,2755,2992,3130,3527,3598,3765,3958,4203,4476,4660,5263,5480,6107]],
[1060,0,23049,[9,260,995,1162,1440,1637,1836,2205,2425,2535,2832,3189,3494,3732,3914,4097,4239,4520,4831,4923,5473,6540,6703,6906,7104,7252,7425,7568,7930,8173,8442,8657,8841,9208,9346,9723,9902,10154,10468,10762,10973,11084,11446,11632,11860,12546,13147,13392,13781,14479,14912,15334,15668,16031,16168,16825,17636,19153,19852,20800,21145,21550,21741,22037,22205,22437,22712,22943,23028]],
[1060,1,20905,[105,431,809,1061,1326,1543,2066,3046,3291,3734,4508,4637,4906,5227,5658,5799,6948,7264,7516,8149,8479,8689,9245,9633,9880,10101,10328,10543,10753,11027,11186,11373,11754,11864,12192,12383,12537,12839,13202,13662,13798,14005,14865,15262,15561,16004,16246,16480,16621,16803,17002,17216,17492,18155,18317,18544,18893,19197,19352,19672,20006,20308,20444,20608,20905]],
[1061,0,21541,[8,604,999,1167,1444,1642,1841,2210,2430,2539,2836,3194,3498,3737,3918,4100,4242,4523,4834,4926,5476,6543,6706,6909,7107,7255,7428,7571,7933,8176,8444,8660,8843,9211,9348,9726,9905,10157,10471,10765,10976,11087,11449,11635,11752,12030,12262,12449,12691,13806,14264,14682,15105,15437,15800,15938,16595,17405,18923,19623,20308,20472,20637,20846,21001,21157,21372,21529]],
[1061,1,22338,[0,159,445,586,733,921,1123,1251,1345,1527,1725,1892,2391,3094,4043,4388,5189,6166,6411,6854,7628,7756,8024,8347,8778,8919,9339,9726,9986,10768,10888,11055,11223,11391,11535,11761,11976,12186,12461,12620,12807,13188,13297,13626,13816,13971,14272,14636,15095,15231,15438,16298,16696,16994,17437,17680,17873,18055,18237,18435,18649,18925,19588,19751,19977,20326,20630,20785,21105,21439,21741,21878,22041,22338]],
[1080,0,23016,[27,356,755,938,1137,1374,1569,1674,1996,2088,2407,2579,2895,3222,3430,3870,4087,4326,4585,4919,5337,5672,5928,6823,8031,8497,8773,9253,9558,9796,9977,10250,10594,10741,11023,11658,12726,12888,13092,13289,13437,13611,13754,14060,14322,14726,14967,15165,15582,15868,16204,16355,16782,16998,17453,17747,17958,18277,18919,19256,19493,19869,20197,20464,20591,20699,21069,21522,21826,22170,22625]],
[1080,1,24670,[28,318,802,863,1180,1511,1965,2442,2822,3151,3422,3770,4139,4700,5122,5286,5389,5495,5613,5836,6106,6275,6431,6768,7159,7673,7952,8373,8667,9002,9256,9850,10309,10445,10652,11145,11399,11790,12088,12741,13042,13225,13423,13637,13913,14376,15155,15559,16341,17550,18109,18311,18691,19016,19311,19563,19853,20311,20757,21041,21279,21499,21883,22150,22345,22565,22802,22998,23103,23253,23439,23563,23968,24297]],
[1090,0,17354,[11,120,452,717,1145,1436,1764,1991,2173,2480,2760,3144,3378,3559,3856,4141,4417,4840,5232,5441,5742,5925,6123,6336,6613,7076,7854,8259,9040,10249,10809,11020,11400,11726,12017,12273,12564,13021,13459,13742,13983,14182,14833,15006,15226,15463,15658,15763,15916,16102,16226,16636,16966]],
[1090,1,14860,[30,411,594,793,1030,1225,1331,1651,1741,1948,2175,2298,2599,2921,3131,3569,3790,4026,4291,4625,5038,5376,5633,6531,7739,8204,8480,8960,9265,9503,9685,9959,10073,10329,10812,11320,11489,11789,12371,12755,12976,13334,13715,14086,14434,14656,14860]],
[1100,0,10525,[258,804,1227,1653,2120,2562,2879,3517,4019,4663,5118,5585,6060,6370,6835,7111,7207,7591,7895,8133,8315,8590,8665,8961,9444,9952,10121,10421]],
[1100,1,10814,[274,563,839,1262,1653,2104,2549,3090,3506,3870,4267,4653,5128,5596,6050,6694,7194,7835,8151,8594,9061,9487,9910,10456]],
[1110,0,8751,[299,652,1014,1391,2020,2296,2794,3710,4261,4729,5757,6421,6833,7583,8065]],
[1110,1,8338,[0,769,1249,1998,2411,3076,4107,4573,5121,6040,6528,6803,7196,7491,7842,8282]],
[1210,0,3513,[39,553,891,1176,1296,1844,1943,2057,2166,2308,2471,2802,3349]],
[1210,1,2620,[36,516,823,1156,1419,1651,1910,2231,2620]],
[1220,0,2901,[27,532,869,920,1150,1275,1525,1840,1983,2218,2379,2485,2877]],
[1220,1,2725,[23,409,495,675,914,1042,1341,1708,1968,2287,2725]],
[1230,0,3258,[14,517,839,940,1077,1367,1512,1836,2151,2493,2649,2976,3258]],
[1230,1,2509,[0,170,522,843,1179,1336,1601,1751,2065,2509]],
[1240,0,3037,[0,314,438,581,653,825,1042,1133,1248,1344,1487,1627,1833,2022,2174,2306,2460,2709,2868,2997]],
[1240,1,2491,[51,351,584,769,898,1052,1238,1317,1460,1603,1699,1813,1924,2067,2214,2335,2488]],
[1242,0,2580,[328,452,595,672,843,1048,1127,1248,1344,1487,1626,1727,1869,2029,2152,2230,2314,2399,2564]],
[1242,1,2436,[19,151,254,353,505,683,747,878,996,1155,1238,1430,1525,1620,1724,1835,1978,2125,2246,2399]],
[1250,0,4641,[0,194,264,473,667,895,1095,1150,1253,1418,1498,1611,1713,1852,2008,2107,2241,2352,2413,2542,2619,2826,2981,3266,3421,3598,3690,3784,3935,4088,4252,4406]],
[1250,1,3806,[16,129,221,398,546,829,966,1197,1274,1403,1464,1575,1708,1807,1930,2059,2161,2317,2397,2531,2665,2720,2871,3103,3314,3511,3621,3806]],
[1260,0,4637,[2,168,332,493,637,707,841,1126,1346,1513,1683,1784,2119,2433,2716,2933,3040,3351,3460,3663,3974,4198,4315,4589]],
[1260,1,4757,[107,218,380,597,891,1134,1350,1661,1840,2074,2378,2708,3028,3227,3449,3746,3961,4079,4249,4507,4757]],
[1262,0,4992,[0,160,324,485,630,700,834,1119,1338,1506,1675,1779,2113,2211,2428,2515,2711,2928,3035,3345,3658,3818,3950,4125,4280,4350,4548,4711,4878]],
[1262,1,5068,[11,135,280,434,540,611,745,941,1073,1138,1202,1446,1661,1866,1973,2151,2385,2689,3020,3119,3226,3337,3536,3759,4056,4271,4389,4558,4818,5068]],
[1280,0,5074,[0,368,552,880,1200,1347,1535,1601,1863,2179,2448,2708,3157,3336,3397,3508,3610,3763,3869,4012,4225,4462,4559,4791,4975,5044]],
[1280,1,5118,[20,89,272,348,505,602,796,1011,1225,1449,1661,1722,1902,2350,2587,2886,3189,3458,3523,3686,4098,4450,4651,4701,4846,5118]],
[1290,0,7057,[0,1279,1628,1956,2150,2825,3008,3186,3285,3425,3647,3758,3964,4204,4359,4461,4713,5032,5357,5667,5777,5980,6290,6515,6632,6905,7057]],
[1290,1,7893,[5,115,177,278,495,788,1032,1247,1452,1559,1738,1972,2249,2427,2624,2812,3097,3221,3483,3596,3757,3908,4704,4860,5011,5354,5534,5736,6280,6420,6558,6696,6834,7008,7243,7519,7882]],
[1300,0,4444,[0,195,361,477,545,667,922,1068,1239,1376,1484,1631,1780,1974,2670,2961,3120,3324,3506,3694,3833,3963,4115,4216,4332]],
[1300,1,4056,[61,135,306,427,547,731,921,1081,1913,2092,2213,2367,2495,2605,2752,2907,2959,3092,3210,3331,3399,3515,3675,4044]],
[1310,0,7346,[0,199,364,481,548,670,920,1156,1220,1412,1730,1974,2670,2834,3056,3416,3660,3859,4112,4408,4742,4840,5057,5340,5665,5975,6288,6598,6823,6940,7112,7213]],
[1310,1,7357,[15,125,288,505,799,1042,1258,1463,1569,1748,1982,2286,2617,2717,2987,3238,3546,3868,4204,4266,4428,5224,5534,5770,5963,6256,6396,6513,6635,6702,6818,6978,7342]],
[1320,0,6612,[0,687,1036,1159,1434,1779,2195,2464,2626,2816,3029,3114,3268,3373,3440,3566,3713,4035,4252,4461,4610,5287,5356,5470,5789,6191,6606]],
[1320,1,6499,[0,219,510,1199,1341,1538,1892,2135,2410,2657,2815,3134,3315,3507,3767,4086,4257,4419,4541,4922,5110,5508,5741,6007,6348,6483]],
[1330,0,3804,[0,404,969,1290,1383,1934,3013,3386]],
[1330,1,4612,[30,403,903,1246,2099,2494,2793,3018,3512,3920,4575]],
[1350,0,5022,[0,402,976,1297,1390,2023,2297,2543,3141,3329,3620,3974,4127,4451,4544,5022]],
[1350,1,5177,[0,251,668,817,1130,1454,2068,2257,2449,2806,3090,3388,3612,4105,4513,5156]],
[1360,0,8474,[0,1001,1315,2350,2602,2991,3692,4126,4555,4887,5253,5392,6485,6850,7202,7626,7992,8460]],
[1360,1,6180,[0,379,701,1167,1491,1719,2470,2596,2865,3186,3620,3964,4349,5175,5403,5509,5885,6170]],
[4010,0,9575,[2,176,528,703,903,1073,1258,1445,1800,2022,2212,2425,2666,2997,3206,3264,3428,3531,3637,3755,3978,4243,4411,4568,4698,4858,4994,5223,5300,5579,5755,5949,6678,6832,7134,7498,7957,8093,8300,9575]],
[4010,1,9794,[6,384,546,750,947,1095,1268,1411,1773,2016,3131,3302,3644,3777,3927,4364,4470,4582,4811,5039,5332,5543,5655,6194,6753,6921,7328,7510,7817,8067,8250,8590,8711,8909,9090,9276,9546,9794]],
[4020,0,4504,[4,227,517,1205,1347,1543,1725,1903,2140,2459,2621,2998,3308,3475,3788,3978,4190,4503]],
[4020,1,4610,[0,468,667,890,1178,1741,1865,2024,2164,2411,2600,2714,2923,3071,3745,3929,4248,4511,4610]],
[4030,0,6640,[0,711,1228,2954,3481,3723,4369,4553,4872,5227,5366,5461,5600,5861,6127,6252,6498,6622]],
[4030,1,4578,[103,368,514,624,888,1085,1352,1623,1874,3233,3680,4578]],
[4040,0,5396,[1,636,984,1108,1381,1727,1905,2029,2568,2722,3045,3281,3788,4272,4804,5393]],
[4040,1,5568,[0,571,884,1353,1552,1775,2063,2488,2751,3110,3208,3769,4149,4547,4782,5059,5386,5568]],
[4060,0,10905,[0,730,929,1085,1196,1287,1372,1735,1888,2140,2336,2705,3036,3104,3545,3673,4471,5014,5398,5455,5607,5753,6003,6103,6203,6407,6600,7049,7190,8404,8929,9167,9467,9574,9690,9931,10176,10401,10520,10601,10779,10858]],
[4060,1,10992,[95,210,295,374,525,831,1023,1268,1385,1495,1797,2016,2565,3763,3902,4364,4520,4751,4865,4956,5196,5367,5477,5924,6426,6475,7191,7389,7823,7951,8522,8640,8830,9257,9587,9784,9883,10051,10236,10745]],
[4070,0,6541,[0,730,930,1085,1196,1288,1372,1735,1889,2140,2337,2705,3036,3104,3545,3673,4468,4965,5165,5501,5722,5938,6097,6216,6519]],
[4070,1,7637,[15,295,401,587,776,1032,1338,1439,1888,2245,2659,3072,3121,3837,4035,4469,4597,5168,5286,5476,5903,6233,6429,6529,6697,6882,7391]],
[9010,0,16740,[1599,2654,3049,3360,3518,4010,6393,7401,8335,9365,10966,11920,15017,15854]],
[9010,1,9584,[119,849,4131,5444,6912,7275,7811,8894,9549]],
[9020,0,21024,[0,2157,4129,6362,8343,9906,11121,12083,13003,13909,14325,14754,15166,15618,15668,16200,17002,17331,18279,18600,19324,19592,20028,20385]],
[9020,1,21981,[72,598,959,1429,1662,2411,2716,3657,4033,4791,5388,5860,6229,6779,7106,8015,9271,10299,11419,13643,15528,15822,18147,19803,21942]],
[9021,0,2682,[0,685,2061,2676]],
[9021,1,2933,[0,462,1009,2919]],
[9030,0,10407,[4,337,652,944,1637,2258,3861,5329,6275,7604,8589,9954]]]'::jsonb) x), a as (
  insert into privado.alimentadoras select (x->>0)::int, (x->>1)::int, (x->>2)::int from d
) insert into privado.estaciones select (x->>0)::int, (x->>1)::int, e.n, 'Parada ' || e.n, e.m::real from d, jsonb_array_elements_text(x->3) with ordinality e(m, n);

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
  if p_linea >= 1000 then select a.largo into largo from privado.alimentadoras a where a.linea = p_linea and a.sentido = p_sentido; end if;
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
-- Las alimentadoras solo se mandan a quien las pide: las versiones anteriores a la 0.6 no las conocen.
create or replace function public.camiones(p_todas boolean default false)
returns table (id text, linea int, sentido int, metros real, hace int, personas int, velocidad real, reportes jsonb)
language sql stable security definer set search_path = '' as $$
  with vivos as (
    select v.*, case when v.metros - lag(v.metros) over w <= 150 then 0 else 1 end as corte
    from public.viajes v where v.visto > now() - interval '90 seconds' and v.avance_hora > now() - interval '10 minutes' and (p_todas or v.linea < 1000)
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
create table privado.version (unica boolean primary key default true check (unica), numero text not null check (numero ~ '^\d+\.\d+\.\d+$'), ciclo_desde timestamptz);
insert into privado.version (numero) values ('0.4.1');
create or replace function public.version_app() returns text language sql stable security definer set search_path = '' as $$
  select numero from privado.version;
$$;
-- Desde cuándo corre el ciclo Alpha-16 de Septiembre, en milisegundos. Sin fecha no corre. Para ponerla: update privado.version set ciclo_desde = '2027-01-15 00:00 America/Mexico_City';
create or replace function public.ciclo_app() returns bigint language sql stable security definer set search_path = '' as $$
  select (extract(epoch from ciclo_desde) * 1000)::bigint from privado.version;
$$;

revoke execute on function public.compartir(uuid, int, int, real), public.reportar(uuid, text, int), public.bajar(uuid), public.camiones(boolean), public.ultimo_paso(int, int, real), public.tiempos(), public.version_app(), public.ciclo_app() from public;
grant execute on function public.compartir(uuid, int, int, real), public.reportar(uuid, text, int), public.bajar(uuid), public.camiones(boolean), public.ultimo_paso(int, int, real), public.tiempos(), public.version_app(), public.ciclo_app() to anon, authenticated;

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

-- Lo que la gente nota mal en una alimentadora, con un toque. Solo se cuentan: sin texto, sin hora y sin saber de quién.
create table privado.correcciones (
  mes date not null, linea smallint not null, sentido smallint not null, parada smallint not null, -- 0 si es de toda la ruta
  tipo text not null check (tipo in ('domingo', 'recorrido', 'parada', 'nombre')),
  veces int not null default 1, primary key (mes, linea, sentido, parada, tipo)
);
alter table privado.correcciones enable row level security;
create or replace function public.corregir(p_linea int, p_sentido int, p_parada int, p_tipo text)
returns void language plpgsql security definer set search_path = '' as $$
declare o text := 'corregir ' || privado.origen();
begin
  if not exists (select 1 from privado.alimentadoras a where a.linea = p_linea and a.sentido = p_sentido)
    or (p_tipo in ('parada', 'nombre')) is distinct from exists (select 1 from privado.estaciones e where e.linea = p_linea and e.sentido = p_sentido and e.estacion = p_parada)
    or (p_tipo in ('domingo', 'recorrido') and p_parada <> 0) then
    raise exception 'Esa parada no existe';
  end if;
  delete from privado.intentos where hora < now() - interval '10 minutes';
  if (select count(*) from privado.intentos i where i.origen = o) >= 20 then
    raise exception 'Demasiadas respuestas desde esta conexión. Intenta en unos minutos.';
  end if;
  insert into privado.intentos (origen) values (o);
  insert into privado.correcciones as c (mes, linea, sentido, parada, tipo) values (date_trunc('month', now() at time zone 'America/Mexico_City')::date, p_linea, p_sentido, p_parada, p_tipo)
  on conflict (mes, linea, sentido, parada, tipo) do update set veces = c.veces + 1;
end $$;

-- Aviso de cambio en el servicio, para todos. Al publicar uno:
-- insert into privado.aviso (titulo, texto, hasta) values ('Título corto', 'Qué cambia y desde cuándo.', now() + interval '7 days');
create table privado.aviso (
  id int generated always as identity primary key, titulo text not null check (length(titulo) <= 60), texto text not null check (length(texto) <= 240), hasta timestamptz not null
);
alter table privado.aviso enable row level security;
create or replace function public.aviso_app() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', a.id, 'titulo', a.titulo, 'texto', a.texto) from privado.aviso a where a.hasta > now() order by a.id desc limit 1;
$$;
revoke execute on function public.corregir(int, int, int, text), public.aviso_app() from public;
grant execute on function public.corregir(int, int, int, text), public.aviso_app() to anon, authenticated;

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
