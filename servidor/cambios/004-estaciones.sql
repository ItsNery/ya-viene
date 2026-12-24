-- Estaciones de las líneas 2 y 4 donde el camión solo para en un sentido. Correr una vez, si tu servidor es anterior a la 0.5.0.
-- La app 0.4 sigue funcionando igual: solo manda línea, sentido y metros.
begin;
create temp table nuevas on commit drop as
  select linea, sentido, estacion as antes, nombre, metros, row_number() over (partition by linea, sentido order by metros) as estacion
  from privado.estaciones where linea in (2, 4) and (linea, sentido, nombre) not in ((2, 0, 'Diagonal Oriente'), (2, 0, 'IMSS'), (2, 1, 'Zaragoza'), (4, 0, 'Explanada'));
-- Los conteos guardan el número de estación, así que se renumeran. Los de una estación quitada no eran de ahí y se borran.
create temp table cuenta on commit drop as
  select c.mes, c.linea, c.sentido, n.estacion, c.dia, c.hora, c.subidas, c.bajadas
  from privado.conteos c join nuevas n on n.linea = c.linea and n.sentido = c.sentido and n.antes = c.estacion;
delete from privado.conteos where linea in (2, 4);
insert into privado.conteos (mes, linea, sentido, estacion, dia, hora, subidas, bajadas) select * from cuenta;
delete from privado.estaciones where linea in (2, 4);
insert into privado.estaciones (linea, sentido, estacion, nombre, metros) select linea, sentido, estacion, nombre, metros from nuevas;
commit;
