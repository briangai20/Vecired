-- Registrar una compra nueva no pide el código de "Modificar o borrar
-- facturas de compra" (2026-12-21).
--
-- registrar_compra primero crea la compra y después, en la misma operación,
-- le anota el total. Ese segundo paso disparaba controlar_compra como si
-- alguien estuviera modificando una factura ya cargada, y pedía el código del
-- dueño o del encargado. Ahora, si la compra se creó en esta misma operación
-- (creada_en = now(), que es el momento en que empezó la transacción), no es
-- una modificación. Cambiar o borrar una compra ya cargada lo sigue pidiendo.

create or replace function public.controlar_compra()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    if pg_trigger_depth() > 1 then
      return old;
    end if;
    perform public.exigir_codigo(old.comercio_id, 'compras', format('Borró la compra del %s (%s)', to_char(old.creada_en at time zone 'America/Argentina/Buenos_Aires', 'DD/MM'), '$' || old.total));
    return old;
  end if;
  -- La compra se está cargando ahora mismo: no es modificar una factura.
  if old.creada_en = now() then
    return new;
  end if;
  perform public.exigir_codigo(new.comercio_id, 'compras',
    format('Modificó la factura de la compra del %s%s', to_char(new.creada_en at time zone 'America/Argentina/Buenos_Aires', 'DD/MM'),
      case when new.total_factura is distinct from old.total_factura then format(' (total de %s a %s)', coalesce(old.total_factura::text, '—'), coalesce(new.total_factura::text, '—')) else '' end));
  return new;
end;
$$;
