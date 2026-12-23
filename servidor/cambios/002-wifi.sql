-- La pregunta del wifi acepta una tercera respuesta: ni hay wifi.
create or replace function public.reportar(p_viaje uuid, p_tipo text, p_valor int)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.viajes where id = p_viaje and visto > now() - interval '5 minutes') then
    raise exception 'Solo opina quien va compartiendo';
  end if;
  insert into public.reportes (viaje, tipo, valor) values (p_viaje, p_tipo, p_valor)
  on conflict (viaje, tipo) do update set valor = excluded.valor, hora = now();
end $$;
