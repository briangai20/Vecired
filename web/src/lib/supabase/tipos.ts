// Generado desde la base de Supabase (proyecto yhiampnffbxbwwhhpmzl).
// Si cambia el esquema, hay que volver a generarlo.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      administradores: {
        Row: { usuario_id: string }
        Insert: { usuario_id: string }
        Update: { usuario_id?: string }
        Relationships: []
      }
      comercios: {
        Row: {
          abre_feriados: boolean
          aprobado: boolean
          creado_en: string
          dado_de_baja_en: string | null
          motivo_baja: string | null
          direccion: string
          dueno_id: string
          id: number
          lat: number | null
          lng: number | null
          logo_url: string | null
          controles: string[] | null
          descripcion: string | null
          instagram: string | null
          medios_pago: string[]
          mostrar_sucursales: boolean
          motivo_rechazo: string | null
          nombre: string
          revisado_en: string | null
          rubro: string
          whatsapp: string | null
          zona_id: string
        }
        Insert: {
          abre_feriados?: boolean
          aprobado?: boolean
          creado_en?: string
          dado_de_baja_en?: string | null
          motivo_baja?: string | null
          direccion: string
          dueno_id?: string
          id?: never
          lat?: number | null
          lng?: number | null
          logo_url?: string | null
          controles?: string[] | null
          descripcion?: string | null
          instagram?: string | null
          medios_pago?: string[]
          motivo_rechazo?: string | null
          nombre: string
          revisado_en?: string | null
          rubro: string
          whatsapp?: string | null
          zona_id: string
        }
        Update: {
          abre_feriados?: boolean
          aprobado?: boolean
          creado_en?: string
          dado_de_baja_en?: string | null
          motivo_baja?: string | null
          direccion?: string
          dueno_id?: string
          id?: never
          lat?: number | null
          lng?: number | null
          logo_url?: string | null
          controles?: string[] | null
          descripcion?: string | null
          instagram?: string | null
          medios_pago?: string[]
          motivo_rechazo?: string | null
          nombre?: string
          revisado_en?: string | null
          rubro?: string
          whatsapp?: string | null
          zona_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comercios_dueno_id_fkey"
            columns: ["dueno_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "comercios_zona_id_fkey"
            columns: ["zona_id"]
            isOneToOne: false
            referencedRelation: "zonas"
            referencedColumns: ["id"]
          },
        ]
      }
      cierres: {
        Row: { comercio_id: number; desde: string; hasta: string; id: number; motivo: string | null }
        Insert: { comercio_id: number; desde: string; hasta: string; id?: never; motivo?: string | null }
        Update: { comercio_id?: number; desde?: string; hasta?: string; id?: never; motivo?: string | null }
        Relationships: []
      }
      feriados: {
        Row: { fecha: string; nombre: string; tipo: string }
        Insert: { fecha: string; nombre: string; tipo: string }
        Update: { fecha?: string; nombre?: string; tipo?: string }
        Relationships: []
      }
      horarios: {
        Row: {
          abre: string
          cierra: string
          comercio_id: number
          dia: number
        }
        Insert: {
          abre: string
          cierra: string
          comercio_id: number
          dia: number
        }
        Update: {
          abre?: string
          cierra?: string
          comercio_id?: number
          dia?: number
        }
        Relationships: [
          {
            foreignKeyName: "horarios_comercio_id_fkey"
            columns: ["comercio_id"]
            isOneToOne: false
            referencedRelation: "comercios"
            referencedColumns: ["id"]
          },
        ]
      }
      esperas_stock: {
        Row: { creada_en: string; producto_id: number; usuario_id: string }
        Insert: never
        Update: never
        Relationships: [
          { foreignKeyName: "esperas_stock_producto_id_fkey"; columns: ["producto_id"]; isOneToOne: false; referencedRelation: "productos"; referencedColumns: ["id"] },
        ]
      }
      favoritos: {
        Row: { comercio_id: number | null; creado_en: string; id: number; precio_avisado_en: string | null; precio_ref: number | null; producto_id: number | null; usuario_id: string }
        Insert: { comercio_id?: number | null; creado_en?: string; id?: never; producto_id?: number | null; usuario_id?: string }
        Update: { comercio_id?: number | null; creado_en?: string; id?: never; producto_id?: number | null; usuario_id?: string }
        Relationships: [
          { foreignKeyName: "favoritos_producto_id_fkey"; columns: ["producto_id"]; isOneToOne: false; referencedRelation: "productos"; referencedColumns: ["id"] },
          { foreignKeyName: "favoritos_comercio_id_fkey"; columns: ["comercio_id"]; isOneToOne: false; referencedRelation: "comercios"; referencedColumns: ["id"] },
        ]
      }
      mensajes: {
        Row: { autor_id: string; creado_en: string; id: number; reserva_id: number; texto: string }
        Insert: { autor_id?: string; creado_en?: string; id?: never; reserva_id: number; texto: string }
        Update: { autor_id?: string; creado_en?: string; id?: never; reserva_id?: number; texto?: string }
        Relationships: [
          { foreignKeyName: "mensajes_reserva_id_fkey"; columns: ["reserva_id"]; isOneToOne: false; referencedRelation: "reservas"; referencedColumns: ["id"] },
          { foreignKeyName: "mensajes_autor_id_fkey"; columns: ["autor_id"]; isOneToOne: false; referencedRelation: "perfiles"; referencedColumns: ["id"] },
        ]
      }
      notificaciones: {
        Row: { categoria: "reservas" | "mensajes" | "ofertas" | "favoritos" | "resenas" | "cuenta"; creada_en: string; cuerpo: string | null; enlace: string | null; id: number; leida_en: string | null; push_enviada_en: string | null; titulo: string; tono: "accion" | "bien" | "mal" | null; usuario_id: string }
        Insert: { categoria?: string; creada_en?: string; cuerpo?: string | null; enlace?: string | null; id?: never; leida_en?: string | null; push_enviada_en?: string | null; titulo: string; tono?: "accion" | "bien" | "mal" | null; usuario_id: string }
        Update: { creada_en?: string; cuerpo?: string | null; enlace?: string | null; id?: never; leida_en?: string | null; push_enviada_en?: string | null; titulo?: string; tono?: "accion" | "bien" | "mal" | null; usuario_id?: string }
        Relationships: []
      }
      oferta_productos: {
        Row: { oferta_id: number; producto_id: number }
        Insert: { oferta_id: number; producto_id: number }
        Update: { oferta_id?: number; producto_id?: number }
        Relationships: [
          { foreignKeyName: "oferta_productos_oferta_id_fkey"; columns: ["oferta_id"]; isOneToOne: false; referencedRelation: "ofertas"; referencedColumns: ["id"] },
          { foreignKeyName: "oferta_productos_producto_id_fkey"; columns: ["producto_id"]; isOneToOne: false; referencedRelation: "productos"; referencedColumns: ["id"] },
        ]
      }
      ofertas: {
        Row: { comercio_id: number; creada_en: string; desde: string | null; hasta: string; id: number; imagen_url: string | null; precio_oferta: number | null; producto_id: number | null; titulo: string | null; lleva: number | null; paga: number | null; porcentaje: number | null; promo: "nxm" | "segunda" | "porcentaje" | null }
        Insert: { comercio_id: number; creada_en?: string; desde?: string | null; hasta: string; id?: never; imagen_url?: string | null; precio_oferta?: number | null; producto_id?: number | null; titulo?: string | null; lleva?: number | null; paga?: number | null; porcentaje?: number | null; promo?: "nxm" | "segunda" | "porcentaje" | null }
        Update: { comercio_id?: number; creada_en?: string; hasta?: string; id?: never; imagen_url?: string | null; precio_oferta?: number | null; producto_id?: number | null; titulo?: string | null; lleva?: number | null; paga?: number | null; porcentaje?: number | null; promo?: "nxm" | "segunda" | "porcentaje" | null }
        Relationships: [
          { foreignKeyName: "ofertas_comercio_id_fkey"; columns: ["comercio_id"]; isOneToOne: false; referencedRelation: "comercios"; referencedColumns: ["id"] },
          { foreignKeyName: "ofertas_producto_id_fkey"; columns: ["producto_id"]; isOneToOne: false; referencedRelation: "productos"; referencedColumns: ["id"] },
        ]
      }
      reserva_codigos: {
        Row: { bloqueado_hasta: string | null; codigo: string; intentos: number; reserva_id: number }
        Insert: { bloqueado_hasta?: string | null; codigo: string; intentos?: number; reserva_id: number }
        Update: { bloqueado_hasta?: string | null; codigo?: string; intentos?: number; reserva_id?: number }
        Relationships: [
          { foreignKeyName: "reserva_codigos_reserva_id_fkey"; columns: ["reserva_id"]; isOneToOne: true; referencedRelation: "reservas"; referencedColumns: ["id"] },
        ]
      }
      preguntas: {
        Row: { autor_id: string; comercio_id: number; creada_en: string; id: number; producto_id: number; respondida_en: string | null; respuesta: string | null; respuesta_borrada_en: string | null; texto: string }
        Insert: { autor_id?: string; comercio_id?: number; creada_en?: string; id?: never; producto_id: number; respondida_en?: string | null; respuesta?: string | null; respuesta_borrada_en?: string | null; texto: string }
        Update: { autor_id?: string; comercio_id?: number; creada_en?: string; id?: never; producto_id?: number; respondida_en?: string | null; respuesta?: string | null; respuesta_borrada_en?: string | null; texto?: string }
        Relationships: [
          { foreignKeyName: "preguntas_producto_id_fkey"; columns: ["producto_id"]; isOneToOne: false; referencedRelation: "productos"; referencedColumns: ["id"] },
          { foreignKeyName: "preguntas_comercio_id_fkey"; columns: ["comercio_id"]; isOneToOne: false; referencedRelation: "comercios"; referencedColumns: ["id"] },
        ]
      }
      comercio_miembros: {
        Row: { id: number; comercio_id: number; usuario_id: string; rol: "encargado" | "empleado"; permisos: string[]; creado_en: string }
        Insert: never
        Update: never
        Relationships: [{ foreignKeyName: "comercio_miembros_comercio_id_fkey"; columns: ["comercio_id"]; isOneToOne: false; referencedRelation: "comercios"; referencedColumns: ["id"] }]
      }
      comercio_invitaciones: {
        Row: { id: number; comercio_id: number; email: string; rol: "encargado" | "empleado"; permisos: string[]; creada_en: string }
        Insert: never
        Update: never
        Relationships: []
      }
      stock_movimientos: {
        Row: { id: number; comercio_id: number; producto_id: number | null; producto_nombre: string; cantidad: number; stock_resultante: number | null; unidad: "unidad" | "kg" | "metro" | "litro"; motivo: "venta" | "venta_anulada" | "reserva" | "devolucion" | "ajuste" | "inicial" | "compra" | "vencido" | "conteo" | "perdida" | "pase" | "receta" | "elaboracion"; venta_id: number | null; autor_id: string | null; nota: string | null; creado_en: string }
        Insert: never
        Update: never
        Relationships: []
      }
      ventas: {
        Row: { id: number; comercio_id: number; numero: number; total: number; medio_pago: "efectivo" | "transferencia" | "debito" | "credito" | "qr" | "otro" | "fiado"; autor_id: string | null; creada_en: string; anulada_en: string | null; anulada_por: string | null; cliente_id: number | null; medio2: string | null; monto2: number | null; absorbido: number; lista_id: number | null; descuento: number; promos: { nombre: string; descuento: number }[] }
        Insert: never
        Update: never
        Relationships: [{ foreignKeyName: "ventas_cliente_id_fkey"; columns: ["cliente_id"]; isOneToOne: false; referencedRelation: "clientes"; referencedColumns: ["id"] }]
      }
      venta_items: {
        Row: { id: number; venta_id: number; producto_id: number | null; nombre: string; cantidad: number; precio_unitario: number; sin_stock: number; descuento: number; promo: string | null; unidad: "unidad" | "kg" | "metro" | "litro" }
        Insert: never
        Update: never
        Relationships: [{ foreignKeyName: "venta_items_venta_id_fkey"; columns: ["venta_id"]; isOneToOne: false; referencedRelation: "ventas"; referencedColumns: ["id"] }]
      }
      devoluciones: {
        Row: { id: number; comercio_id: number; venta_id: number; total: number; medio_pago: "efectivo" | "transferencia" | "debito" | "credito" | "qr" | "otro" | "cuenta"; motivo: string | null; autor_id: string | null; creada_en: string; mp_estado: "pendiente" | "devuelta" | "aparte" | null; mp_monto: number | null; mp_reembolso: string | null; venta_cambio: number | null }
        Insert: never
        Update: { mp_estado?: "devuelta" | "aparte"; mp_reembolso?: string | null }
        Relationships: [{ foreignKeyName: "devoluciones_venta_id_fkey"; columns: ["venta_id"]; isOneToOne: false; referencedRelation: "ventas"; referencedColumns: ["id"] }]
      }
      devolucion_items: {
        Row: { id: number; devolucion_id: number; venta_item_id: number; producto_id: number | null; nombre: string; cantidad: number; precio_unitario: number; al_stock: boolean; unidad: "unidad" | "kg" | "metro" | "litro" }
        Insert: never
        Update: never
        Relationships: [{ foreignKeyName: "devolucion_items_devolucion_id_fkey"; columns: ["devolucion_id"]; isOneToOne: false; referencedRelation: "devoluciones"; referencedColumns: ["id"] }]
      }
      vencimientos: {
        Row: { id: number; comercio_id: number; producto_id: number; vence: string; cantidad: number | null; compra_id: number | null; nota: string | null; retirado_en: string | null; autor_id: string | null; creado_en: string }
        Insert: { comercio_id: number; producto_id: number; vence: string; cantidad?: number | null; compra_id?: number | null; nota?: string | null; retirado_en?: string | null }
        Update: { vence?: string; cantidad?: number | null; nota?: string | null; retirado_en?: string | null }
        Relationships: [{ foreignKeyName: "vencimientos_producto_id_fkey"; columns: ["producto_id"]; isOneToOne: false; referencedRelation: "productos"; referencedColumns: ["id"] }]
      }
      turnos_caja: {
        Row: { id: number; comercio_id: number; cajero: string; autor_id: string | null; abierto_en: string; fondo: number; fondo_esperado: number | null; cerrado_en: string | null; cierre_id: number | null }
        Insert: never
        Update: never
        Relationships: []
      }
      frases_comercio: {
        Row: { comercio_id: number; frases: string[]; actualizado_en: string }
        Insert: { comercio_id: number; frases: string[]; actualizado_en?: string }
        Update: { frases?: string[]; actualizado_en?: string }
        Relationships: []
      }
      gestion_comercio: {
        Row: { comercio_id: number; funciones: string[]; redondeo: number; balanza: Json; actualizado_en: string }
        Insert: { comercio_id: number; funciones: string[]; redondeo?: number; balanza?: Json; actualizado_en?: string }
        Update: { funciones?: string[]; redondeo?: number; balanza?: Json; actualizado_en?: string }
        Relationships: []
      }
      proveedores: {
        Row: { id: number; comercio_id: number; nombre: string; contacto: string | null; whatsapp: string | null; dias: number[]; nota: string | null; razon_social: string | null; cuit: string | null; email: string | null; direccion: string | null; creado_en: string }
        Insert: { comercio_id: number; nombre: string; contacto?: string | null; whatsapp?: string | null; dias?: number[]; nota?: string | null; razon_social?: string | null; cuit?: string | null; email?: string | null; direccion?: string | null }
        Update: { nombre?: string; contacto?: string | null; whatsapp?: string | null; dias?: number[]; nota?: string | null; razon_social?: string | null; cuit?: string | null; email?: string | null; direccion?: string | null }
        Relationships: []
      }
      pedidos_proveedor: {
        Row: {
          id: number;
          comercio_id: number;
          proveedor_id: number | null;
          items: Record<string, number>;
          autor_id: string | null;
          creado_en: string;
          estado: "pedido" | "recibido" | "vencido";
          compra_id: number | null;
          recibido_en: string | null;
          costo_estimado: number | null;
        }
        Insert: { comercio_id: number; proveedor_id: number | null; items: Record<string, number>; creado_en?: string; costo_estimado?: number | null }
        Update: { items?: Record<string, number>; creado_en?: string; costo_estimado?: number | null; estado?: "vencido" }
        Relationships: []
      }
      compras: {
        Row: {
          id: number;
          comercio_id: number;
          proveedor_id: number | null;
          remito: string | null;
          total: number;
          autor_id: string | null;
          creada_en: string;
          comprobante: "factura_a" | "factura_b" | "factura_c" | "remito" | "ticket" | "otro" | null;
          numero: string | null;
          fecha: string | null;
          neto: number | null;
          iva: number | null;
          otros_impuestos: number | null;
          descuento: number | null;
          total_factura: number | null;
          pago: "contado" | "cuenta_corriente" | "cheque" | "transferencia" | "otro" | null;
          vence_pago: string | null;
          nota: string | null;
        }
        Insert: never
        Update: never
        Relationships: [{ foreignKeyName: "compras_proveedor_id_fkey"; columns: ["proveedor_id"]; isOneToOne: false; referencedRelation: "proveedores"; referencedColumns: ["id"] }]
      }
      precios_compra: {
        Row: { producto_id: number; comercio_id: number; precio: number; actualizado_en: string; autor_id: string | null }
        Insert: { producto_id: number; comercio_id: number; precio: number; actualizado_en?: string }
        Update: { precio?: number; actualizado_en?: string }
        Relationships: []
      }
      compra_items: {
        Row: { id: number; compra_id: number; producto_id: number | null; nombre: string; cantidad: number; costo_unitario: number; unidad: "unidad" | "kg" | "metro" | "litro" }
        Insert: never
        Update: never
        Relationships: [{ foreignKeyName: "compra_items_compra_id_fkey"; columns: ["compra_id"]; isOneToOne: false; referencedRelation: "compras"; referencedColumns: ["id"] }]
      }
      clientes: {
        Row: { id: number; comercio_id: number; nombre: string; telefono: string | null; documento: string | null; limite: number | null; nota: string | null; creado_en: string; lista_id: number | null }
        Insert: { comercio_id: number; nombre: string; telefono?: string | null; documento?: string | null; limite?: number | null; nota?: string | null; lista_id?: number | null }
        Update: { nombre?: string; telefono?: string | null; documento?: string | null; limite?: number | null; nota?: string | null; lista_id?: number | null }
        Relationships: []
      }
      // Listas de precios (supabase/54_listas_de_precios.sql).
      listas_precios: {
        Row: { id: number; comercio_id: number; nombre: string; ajuste: number; redondeo: number; creada_en: string }
        Insert: { comercio_id: number; nombre: string; ajuste?: number; redondeo?: number }
        Update: { nombre?: string; ajuste?: number; redondeo?: number }
        Relationships: []
      }
      lista_precios_items: {
        Row: { lista_id: number; producto_id: number; comercio_id: number; precio: number; actualizado_en: string }
        Insert: { lista_id: number; producto_id: number; comercio_id: number; precio: number }
        Update: { precio?: number }
        Relationships: []
      }
      promos: {
        Row: {
          id: number;
          comercio_id: number;
          nombre: string;
          tipo: "cantidad" | "combo" | "descuento";
          producto_id: number | null;
          modo: "nxm" | "segunda" | "porcentaje" | null;
          lleva: number | null;
          paga: number | null;
          porcentaje: number | null;
          precio: number | null;
          medios: string[];
          dias: number[];
          minimo: number;
          hasta: string | null;
          activa: boolean;
          creada_en: string;
        }
        Insert: {
          comercio_id: number;
          nombre: string;
          tipo: "cantidad" | "combo" | "descuento";
          producto_id?: number | null;
          modo?: "nxm" | "segunda" | "porcentaje" | null;
          lleva?: number | null;
          paga?: number | null;
          porcentaje?: number | null;
          precio?: number | null;
          medios?: string[];
          dias?: number[];
          minimo?: number;
          hasta?: string | null;
          activa?: boolean;
        }
        Update: {
          nombre?: string;
          producto_id?: number | null;
          modo?: "nxm" | "segunda" | "porcentaje" | null;
          lleva?: number | null;
          paga?: number | null;
          porcentaje?: number | null;
          precio?: number | null;
          medios?: string[];
          dias?: number[];
          minimo?: number;
          hasta?: string | null;
          activa?: boolean;
        }
        Relationships: []
      }
      promo_items: {
        Row: { promo_id: number; producto_id: number; comercio_id: number; cantidad: number }
        Insert: { promo_id: number; producto_id: number; comercio_id: number; cantidad?: number }
        Update: { cantidad?: number }
        Relationships: []
      }
      cuenta_movimientos: {
        Row: { id: number; comercio_id: number; cliente_id: number; tipo: "fiado" | "pago" | "anulacion" | "devolucion"; monto: number; medio_pago: "efectivo" | "transferencia" | "debito" | "credito" | "qr" | "otro" | null; venta_id: number | null; nota: string | null; autor_id: string | null; creado_en: string }
        Insert: never
        Update: never
        Relationships: [{ foreignKeyName: "cuenta_movimientos_cliente_id_fkey"; columns: ["cliente_id"]; isOneToOne: false; referencedRelation: "clientes"; referencedColumns: ["id"] }]
      }
      caja_movimientos: {
        Row: { id: number; comercio_id: number; tipo: "gasto" | "retiro" | "ingreso" | "absorbido"; monto: number; medio_pago: "efectivo" | "transferencia" | "debito" | "credito" | "qr" | "otro"; concepto: string; autor_id: string | null; creado_en: string; es_mercaderia: boolean }
        Insert: { comercio_id: number; tipo: "gasto" | "retiro" | "ingreso" | "absorbido"; monto: number; medio_pago?: "efectivo" | "transferencia" | "debito" | "credito" | "qr" | "otro"; concepto: string; autor_id?: string }
        Update: { es_mercaderia?: boolean }
        Relationships: []
      }
      accesos_contador: {
        Row: { id: number; comercio_id: number; nombre: string; clave_hash: string; autor_id: string | null; creado_en: string; vence: string; ultimo_ingreso: string | null }
        Insert: never
        Update: { ultimo_ingreso?: string }
        Relationships: []
      }
      gastos_mes: {
        Row: { id: number; comercio_id: number; mes: string; concepto: string; monto: number; autor_id: string | null; creado_en: string }
        Insert: { comercio_id: number; mes: string; concepto: string; monto: number; autor_id: string }
        Update: { concepto?: string; monto?: number }
        Relationships: []
      }
      proveedor_cuenta: {
        Row: { id: number; comercio_id: number; proveedor_id: number | null; tipo: "pago" | "deuda"; monto: number; medio_pago: "efectivo" | "transferencia" | "debito" | "credito" | "qr" | "cheque" | "otro" | null; compra_id: number | null; deuda_id: number | null; caja_id: number | null; vence: string | null; nota: string | null; autor_id: string | null; creado_en: string }
        Insert: never
        Update: never
        Relationships: []
      }
      registro_cambios: {
        Row: { id: number; comercio_id: number; usuario_id: string | null; autorizo: "dueno" | "encargado" | null; accion: string; detalle: string | null; creado_en: string }
        Insert: never
        Update: never
        Relationships: []
      }
      mp_cuentas: {
        Row: { comercio_id: number; mp_usuario: number; token_cifrado: string; refresco_cifrado: string | null; vence_en: string; sucursal_id: string | null; caja_externa: string | null; conectada_en: string; conectada_por: string | null }
        Insert: { comercio_id: number; mp_usuario: number; token_cifrado: string; refresco_cifrado?: string | null; vence_en: string; sucursal_id?: string | null; caja_externa?: string | null; conectada_en?: string; conectada_por?: string | null }
        Update: { mp_usuario?: number; token_cifrado?: string; refresco_cifrado?: string | null; vence_en?: string; sucursal_id?: string | null; caja_externa?: string | null; conectada_en?: string; conectada_por?: string | null }
        Relationships: []
      }
      pases: {
        Row: {
          id: number
          origen_id: number // la sucursal que manda
          destino_id: number // la que recibe
          items: Json
          unidades: number
          nota: string | null
          autor_id: string | null
          creado_en: string
          estado: "pedido" | "enviado" | "recibido" | "rechazado" | "cancelado"
          pedido_en: string | null
          enviado_en: string | null
          enviado_por: string | null
          recibido_en: string | null
          recibido_por: string | null
          respuesta: string | null
        }
        Insert: never
        Update: never
        Relationships: []
      }
      perdidas: {
        Row: { id: number; comercio_id: number; producto_id: number | null; producto_nombre: string; cantidad: number; unidad: "unidad" | "kg" | "metro" | "litro"; tipo: "rotura" | "robo" | "perdida" | "vencido" | "uso" | "otro"; costo_unitario: number | null; precio_unitario: number | null; nota: string | null; autor_id: string | null; creada_en: string }
        Insert: never
        Update: never
        Relationships: []
      }
      recetas: {
        Row: { producto_id: number; comercio_id: number; forma: "venta" | "tanda"; rinde: number; actualizada_en: string }
        Insert: never
        Update: never
        Relationships: []
      }
      receta_items: {
        Row: { producto_id: number; insumo_id: number; comercio_id: number; cantidad: number }
        Insert: never
        Update: never
        Relationships: []
      }
      cambios_nombre: {
        Row: { id: number; comercio_id: number; nombre_actual: string; nombre_nuevo: string; estado: "pendiente" | "aprobado" | "rechazado" | "cancelado"; motivo: string | null; pedido_por: string | null; creado_en: string; resuelto_en: string | null }
        Insert: never
        Update: never
        Relationships: []
      }
      encargos: {
        Row: { id: number; comercio_id: number; numero: number; tipo: "retira" | "envio"; estado: "anotado" | "listo" | "en_camino" | "entregado" | "cancelado"; nombre: string; telefono: string | null; direccion: string | null; cliente_id: number | null; para: string | null; nota: string | null; items: Json; total: number; lista_id: number | null; medio: string | null; paga_con: number | null; repartidor: string | null; venta_id: number | null; autor_id: string | null; creado_en: string; actualizado_en: string; salio_en: string | null; terminado_en: string | null }
        Insert: never
        Update: never
        Relationships: []
      }
      presupuestos: {
        Row: { id: number; comercio_id: number; numero: number; enlace: string; nombre: string | null; telefono: string | null; cliente_id: number | null; nota: string | null; items: Json; subtotal: number; total: number; medio: string | null; lista_id: number | null; vence: string; venta_id: number | null; cancelado_en: string | null; autor_id: string | null; creado_en: string; actualizado_en: string }
        Insert: never
        Update: never
        Relationships: [{ foreignKeyName: "presupuestos_venta_id_fkey"; columns: ["venta_id"]; isOneToOne: false; referencedRelation: "ventas"; referencedColumns: ["id"] }]
      }
      codigos_ingreso: {
        Row: { id: number; comercio_id: number; horas: number; creado_en: string; vence_en: string; usado_por: string | null; usado_en: string | null; hasta: string | null }
        Insert: never
        Update: never
        Relationships: []
      }
      elaboraciones: {
        Row: { id: number; comercio_id: number; producto_id: number | null; producto_nombre: string; cantidad: number; unidad: "unidad" | "kg" | "metro" | "litro"; costo: number | null; autor_id: string | null; creada_en: string; anulada_en: string | null }
        Insert: never
        Update: never
        Relationships: []
      }
      insumos_usados: {
        Row: { id: number; comercio_id: number; insumo_id: number; cantidad: number; baja: number; costo_unitario: number | null; venta_item_id: number | null; reserva_id: number | null; elaboracion_id: number | null; creada_en: string }
        Insert: never
        Update: never
        Relationships: []
      }
      conteos_producto: {
        Row: { producto_id: number; comercio_id: number; contado_en: string; diferencias: number; ultima_diferencia: number | null }
        Insert: never
        Update: never
        Relationships: []
      }
      arca_accesos: {
        Row: { entorno: "homologacion" | "produccion"; token: string; sign: string; vence: string }
        Insert: { entorno: "homologacion" | "produccion"; token: string; sign: string; vence: string }
        Update: { token?: string; sign?: string; vence?: string }
        Relationships: []
      }
      arca_datos: {
        Row: { comercio_id: number; cuit: string; razon_social: string; domicilio: string; condicion: "monotributo" | "exento" | "responsable_inscripto"; iva_defecto: string; punto_venta: number; inicio_actividades: string | null; ingresos_brutos: string | null; probada_en: string | null; entorno: "homologacion" | "produccion"; actualizado_en: string; actualizado_por: string | null }
        Insert: { comercio_id: number; cuit: string; razon_social: string; domicilio: string; condicion?: "monotributo" | "exento" | "responsable_inscripto"; iva_defecto?: string; punto_venta: number; inicio_actividades?: string | null; ingresos_brutos?: string | null; probada_en?: string | null; entorno?: "homologacion" | "produccion"; actualizado_en?: string; actualizado_por?: string | null }
        Update: { cuit?: string; razon_social?: string; domicilio?: string; condicion?: "monotributo" | "exento" | "responsable_inscripto"; iva_defecto?: string; punto_venta?: number; inicio_actividades?: string | null; ingresos_brutos?: string | null; probada_en?: string | null; entorno?: "homologacion" | "produccion"; actualizado_en?: string; actualizado_por?: string | null }
        Relationships: []
      }
      facturas: {
        Row: { id: number; comercio_id: number; venta_id: number | null; devolucion_id: number | null; asociada_id: number | null; tipo: number; punto_venta: number; numero: number | null; fecha: string; total: number; doc_tipo: number; doc_nro: string; condicion_receptor: number; receptor_nombre: string | null; cuit_emisor: string; estado: "pendiente" | "emitida" | "rechazada"; cae: string | null; cae_vence: string | null; error: string | null; entorno: "homologacion" | "produccion"; autor_id: string | null; creada_en: string; emitida_en: string | null; condicion_emisor: "monotributo" | "exento" | "responsable_inscripto" | null; receptor_domicilio: string | null; neto: number | null; iva: number | null; exento: number | null; alicuotas: Json | null; renglones: Json | null; reservas: number[] | null }
        Insert: { comercio_id: number; venta_id?: number | null; devolucion_id?: number | null; asociada_id?: number | null; tipo: number; punto_venta: number; numero?: number | null; fecha: string; total: number; doc_tipo?: number; doc_nro?: string; condicion_receptor?: number; receptor_nombre?: string | null; cuit_emisor: string; estado?: "pendiente" | "emitida" | "rechazada"; cae?: string | null; cae_vence?: string | null; error?: string | null; entorno: "homologacion" | "produccion"; autor_id?: string | null; emitida_en?: string | null; condicion_emisor?: "monotributo" | "exento" | "responsable_inscripto" | null; receptor_domicilio?: string | null; neto?: number | null; iva?: number | null; exento?: number | null; alicuotas?: Json | null; renglones?: Json | null; reservas?: number[] | null }
        Update: { numero?: number | null; fecha?: string; estado?: "pendiente" | "emitida" | "rechazada"; cae?: string | null; cae_vence?: string | null; error?: string | null; emitida_en?: string | null }
        Relationships: [{ foreignKeyName: "facturas_venta_id_fkey"; columns: ["venta_id"]; isOneToOne: false; referencedRelation: "ventas"; referencedColumns: ["id"] }]
      }
      mp_cobros: {
        Row: { id: number; comercio_id: number; referencia: string; orden_id: string | null; tipo: "qr" | "point" | "online"; monto: number; estado: "creado" | "pagado" | "cancelado" | "vencido" | "rechazado" | "devuelto"; detalle: Json; venta_id: number | null; tomado_en: string | null; pago_id: string | null; medio: string | null; autor_id: string | null; creado_en: string; pagado_en: string | null }
        Insert: { comercio_id: number; referencia: string; orden_id?: string | null; tipo?: "qr" | "point" | "online"; monto: number; estado?: "creado" | "pagado" | "cancelado" | "vencido" | "rechazado" | "devuelto"; detalle?: Json; venta_id?: number | null; pago_id?: string | null; medio?: string | null; autor_id?: string | null; pagado_en?: string | null }
        Update: { orden_id?: string | null; estado?: "creado" | "pagado" | "cancelado" | "vencido" | "rechazado" | "devuelto"; detalle?: Json; venta_id?: number | null; tomado_en?: string | null; pago_id?: string | null; medio?: string | null; pagado_en?: string | null }
        Relationships: []
      }
      pagos_reserva: {
        Row: { id: number; clave: string; reserva_id: number | null; reservas: number[]; comercio_id: number; comprador_id: string | null; referencia: string; orden_id: string | null; monto: number; estado: "creando" | "retenido" | "cobrando" | "cobrado" | "por_soltar" | "soltado" | "rechazado" | "devuelto"; creado_en: string; retenido_en: string | null; codigo_ok_en: string | null; cerrado_en: string | null; nota: string | null }
        Insert: never
        Update: { orden_id?: string | null; estado?: "rechazado" | "por_soltar" | "soltado"; cerrado_en?: string | null; nota?: string | null }
        Relationships: []
      }
      caja_cierres: {
        Row: { id: number; comercio_id: number; desde: string; hasta: string; total_ventas: number; fondo_inicial: number; efectivo_esperado: number; efectivo_contado: number; deja_en_caja: number; detalle: Json; nota: string | null; autor_id: string | null; cajero: string | null }
        Insert: { comercio_id: number; desde: string; hasta?: string; total_ventas?: number; fondo_inicial?: number; efectivo_esperado?: number; efectivo_contado: number; deja_en_caja?: number; detalle?: Json; nota?: string | null; autor_id?: string }
        Update: never
        Relationships: []
      }
      tareas: {
        Row: { id: number; comercio_id: number; texto: string; momento: "abrir" | "dia" | "cerrar"; dias: number[] | null; dia_mes: number | null; rol: "dueno" | "encargado" | "empleado" | null; activa: boolean; creada_en: string }
        Insert: { comercio_id: number; texto: string; momento?: "abrir" | "dia" | "cerrar"; dias?: number[] | null; dia_mes?: number | null; rol?: "dueno" | "encargado" | "empleado" | null; activa?: boolean }
        Update: { texto?: string; momento?: "abrir" | "dia" | "cerrar"; dias?: number[] | null; dia_mes?: number | null; rol?: "dueno" | "encargado" | "empleado" | null; activa?: boolean }
        Relationships: []
      }
      tareas_hechas: {
        Row: { id: number; comercio_id: number; tarea_id: number; dia: string; hecha_por: string | null; quien: string | null; hecha_en: string }
        Insert: { comercio_id: number; tarea_id: number; dia: string; hecha_por?: string; quien?: string | null }
        Update: never
        Relationships: []
      }
      suscripciones_push: {
        Row: { auth: string; creada_en: string; endpoint: string; id: number; p256dh: string; usuario_id: string }
        Insert: { auth: string; creada_en?: string; endpoint: string; id?: never; p256dh: string; usuario_id: string }
        Update: { auth?: string; creada_en?: string; endpoint?: string; id?: never; p256dh?: string; usuario_id?: string }
        Relationships: []
      }
      perfiles: {
        Row: {
          creado_en: string
          avisos_mail: "importantes" | "ninguno"
          foto_url: string | null
          id: string
          nombre: string
          rol: Database["public"]["Enums"]["rol_usuario"]
          telefono: string | null
        }
        Insert: {
          creado_en?: string
          avisos_mail?: "importantes" | "ninguno"
          foto_url?: string | null
          id: string
          nombre?: string
          rol?: Database["public"]["Enums"]["rol_usuario"]
          telefono?: string | null
        }
        Update: {
          creado_en?: string
          avisos_mail?: "importantes" | "ninguno"
          foto_url?: string | null
          id?: string
          nombre?: string
          rol?: Database["public"]["Enums"]["rol_usuario"]
          telefono?: string | null
        }
        Relationships: []
      }
      productos: {
        Row: {
          activo: boolean
          actualizado_en: string
          codigo: string | null
          comercio_id: number
          descripcion: string | null
          foto_url: string | null
          fotos: string[]
          grupo: string | null
          id: number
          marca: string | null
          material: string | null
          color: string | null
          ubicacion: string | null
          medida: string | null
          modo: Database["public"]["Enums"]["modo_stock"]
          nombre: string
          precio: number | null
          semaforo: Database["public"]["Enums"]["semaforo"] | null
          stock: number | null
          stock_minimo: number | null
          stock_maximo: number | null
          proveedor_id: number | null
          unidad: "unidad" | "kg" | "metro" | "litro"
          iva: string | null
        }
        Insert: {
          activo?: boolean
          actualizado_en?: string
          codigo?: string | null
          comercio_id: number
          descripcion?: string | null
          foto_url?: string | null
          fotos?: string[]
          grupo?: string | null
          id?: never
          marca?: string | null
          material?: string | null
          color?: string | null
          ubicacion?: string | null
          medida?: string | null
          modo?: Database["public"]["Enums"]["modo_stock"]
          nombre: string
          precio?: number | null
          semaforo?: Database["public"]["Enums"]["semaforo"] | null
          stock?: number | null
          stock_minimo?: number | null
          stock_maximo?: number | null
          proveedor_id?: number | null
          unidad?: "unidad" | "kg" | "metro" | "litro"
          iva?: string | null
        }
        Update: {
          activo?: boolean
          actualizado_en?: string
          codigo?: string | null
          comercio_id?: number
          descripcion?: string | null
          foto_url?: string | null
          fotos?: string[]
          grupo?: string | null
          id?: never
          marca?: string | null
          material?: string | null
          color?: string | null
          ubicacion?: string | null
          medida?: string | null
          modo?: Database["public"]["Enums"]["modo_stock"]
          nombre?: string
          precio?: number | null
          semaforo?: Database["public"]["Enums"]["semaforo"] | null
          stock?: number | null
          stock_minimo?: number | null
          stock_maximo?: number | null
          proveedor_id?: number | null
          unidad?: "unidad" | "kg" | "metro" | "litro"
          iva?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "productos_comercio_id_fkey"
            columns: ["comercio_id"]
            isOneToOne: false
            referencedRelation: "comercios"
            referencedColumns: ["id"]
          },
        ]
      }
      resenas: {
        Row: {
          autor_foto_url: string | null
          autor_id: string
          autor_nombre: string
          comercio_id: number
          creada_en: string
          estrellas: number
          id: number
          reserva_id: number
          respondida_en: string | null
          respuesta: string | null
          respuesta_borrada_en: string | null
          texto: string | null
        }
        Insert: {
          autor_foto_url?: string | null
          autor_id?: string
          autor_nombre: string
          comercio_id: number
          creada_en?: string
          estrellas: number
          id?: never
          reserva_id: number
          respondida_en?: string | null
          respuesta?: string | null
          respuesta_borrada_en?: string | null
          texto?: string | null
        }
        Update: {
          autor_foto_url?: string | null
          autor_id?: string
          autor_nombre?: string
          comercio_id?: number
          creada_en?: string
          estrellas?: number
          id?: never
          reserva_id?: number
          respondida_en?: string | null
          respuesta?: string | null
          respuesta_borrada_en?: string | null
          texto?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "resenas_autor_id_fkey"
            columns: ["autor_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resenas_comercio_id_fkey"
            columns: ["comercio_id"]
            isOneToOne: false
            referencedRelation: "comercios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resenas_reserva_id_fkey"
            columns: ["reserva_id"]
            isOneToOne: true
            referencedRelation: "reservas"
            referencedColumns: ["id"]
          },
        ]
      }
      reserva_alternativas: {
        Row: {
          producto_id: number
          reserva_id: number
        }
        Insert: {
          producto_id: number
          reserva_id: number
        }
        Update: {
          producto_id?: number
          reserva_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "reserva_alternativas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reserva_alternativas_reserva_id_fkey"
            columns: ["reserva_id"]
            isOneToOne: false
            referencedRelation: "reservas"
            referencedColumns: ["id"]
          },
        ]
      }
      reservas: {
        Row: {
          actualizada_en: string
          cantidad: number
          comercio_id: number
          comprador_id: string
          creada_en: string
          motivo_comercio: string | null
          nota: string | null
          reprogramada_en: string | null
          reprogramar_hasta: string | null
          retiro_hasta: string | null
          pedido: number | null
          retiro_ya: boolean
          recordada_en: string | null
          reclamo: string | null
          reclamo_en: string | null
          retiro_sin_codigo: string | null
          descuento: number
          promo: string | null
          estado: Database["public"]["Enums"]["estado_reserva"]
          id: number
          medio_pago: Database["public"]["Enums"]["medio_pago"]
          precio_unitario: number | null
          producto_id: number | null
          producto_nombre: string
          producto_original_id: number | null
          retiro: string
        }
        Insert: {
          actualizada_en?: string
          cantidad: number
          comercio_id: number
          comprador_id?: string
          creada_en?: string
          motivo_comercio?: string | null
          nota?: string | null
          reprogramada_en?: string | null
          reprogramar_hasta?: string | null
          retiro_hasta?: string | null
          pedido?: number | null
          retiro_ya?: boolean
          recordada_en?: string | null
          reclamo?: string | null
          reclamo_en?: string | null
          retiro_sin_codigo?: string | null
          descuento?: number
          promo?: string | null
          estado?: Database["public"]["Enums"]["estado_reserva"]
          id?: never
          medio_pago?: Database["public"]["Enums"]["medio_pago"]
          precio_unitario?: number | null
          producto_id?: number | null
          producto_nombre: string
          producto_original_id?: number | null
          retiro: string
        }
        Update: {
          actualizada_en?: string
          cantidad?: number
          comercio_id?: number
          comprador_id?: string
          creada_en?: string
          motivo_comercio?: string | null
          nota?: string | null
          reprogramada_en?: string | null
          reprogramar_hasta?: string | null
          retiro_hasta?: string | null
          pedido?: number | null
          retiro_ya?: boolean
          recordada_en?: string | null
          reclamo?: string | null
          reclamo_en?: string | null
          retiro_sin_codigo?: string | null
          descuento?: number
          promo?: string | null
          estado?: Database["public"]["Enums"]["estado_reserva"]
          id?: never
          medio_pago?: Database["public"]["Enums"]["medio_pago"]
          precio_unitario?: number | null
          producto_id?: number | null
          producto_nombre?: string
          producto_original_id?: number | null
          retiro?: string
        }
        Relationships: [
          {
            foreignKeyName: "reservas_comercio_id_fkey"
            columns: ["comercio_id"]
            isOneToOne: false
            referencedRelation: "comercios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservas_comprador_id_fkey"
            columns: ["comprador_id"]
            isOneToOne: false
            referencedRelation: "perfiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reservas_producto_original_id_fkey"
            columns: ["producto_original_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      verificaciones_comercio: {
        Row: { actualizado_en: string; comercio_id: number; cuit: string | null; foto_local_url: string | null; redes: string | null }
        Insert: { actualizado_en?: string; comercio_id: number; cuit?: string | null; foto_local_url?: string | null; redes?: string | null }
        Update: { actualizado_en?: string; comercio_id?: number; cuit?: string | null; foto_local_url?: string | null; redes?: string | null }
        Relationships: [
          {
            foreignKeyName: "verificaciones_comercio_comercio_id_fkey"
            columns: ["comercio_id"]
            isOneToOne: true
            referencedRelation: "comercios"
            referencedColumns: ["id"]
          },
        ]
      }
      vistas: {
        Row: {
          comercio_id: number
          creada_en: string
          id: number
          producto_id: number | null
        }
        Insert: {
          comercio_id: number
          creada_en?: string
          id?: never
          producto_id?: number | null
        }
        Update: {
          comercio_id?: number
          creada_en?: string
          id?: never
          producto_id?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vistas_comercio_id_fkey"
            columns: ["comercio_id"]
            isOneToOne: false
            referencedRelation: "comercios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vistas_producto_id_fkey"
            columns: ["producto_id"]
            isOneToOne: false
            referencedRelation: "productos"
            referencedColumns: ["id"]
          },
        ]
      }
      zonas: {
        Row: {
          activa: boolean
          id: string
          nombre: string
        }
        Insert: {
          activa?: boolean
          id: string
          nombre: string
        }
        Update: {
          activa?: boolean
          id?: string
          nombre?: string
        }
        Relationships: []
      }
    }
    Views: {
      saldos_clientes: {
        Row: { cliente_id: number; comercio_id: number; saldo: number; ultimo_movimiento: string | null }
        Relationships: []
      }
    }
    Functions: {
      responder_resena: { Args: { p_resena: number; p_texto: string }; Returns: undefined }
      responder_pregunta: { Args: { p_pregunta: number; p_texto: string }; Returns: undefined }
      dar_de_baja_mi_comercio: { Args: { p_motivo: string; p_comercio?: number | null }; Returns: number }
      precio_con_promo: { Args: { p_producto: number; p_cantidad: number }; Returns: { precio_unitario: number | null; descuento: number; promo: string | null }[] }
      problema_texto: { Args: { p_texto: string; p_nivel: string }; Returns: string | null }
      preparar_pago_reserva: { Args: { p_reserva: number; p_comprador: string }; Returns: Database["public"]["Tables"]["pagos_reserva"]["Row"] }
      anotar_retencion: { Args: { p_pago: number; p_orden: string }; Returns: boolean }
      terminar_cobro: { Args: { p_pago: number; p_cobrado: boolean; p_nota?: string }; Returns: undefined }
      anotar_cobro_indebido: { Args: { p_pago: number; p_devuelto: boolean }; Returns: undefined }
      acepta_pago_online: { Args: { p_comercio: number }; Returns: boolean }
      confirmar_retiro: { Args: { p_reserva: number; p_codigo: string }; Returns: string | null }
      entregar_sin_codigo: { Args: { p_reserva: number; p_motivo: string }; Returns: undefined }
      reclamar_retiro: { Args: { p_reserva: number; p_texto: string }; Returns: undefined }
      reprogramar_retiro: { Args: { p_reserva: number; p_retiro: string }; Returns: undefined }
      reservar_pedido: { Args: { p_items: { producto: number; cantidad: number }[]; p_retiro: string; p_ya?: boolean; p_nota?: string | null }; Returns: number }
      marcar_no_vino: { Args: { p_reserva: number }; Returns: undefined }
      usuarios_para_admin: {
        Args: never;
        Returns: {
          id: string;
          email: string;
          nombre: string;
          rol: "comprador" | "comerciante";
          telefono: string | null;
          foto_url: string | null;
          avisos_mail: string;
          creado_en: string;
          mail_confirmado: boolean;
          ultimo_ingreso: string | null;
          comercio_id: number | null;
          comercio_nombre: string | null;
          comercio_estado: "publicado" | "en_revision" | "rechazado" | "dado_de_baja" | null;
          reservas: number;
          retiradas: number;
          es_admin: boolean;
        }[];
      }
      cancelar_reprogramada: { Args: { p_reserva: number; p_motivo: string }; Returns: undefined }
      precio_vigente: { Args: { p_producto: number }; Returns: number | null }
      reactivar_mi_comercio: { Args: never; Returns: undefined }
      pasar_a_comerciante: { Args: never; Returns: undefined }
      corregir_busqueda: { Args: { p_texto: string }; Returns: string | null }
      mis_preguntas: { Args: { p_producto: number }; Returns: number[] }
      guardar_suscripcion_push: { Args: { p_endpoint: string; p_p256dh: string; p_auth: string }; Returns: undefined }
      pagar_proveedor: { Args: { p_comercio: number; p_proveedor: number | null; p_monto: number; p_medio: string; p_caja?: boolean; p_compra?: number | null; p_deuda?: number | null; p_nota?: string | null }; Returns: number }
      anotar_deuda_proveedor: { Args: { p_comercio: number; p_proveedor: number; p_monto: number; p_vence?: string | null; p_nota?: string | null }; Returns: undefined }
      borrar_de_proveedor: { Args: { p_id: number }; Returns: boolean }
      tiempo_de_respuesta: { Args: { p_comercio: number }; Returns: number | null }
      dias_cerrados: {
        Args: { p_comercio: number; p_desde: string; p_hasta: string }
        Returns: { fecha: string; motivo: string }[]
      }
      aceptar_reserva: { Args: { p_reserva: number }; Returns: undefined }
      pedir_mercaderia: { Args: { p_local: number; p_a: number; p_items: Json; p_nota?: string | null }; Returns: number }
      enviar_mercaderia: { Args: { p_local: number; p_a: number; p_items: Json; p_nota?: string | null }; Returns: number }
      despachar_pedido: { Args: { p_local: number; p_pase: number; p_items: Json; p_respuesta?: string | null }; Returns: number }
      rechazar_pedido: { Args: { p_local: number; p_pase: number; p_respuesta?: string | null }; Returns: undefined }
      recibir_pase: { Args: { p_local: number; p_pase: number }; Returns: number }
      cancelar_pase: { Args: { p_local: number; p_pase: number }; Returns: undefined }
      copiar_estructura: { Args: { p_origen: number; p_destino: number }; Returns: Json }
      mostrar_sucursales: { Args: { p_locales: number[] }; Returns: undefined }
      otras_sucursales: { Args: { p_local: number }; Returns: { id: number; nombre: string; direccion: string }[] }
      mercaderia_de: { Args: { p_local: number; p_otra: number }; Returns: { id: number; nombre: string; marca: string | null; medida: string | null; color: string | null; codigo: string | null; stock: number | null; exacto: boolean; unidad: "unidad" | "kg" | "metro" | "litro" }[] }
      copiar_catalogo: { Args: { p_origen: number; p_destino: number }; Returns: number }
      guardar_receta: { Args: { p_producto: number; p_forma: string; p_rinde: number; p_items: Json }; Returns: undefined }
      borrar_receta: { Args: { p_producto: number }; Returns: undefined }
      elaborar: { Args: { p_producto: number; p_cantidad: number; p_igual?: boolean }; Returns: Json }
      deshacer_elaboracion: { Args: { p_elaboracion: number }; Returns: undefined }
      registrar_perdida: { Args: { p_producto: number; p_cantidad: number; p_tipo: string; p_nota?: string | null }; Returns: number | null }
      borrar_mi_cuenta: { Args: never; Returns: undefined }
      cancelar_reserva: { Args: { p_reserva: number }; Returns: undefined }
      comercios_cercanos: {
        Args: {
          p_busqueda?: string
          p_lat: number
          p_lng: number
          p_radio_km?: number
        }
        Returns: {
          direccion: string
          distancia_km: number
          id: number
          lat: number
          lng: number
          logo_url: string | null
          nombre: string
          rubro: string
          whatsapp: string
          zona_id: string
        }[]
      }
      comercios_para_revisar: {
        Args: never
        Returns: {
          aprobado: boolean
          con_horario: boolean
          creado_en: string
          direccion: string
          dueno_email: string
          dueno_nombre: string
          dueno_telefono: string | null
          id: number
          lat: number | null
          lng: number | null
          motivo_rechazo: string | null
          nombre: string
          productos: number
          revisado_en: string | null
          rubro: string
          whatsapp: string | null
          zona: string
          logo_url: string | null
          cuit: string | null
          redes: string | null
          foto_local_url: string | null
          controles: string[] | null
          mail_confirmado: boolean
        }[]
      }
      descontar_stock: {
        Args: { p_cantidad: number; p_producto: number }
        Returns: undefined
      }
      devolver_stock: {
        Args: { p_cantidad: number; p_producto: number }
        Returns: undefined
      }
      elegir_alternativa: {
        Args: { p_producto: number; p_reserva: number }
        Returns: undefined
      }
      es_admin: { Args: never; Returns: boolean }
      es_cliente_mio: { Args: { p_perfil: string }; Returns: boolean }
      revisar_comercio: {
        Args: { p_aprobar: boolean; p_comercio: number; p_motivo?: string; p_controles?: string[] }
        Returns: undefined
      }
      pedir_cambio_nombre: { Args: { p_comercio: number; p_nombre: string }; Returns: undefined }
      cancelar_cambio_nombre: { Args: { p_comercio: number }; Returns: undefined }
      resolver_cambio_nombre: { Args: { p_cambio: number; p_aprobar: boolean; p_motivo?: string }; Returns: undefined }
      es_comerciante: { Args: never; Returns: boolean }
      espera_de: { Args: { p_producto: number }; Returns: { se_ofrece: boolean; anotado: boolean }[] }
      esperar_stock: { Args: { p_producto: number; p_quiero: boolean }; Returns: boolean }
      esperas_del_comercio: { Args: { p_comercio: number }; Returns: { producto_id: number; cuantos: number }[] }
      es_dueno: { Args: { p_comercio: number }; Returns: boolean }
      es_dueno_carpeta: { Args: { p_carpeta: string }; Returns: boolean }
      invitar_miembro: { Args: { p_comercio: number; p_email: string; p_rol: string; p_permisos: string[] }; Returns: string }
      cambiar_miembro: { Args: { p_miembro: number; p_rol: string; p_permisos: string[] }; Returns: undefined }
      quitar_miembro: { Args: { p_miembro: number }; Returns: undefined }
      cancelar_invitacion: { Args: { p_invitacion: number }; Returns: undefined }
      equipo_de: {
        Args: { p_comercio: number }
        Returns: { id: number; tipo: "miembro" | "invitacion"; nombre: string | null; email: string; rol: "encargado" | "empleado"; permisos: string[]; desde: string }[]
      }
      puede_en: { Args: { p_comercio: number; p_permiso: string }; Returns: boolean }
      registrar_venta: {
        Args: { p_comercio: number; p_items: Json; p_medio: string; p_cliente?: number | null; p_absorbido?: number; p_lista?: number | null; p_medio2?: string | null; p_monto2?: number | null }
        Returns: { venta_id: number; numero: number; total: number; faltantes: number }[]
      }
      guardar_presupuesto: { Args: { p_comercio: number; p_id: number | null; p_datos: Json; p_items: Json }; Returns: { id: number; numero: number }[] }
      presupuesto_vendido: { Args: { p_id: number; p_venta: number }; Returns: undefined }
      cancelar_presupuesto: { Args: { p_id: number; p_cancelar: boolean }; Returns: undefined }
      ver_presupuesto: { Args: { p_enlace: string }; Returns: Json }
      mis_ingresos: { Args: Record<string, never>; Returns: { comercio_id: number; nombre: string; direccion: string; puede: boolean; hasta: string | null; abre: string | null }[] }
      horario_del_equipo: { Args: { p_comercio: number }; Returns: boolean }
      fijar_horario_equipo: { Args: { p_comercio: number; p_activo: boolean }; Returns: undefined }
      crear_codigo_ingreso: { Args: { p_comercio: number; p_horas: number }; Returns: string }
      cancelar_ingreso: { Args: { p_id: number }; Returns: undefined }
      entrar_fuera_de_hora: { Args: { p_comercio: number; p_codigo: string }; Returns: string | null }
      guardar_encargo: { Args: { p_comercio: number; p_id: number | null; p_datos: Json; p_items: Json }; Returns: { id: number; numero: number }[] }
      mover_encargo: { Args: { p_id: number; p_estado: string; p_repartidor?: string | null }; Returns: undefined }
      cobrar_encargo: {
        Args: { p_encargo: number; p_entregado: boolean; p_items: Json; p_medio: string; p_cliente?: number | null; p_absorbido?: number; p_lista?: number | null; p_medio2?: string | null; p_monto2?: number | null }
        Returns: { venta_id: number; numero: number; total: number; faltantes: number }[]
      }
      anular_venta: { Args: { p_venta: number }; Returns: undefined }
      estado_turno: { Args: { p_comercio: number }; Returns: Json }
      abrir_turno: { Args: { p_comercio: number; p_cajero: string; p_fondo: number }; Returns: number }
      cerrar_turno: { Args: { p_turno: number; p_contado: number; p_deja: number; p_nota?: string; p_sigue?: string }; Returns: { cierre_id: number; esperado: number; diferencia: number }[] }
      movimiento_turno: { Args: { p_comercio: number; p_tipo: string; p_monto: number; p_concepto: string }; Returns: undefined }
      anotar_cajon: { Args: { p_comercio: number }; Returns: undefined }
      // Códigos y registro (supabase/44_codigos_registro_y_caja.sql).
      estado_codigos: { Args: { p_comercio: number }; Returns: Json }
      desbloquear: { Args: { p_comercio: number; p_codigo: string }; Returns: { rol: "dueno" | "encargado"; hasta: string }[] }
      bloquear: { Args: { p_comercio: number }; Returns: undefined }
      fijar_codigo: { Args: { p_comercio: number; p_rol: string; p_codigo: string | null }; Returns: undefined }
      fijar_exigir: { Args: { p_comercio: number; p_acciones: string[] }; Returns: undefined }
      aplicar_conteo: { Args: { p_comercio: number; p_items: Json }; Returns: { cambiados: number; iguales: number }[] }
      mp_conexion: { Args: { p_comercio: number }; Returns: { conectada: boolean; mp_usuario: number; conectada_en: string }[] }
      personas_comercio: { Args: { p_comercio: number }; Returns: { usuario_id: string; nombre: string; rol: string }[] }
      retirar_vencimiento: { Args: { p_id: number; p_tirar?: boolean; p_cantidad?: number | null }; Returns: undefined }
      devolver_venta: { Args: { p_venta: number; p_items: Json; p_medio: string; p_motivo?: string | null }; Returns: { devolucion_id: number; total: number }[] }
      cambiar_productos: { Args: { p_venta: number; p_items: Json; p_nuevos: Json; p_medio: string; p_motivo?: string | null }; Returns: { numero: number; devuelto: number; total: number; absorbido: number; faltantes: number }[] }
      registrar_compra: { Args: { p_comercio: number; p_proveedor: number | null; p_remito: string; p_items: Json; p_factura?: Json }; Returns: number }
      guardar_factura_compra: { Args: { p_compra: number; p_remito: string; p_factura: Json }; Returns: undefined }
      cobrar_cliente: { Args: { p_cliente: number; p_monto: number; p_medio: string; p_nota?: string | null }; Returns: undefined }
      // Consultas rápidas del panel (supabase/33_consultas_rapidas.sql).
      cuantos_reponer: { Args: { p_comercio: number }; Returns: number }
      dar_acceso_contador: { Args: { p_comercio: number; p_nombre: string; p_hash: string }; Returns: undefined }
      sacar_acceso_contador: { Args: { p_id: number }; Returns: undefined }
      costos_al: { Args: { p_comercio: number; p_hasta: string }; Returns: { producto_id: number; costo_unitario: number }[] }
      ultimos_costos: { Args: { p_comercio: number }; Returns: { producto_id: number; costo_unitario: number }[] }
      resumen_ventas: { Args: { p_comercio: number; p_desde: string; p_hasta?: string }; Returns: Json }
      deudores_comercio: { Args: { p_comercio: number }; Returns: { cliente_id: number; saldo: number; desde: string | null }[] }
      buscar_productos: {
        Args: { p_comercios: number[]; p_palabras: string[]; p_aprox?: boolean; p_limite?: number }
        Returns: Database["public"]["Tables"]["productos"]["Row"][]
      }
      estadisticas_comercio: {
        Args: { p_comercio: number; p_desde?: string }
        Returns: {
          promedio_estrellas: number
          total_resenas: number
          total_reservas: number
          total_retiradas: number
          total_vistas: number
        }[]
      }
      marcar_retirada: { Args: { p_reserva: number }; Returns: undefined }
      ofrecer_alternativas: {
        Args: { p_productos: number[]; p_reserva: number }
        Returns: undefined
      }
      rechazar_reserva: { Args: { p_reserva: number }; Returns: undefined }
      vencer_reservas: { Args: { p_horas?: number }; Returns: number }
    }
    Enums: {
      estado_reserva:
        | "pendiente"
        | "alternativa"
        | "aceptada"
        | "retirada"
        | "no_retirada"
        | "rechazada"
        | "cancelada"
        | "vencida"
      medio_pago: "local" | "online"
      modo_stock: "exacto" | "semaforo" | "consultar" | "pedido"
      rol_usuario: "comprador" | "comerciante"
      semaforo: "hay" | "poco" | "no"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type Publico = Database["public"]

export type Tabla<T extends keyof Publico["Tables"]> = Publico["Tables"][T]["Row"]
export type TablesInsert<T extends keyof Publico["Tables"]> = Publico["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof Publico["Tables"]> = Publico["Tables"][T]["Update"]
export type Enum<T extends keyof Publico["Enums"]> = Publico["Enums"][T]
export type ComercioCercano = Publico["Functions"]["comercios_cercanos"]["Returns"][number]
