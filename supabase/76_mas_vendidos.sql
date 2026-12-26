-- VeciRed · Lo más vendido en el mostrador (2026-12-26)
-- Función nueva de "Mi gestión", prendida para todos: a quien ya había elegido
-- sus funciones se le suma, y la puede apagar cuando quiera.
update public.gestion_comercio set funciones = funciones || 'mas_vendidos'::text where not ('mas_vendidos' = any (funciones));
