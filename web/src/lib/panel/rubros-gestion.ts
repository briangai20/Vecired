// "Sugerencias" de Mi gestión: qué panel le conviene a cada rubro. Las funciones
// marcadas con `todos` en modulos.ts vienen siempre; acá va lo propio de cada uno.
// Al sumar una función que no es para todos, agregarla a los rubros que les sirva.

export const GRUPOS_RUBRO = ["Alimentos y bebidas", "Casa y construcción", "Ropa y costura", "Salud y belleza", "Mascotas y campo", "Librería, regalos y tiempo libre", "Tecnología", "Autos, motos y bicis"] as const;
export type GrupoRubro = (typeof GRUPOS_RUBRO)[number];

export type RubroGestion = {
  id: string;
  nombre: string;
  icono: string;
  grupo: GrupoRubro;
  claves: string[]; // cómo lo escriben en su comercio (sin tildes); también sirven para buscarlo
  para: string; // por qué ese panel, en una frase
  con: string[]; // funciones además de las de todos
  sin?: string[]; // de las de todos, las que no le sirven
};

const ALMACEN = ["ticket", "turnos", "peso", "redondeo", "promos", "maximo", "vencimientos", "perdidas"];
const FRESCOS = [...ALMACEN, "balanza", "encargos"];
const COCINA = ["ticket", "redondeo", "recetas", "encargos", "promos", "vencimientos", "perdidas"];
const SIN_COCINA = ["cambios", "espera"]; // lo que se prepara en el día no se cambia ni se espera
const OBRA = ["peso", "redondeo", "presupuestos", "listas"];
const MASCOTAS = ["peso", "redondeo", "promos", "maximo", "vencimientos", "perdidas"];

const r = (grupo: GrupoRubro, id: string, nombre: string, icono: string, claves: string[], con: string[], para: string, sin?: string[]): RubroGestion => ({ id, nombre, icono, grupo, claves, para, con, sin });

const [COMIDA, CASA, ROPA, SALUD, CAMPO, LIBRE, TECNO, RODADOS] = GRUPOS_RUBRO;

export const RUBROS_GESTION: RubroGestion[] = [
  r(COMIDA, "almacen", "Almacén", "🛒", ["almacen", "despens", "provision"], ALMACEN, "Venta rápida con ticket, productos sueltos por peso, aviso de vencimientos y fiado ordenado."),
  r(COMIDA, "kiosco", "Kiosco", "🍬", ["kiosc", "kiosk", "quiosc", "drugstore", "golosin"], ALMACEN, "Cobro rápido con lo más vendido a mano, turnos por cajero, promos y vencimientos."),
  r(COMIDA, "supermercado", "Supermercado", "🏬", ["mercado", "autoservicio"], [...ALMACEN, "balanza", "tareas"], "Turnos por cajero, etiquetas de balanza, stock máximo y tareas para el equipo."),
  r(COMIDA, "fiambreria", "Fiambrería", "🧀", ["fiambr", "quesos", "queseria"], [...FRESCOS, "recetas"], "Venta por peso con etiquetas de balanza, picadas y sándwiches con sus ingredientes, y pedidos."),
  r(COMIDA, "carniceria", "Carnicería", "🥩", ["carnicer", "frigorific"], FRESCOS, "Venta por kilo con etiquetas de balanza, pedidos con envío, pérdidas y vencimientos."),
  r(COMIDA, "polleria", "Pollería y granja", "🐔", ["poller", "granja"], FRESCOS, "Venta por kilo con etiquetas de balanza, pedidos con envío, pérdidas y vencimientos."),
  r(COMIDA, "pescaderia", "Pescadería", "🐟", ["pescader"], FRESCOS, "Venta por kilo con etiquetas de balanza, pedidos con envío, pérdidas y vencimientos."),
  r(COMIDA, "verduleria", "Verdulería y frutería", "🥕", ["verduler", "fruter"], FRESCOS, "Venta por kilo, pedidos con envío, promos y control de lo que se echa a perder."),
  r(COMIDA, "panaderia", "Panadería", "🥖", ["panader", "panific"], [...FRESCOS, "recetas"], "Tandas de pan con sus ingredientes y su costo, venta por peso y pedidos para llevar."),
  r(COMIDA, "pasteleria", "Confitería y pastelería", "🎂", ["confiter", "paster", "pasteler", "reposter", "tortas"], [...COCINA, "peso", "presupuestos"], "Tortas por encargo con presupuesto, recetas con su costo y fecha de entrega.", SIN_COCINA),
  r(COMIDA, "rotiseria", "Rotisería y comidas", "🍗", ["rotiser", "comida", "viand", "empanad", "sandwich"], [...COCINA, "peso"], "Pedidos por teléfono o WhatsApp con envío, recetas con su costo y combos.", SIN_COCINA),
  r(COMIDA, "pizzeria", "Pizzería y hamburguesería", "🍕", ["pizz", "hamburgues", "lomiter"], COCINA, "Pedidos para llevar y con envío, recetas con su costo y combos.", SIN_COCINA),
  r(COMIDA, "pastas", "Casa de pastas", "🍝", ["pastas"], [...COCINA, "peso"], "Pastas por kilo, recetas con su costo y pedidos para el fin de semana.", SIN_COCINA),
  r(COMIDA, "heladeria", "Heladería", "🍦", ["heladeri", "helados"], [...COCINA, "peso", "turnos"], "Helado por kilo, envíos, turnos por cajero y recetas con su costo.", SIN_COCINA),
  r(COMIDA, "cafeteria", "Cafetería y restaurante", "☕", ["cafe", "restaur", "restobar", "parrill"], [...COCINA, "turnos", "tareas"], "Pedidos para llevar, recetas con su costo, turnos por cajero y tareas del equipo.", SIN_COCINA),
  r(COMIDA, "dietetica", "Dietética", "🌰", ["dietetic", "naturista", "granel"], [...ALMACEN, "balanza"], "Venta a granel por peso, vencimientos y stock máximo para no comprar de más."),
  r(COMIDA, "vinoteca", "Vinoteca y bebidas", "🍷", ["vinotec", "vinos", "vineri", "bebida", "licorer", "cervec"], ["ticket", "redondeo", "promos", "listas", "encargos", "maximo", "perdidas"], "Promos por caja, precio especial para bares y eventos, y pedidos con envío."),
  r(COMIDA, "distribuidora", "Distribuidora y mayorista", "🚚", ["distribuid", "mayorista"], ["presupuestos", "listas", "encargos", "maximo", "vencimientos", "perdidas", "tareas"], "Listas de precios por cliente, presupuestos, pedidos con reparto y cuentas corrientes."),

  r(CASA, "ferreteria", "Ferretería", "🔧", ["ferret", "buloner"], OBRA, "Presupuestos con tu logo, precio para gremio y venta por metro o por kilo."),
  r(CASA, "pintureria", "Pinturería", "🎨", ["pintur"], OBRA, "Presupuestos de obra, precio para pintores y venta por litro."),
  r(CASA, "herrajes", "Herrajes y cerrajería", "🔩", ["herraj", "cerrajer"], OBRA, "Presupuestos, precio para carpinteros y venta por metro."),
  r(CASA, "corralon", "Corralón y materiales", "🧱", ["corralon", "construccion", "materiales de"], [...OBRA, "encargos", "tareas"], "Presupuestos de obra, entregas a domicilio, precio para constructores y cuentas corrientes."),
  r(CASA, "electricidad", "Electricidad e iluminación", "💡", ["electricid", "iluminac", "electricos"], OBRA, "Cable por metro, presupuestos y precio para electricistas."),
  r(CASA, "sanitarios", "Sanitarios y gas", "🚿", ["sanitario", "plomer", "griferi"], OBRA, "Presupuestos, precio para gasistas y plomeros, y caños por metro."),
  r(CASA, "maderera", "Maderera", "🪵", ["maderer", "aserrader", "melamin"], [...OBRA, "encargos"], "Venta por metro, presupuestos de cortes, entregas y precio para carpinteros."),
  r(CASA, "bazar", "Bazar y decoración", "🍽️", ["bazar", "decorac"], ["redondeo", "promos", "presupuestos", "perdidas"], "Combos y promos, control de roturas y presupuestos."),
  r(CASA, "muebleria", "Mueblería y colchonería", "🛋️", ["mueble", "colchon"], ["presupuestos", "encargos", "promos"], "Presupuestos con tu logo y entregas a domicilio con fecha."),
  r(CASA, "electrodomesticos", "Electrodomésticos", "📺", ["electrodomest"], ["presupuestos", "encargos", "promos"], "Presupuestos, entregas a domicilio y promos."),
  r(CASA, "limpieza", "Artículos de limpieza", "🧽", ["limpieza"], ["peso", "redondeo", "promos", "listas", "presupuestos", "maximo"], "Productos sueltos por litro, precio para empresas y consorcios, y promos."),
  r(CASA, "vivero", "Vivero y jardín", "🌱", ["vivero", "jardiner"], ["peso", "redondeo", "promos", "presupuestos", "encargos", "perdidas"], "Tierra y semillas a granel, presupuestos de jardín, envíos y pérdidas de plantas."),
  r(CASA, "floreria", "Florería", "💐", ["florer", "floris", "flores"], ["encargos", "promos", "presupuestos", "perdidas"], "Ramos por encargo con envío, presupuestos para eventos y control de pérdidas."),

  r(ROPA, "indumentaria", "Ropa e indumentaria", "👕", ["ropa", "indumentari", "lencer", "moda"], ["promos", "listas"], "Cambios en un solo paso, promos y precio para revendedores."),
  r(ROPA, "zapateria", "Zapatería", "👟", ["calzad", "zapater", "zapatill"], ["promos"], "Cambios en un solo paso, promos y aviso cuando vuelve un talle."),
  r(ROPA, "merceria", "Mercería", "🧵", ["merceri", "lanas", "laneri"], ["peso", "redondeo", "presupuestos", "promos", "listas"], "Cintas y telas por metro, precio para modistas y presupuestos."),
  r(ROPA, "telas", "Telas y cortinas", "🪡", ["telas", "textil", "cortin"], ["peso", "redondeo", "presupuestos", "promos", "listas"], "Venta por metro, presupuestos de cortinas y precio para talleres."),
  r(ROPA, "accesorios", "Carteras, bijou y joyería", "👜", ["marroquiner", "carteras", "bijou", "joyer", "relojer"], ["promos", "listas"], "Cambios en un solo paso, promos y precio para revendedores."),

  r(SALUD, "farmacia", "Farmacia", "💊", ["farmac"], ["ticket", "turnos", "redondeo", "promos", "maximo", "vencimientos", "perdidas"], "Vencimientos, turnos por cajero, ticket y stock máximo."),
  r(SALUD, "perfumeria", "Perfumería y cosmética", "🧴", ["perfumer", "cosmetic", "maquillaj"], ["ticket", "promos", "listas", "vencimientos"], "Promos y combos, vencimientos y precio para peluquerías."),
  r(SALUD, "optica", "Óptica", "👓", ["optica"], ["presupuestos", "promos"], "Presupuestos de anteojos con tu logo y cuentas de clientes."),
  r(SALUD, "ortopedia", "Ortopedia", "🩼", ["ortoped"], ["presupuestos", "encargos"], "Presupuestos con tu logo y entregas a domicilio."),

  r(CAMPO, "mascotas", "Mascotas", "🐾", ["mascot", "pet shop", "petshop"], MASCOTAS, "Alimento suelto por kilo, vencimientos, promos y stock máximo."),
  r(CAMPO, "veterinaria", "Veterinaria", "🐶", ["veterinari"], MASCOTAS, "Vencimientos de medicamentos y alimentos, venta suelta por kilo y promos."),
  r(CAMPO, "forrajeria", "Forrajería", "🌾", ["forraj", "agropecuari"], [...MASCOTAS, "listas", "encargos"], "Venta por kilo o por bolsa, precio por cantidad y envíos."),

  r(LIBRE, "libreria", "Librería y papelería", "📚", ["librer", "papeler"], ["presupuestos", "promos", "listas"], "Presupuestos de listas escolares, precio para colegios y promos."),
  r(LIBRE, "imprenta", "Imprenta y fotocopias", "🖨️", ["imprent", "fotocop", "grafica"], ["presupuestos", "listas", "encargos"], "Presupuestos, trabajos por encargo con fecha y precio por cantidad."),
  r(LIBRE, "jugueteria", "Juguetería", "🧸", ["jugueter", "juguetes"], ["presupuestos", "promos"], "Cambios en un solo paso, promos y presupuestos para eventos."),
  r(LIBRE, "regaleria", "Regalería", "🎁", ["regaler", "regalos", "souvenir", "santeri"], ["promos", "presupuestos"], "Cambios en un solo paso, combos y presupuestos para eventos."),
  r(LIBRE, "cotillon", "Cotillón", "🎉", ["cotillon", "descartable"], ["peso", "redondeo", "promos", "presupuestos", "listas", "vencimientos"], "Golosinas por kilo, combos de cumpleaños y presupuestos para eventos."),
  r(LIBRE, "deportes", "Deportes y camping", "⚽", ["deport", "camping", "articulos de pesca"], ["promos", "presupuestos", "listas"], "Cambios en un solo paso, presupuestos para clubes y precio por cantidad."),
  r(LIBRE, "musica", "Instrumentos musicales", "🎸", ["musical", "instrumentos"], ["presupuestos", "promos"], "Presupuestos con tu logo y cuentas de clientes."),
  r(LIBRE, "polirrubro", "Polirrubro", "🏪", ["polirrubro", "polirubro", "multirrubro", "multirubro"], ["ticket", "peso", "redondeo", "promos", "presupuestos", "maximo", "vencimientos", "perdidas"], "Un poco de todo: venta rápida, productos sueltos, promos y vencimientos."),

  r(TECNO, "celulares", "Celulares y accesorios", "📱", ["celular", "telefoni"], ["presupuestos", "promos", "listas"], "Cambios en un solo paso, presupuestos y precio para revendedores."),
  r(TECNO, "computacion", "Computación y electrónica", "💻", ["computac", "informatic", "tecnolog", "electronic", "gamer"], ["presupuestos", "promos", "listas"], "Presupuestos de equipos con tu logo y precio para empresas."),

  r(RODADOS, "repuestos", "Repuestos y lubricentro", "🚗", ["repuesto", "autopart", "lubricent"], ["peso", "redondeo", "presupuestos", "listas"], "Presupuestos, precio para talleres y aceite suelto por litro."),
  r(RODADOS, "motos", "Motos", "🏍️", ["motos", "motocicl"], ["presupuestos", "listas", "promos"], "Presupuestos de repuestos, precio para talleres y promos."),
  r(RODADOS, "gomeria", "Gomería y neumáticos", "🛞", ["gomeri", "neumatic", "cubiertas"], ["presupuestos", "listas", "promos"], "Presupuestos, precio por juego y cuentas corrientes de empresas."),
  r(RODADOS, "bicicleteria", "Bicicletería", "🚲", ["bicicl", "rodados"], ["presupuestos", "promos"], "Presupuestos de arreglos y repuestos, y promos."),
];

// Para el que no está en la lista.
export const CON_OTRO = ["presupuestos", "promos"];
