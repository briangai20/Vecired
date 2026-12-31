-- Presupuesto con formato de comprobante "X" (2026-12-31).
-- El enlace que abre el cliente muestra, además, el código de cada artículo y
-- los datos fiscales que el comercio cargó en Facturas (los mismos que ya van
-- impresos en sus facturas). Sin esos datos, "fiscal" viene vacío.
create or replace function public.ver_presupuesto(p_enlace uuid)
returns jsonb
language sql
stable
security definer
set search_path to ''
as $$
  select jsonb_build_object(
    'comercio', jsonb_build_object('nombre', c.nombre, 'rubro', c.rubro, 'direccion', c.direccion, 'whatsapp', c.whatsapp, 'logo', c.logo_url,
      'fiscal', (select jsonb_build_object('razon', f.razon_social, 'cuit', f.cuit, 'condicion', f.condicion, 'iibb', f.ingresos_brutos, 'inicio', f.inicio_actividades)
        from public.arca_datos f where f.comercio_id = c.id)),
    'numero', p.numero, 'nombre', p.nombre, 'nota', p.nota,
    'items', (select jsonb_agg((i.dato - 'producto') || jsonb_build_object('codigo', x.codigo) order by i.orden)
      from jsonb_array_elements(p.items) with ordinality i (dato, orden)
      left join public.productos x on x.id = (i.dato ->> 'producto')::bigint and x.comercio_id = p.comercio_id),
    'subtotal', p.subtotal, 'total', p.total, 'medio', p.medio, 'vence', p.vence, 'creado', p.actualizado_en, 'cancelado', p.cancelado_en is not null)
  from public.presupuestos p join public.comercios c on c.id = p.comercio_id
  where p.enlace = p_enlace and c.dado_de_baja_en is null;
$$;
