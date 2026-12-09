-- Nadie puede reseñar su propio comercio: ni el dueño ni los del equipo
-- (puede_en(…, 'vender') es verdadero para el dueño y para cualquier miembro).
-- Antes alcanzaba con reservar en el propio local, marcarlo retirado y dejarse
-- cinco estrellas. Las reseñas que ya existen no se tocan.

create or replace function public.preparar_resena()
returns trigger
language plpgsql
set search_path to ''
as $$
declare
  r public.reservas;
  partes text[];
  foto text;
begin
  select * into r from public.reservas where id = new.reserva_id;
  if not found or r.comprador_id is distinct from auth.uid() then
    raise exception 'Solo podés reseñar tus propias reservas';
  end if;
  if r.estado <> 'retirada' then
    raise exception 'Podés dejar la reseña después de retirar el pedido';
  end if;
  if public.puede_en(r.comercio_id, 'vender') then
    raise exception 'No podés reseñar tu propio comercio';
  end if;

  select regexp_split_to_array(trim(nombre), '\s+'), foto_url into partes, foto
  from public.perfiles where id = auth.uid();

  new.comercio_id := r.comercio_id;
  new.autor_id := auth.uid();
  new.autor_nombre := case
    when coalesce(partes[1], '') = '' then 'Cliente'
    when array_length(partes, 1) > 1 then partes[1] || ' ' || left(partes[2], 1) || '.'
    else partes[1]
  end;
  new.autor_foto_url := foto;
  new.creada_en := now();
  return new;
end;
$$;
