// Campos reutilizables de cada paso
const F = { l: ["fecha", "Fecha", "date"] };
const FECHA = [["fecha", "Fecha", "date"]];
const ENTREV = [["fecha", "Fecha de la entrevista", "date"], ["entrevistador", "Nombre de quien te entrevistó", "text"]];
// Ministrantes: un campo por persona (pareja o trío). El 4.º valor = campo opcional
const MINIS = [["min1", "Ministrante 1", "text"], ["min2", "Ministrante 2", "text"], ["min3", "Ministrante 3 (solo si es trío)", "text", true]];
export const esMinis = (nombrePaso) => /ministrante/i.test(nombrePaso || "");
export const CLAVES_MINIS = ["min1", "min2", "min3"];

export const CAMINO_MUJER = [
  ["Bautismo", [["fecha", "Fecha de bautismo", "date"]]],
  ["Confirmación", [["fecha", "Fecha de confirmación", "date"]]],
  ["Entrevista con el obispo", ENTREV],
  ["Cuenta en FamilySearch", [["fecha", "Fecha en que creaste la cuenta", "date"]]],
  ["Empezar el árbol genealógico con tus antepasados", [["fecha", "Fecha en que lo empezaste", "date"]]],
  ["Hermanas ministrantes asignadas", MINIS],
  ["Charlas personalizadas para entrar al templo por primera vez", FECHA],
  ["Generar tarjetas de ordenanzas para el templo", FECHA],
  ["Entrevista para la recomendación del templo", ENTREV],
  ["Tener la recomendación del templo", FECHA]
];

export const CAMINO_HOMBRE = [
  ["Bautismo", [["fecha", "Fecha de bautismo", "date"]]],
  ["Confirmación", [["fecha", "Fecha de confirmación", "date"]]],
  ["Entrevista con el obispo", ENTREV],
  ["Sacerdocio Aarónico", [["fecha", "Fecha en que lo recibiste", "date"]]],
  ["Cuenta en FamilySearch", [["fecha", "Fecha en que creaste la cuenta", "date"]]],
  ["Empezar el árbol genealógico con tus antepasados", [["fecha", "Fecha en que lo empezaste", "date"]]],
  ["Hermanos ministrantes asignados", MINIS],
  ["Charlas personalizadas para entrar al templo por primera vez", FECHA],
  ["Generar tarjetas de ordenanzas para el templo", FECHA],
  ["Entrevista para la recomendación del templo", ENTREV],
  ["Tener la recomendación del templo", FECHA],
  ["Charlas para el Sacerdocio de Melquisedec", FECHA],
  ["Tener el Sacerdocio de Melquisedec", [["fecha", "Fecha en que lo recibiste", "date"]]]
];

export const caminoDe = (sexo) => (sexo === "hombre" ? CAMINO_HOMBRE : CAMINO_MUJER);

// ====== TEXTOS FINALES (se cambian solo aquí) ======
export const MENSAJES_FINALES = {
  mision: "¡Felicidades! Has completado tu camino. Te invitamos a prepararte para servir una misión.",
  hijos: "¡Felicidades! Has completado tu camino hacia el templo. ¡Sigue adelante con fe junto a tu familia!",
  fuera: "¡Felicidades! Has completado tu camino hacia el templo. ¡Sigue adelante con fe!"
};
const LIMITE = { hombre: 25, mujer: 29 }; // se asume incluidos

// ====== TEXTOS DEL CERTIFICADO (se cambian solo aquí) ======
export const CERTIFICADO = {
  marca: "CAMINO DE CONVENIOS HACIA EL TEMPLO",
  titulo: "Certificado de Culminación",
  otorgadoA: "Se otorga con reconocimiento a",
  texto: "por haber completado con fe y dedicación el recorrido de preparación espiritual, alcanzando la meta para entrar a la Casa del Señor.",
  organizacion: "", // opcional, ej. "Barrio Centro · Estaca Guatemala" (si queda vacío no se muestra)
  firmas: ["Obispo", "Encargados de Historia Familiar y Templo"]
};

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function edadEn(nac, ref) {
  const n = new Date(nac + "T00:00"), r = new Date(ref);
  let e = r.getFullYear() - n.getFullYear();
  if (r.getMonth() < n.getMonth() || (r.getMonth() === n.getMonth() && r.getDate() < n.getDate())) e--;
  return e;
}

export function mensajeFinal(u) {
  if (u.hijos === "si") return MENSAJES_FINALES.hijos;
  const b = new Date(u.bautismo + "T00:00");
  b.setFullYear(b.getFullYear() + 1); // edad un año después del bautismo
  return edadEn(u.nacimiento, b) <= LIMITE[u.sexo] ? MENSAJES_FINALES.mision : MENSAJES_FINALES.fuera;
}

// Devuelve el número de mes (1-12) si hoy se cumple un hito, si no 0
export function hito(bautismo) {
  if (!bautismo) return 0;
  const d = new Date(bautismo + "T00:00"), t = new Date();
  const m = (t.getFullYear() - d.getFullYear()) * 12 + t.getMonth() - d.getMonth();
  return m >= 1 && m <= 12 && t.getDate() === d.getDate() ? m : 0;
}

// ====== SEGUIMIENTO (se cambian solo aquí) ======
export const MESES_ANTIGUO = 6;   // desde 6 meses de bautizado = "Antiguo"; menos = "Reciente"
export const DIAS_ALERTA = 30;    // días sin avanzar de paso -> color naranja
export const DIAS_CRITICO = 60;   // días sin avanzar de paso -> color rojo

// Meses completos transcurridos desde una fecha "AAAA-MM-DD"
export function mesesDesde(fecha) {
  if (!fecha) return 0;
  const d = new Date(fecha + "T00:00"), t = new Date();
  let m = (t.getFullYear() - d.getFullYear()) * 12 + t.getMonth() - d.getMonth();
  if (t.getDate() < d.getDate()) m--;
  return Math.max(0, m);
}
export const esAntiguo = (bautismo) => mesesDesde(bautismo) >= MESES_ANTIGUO;
export const textoMeses = (m) => (m < 1 ? "menos de 1 mes" : m + (m === 1 ? " mes" : " meses"));

// Días desde el último paso verificado (o desde que se registró, si aún no tiene ninguno)
export function diasSinAvanzar(u) {
  const ms = (u.ultimoAvance || u.creado)?.toMillis?.();
  return ms ? Math.floor((Date.now() - ms) / 864e5) : null;
}
export const nivelDemora = (dias) => (dias == null ? "" : dias >= DIAS_CRITICO ? "crit" : dias >= DIAS_ALERTA ? "late" : "");

// ====== VALIDACIÓN DEL BAUTISMO (se cambia solo aquí) ======
export const MSG_BAUTISMO_INVALIDO = "Su registro no es válido para el registro. Por favor, comuníquese con uno de los administradores.";
export const MAX_ANIOS_BAUTISMO = 1; // el bautismo puede ser, como máximo, de hace 1 año desde el día del registro

// Fecha local "AAAA-MM-DD" (evita el desfase de zona horaria de toISOString)
export const hoy = (d = new Date()) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");

// true si la fecha de bautismo es válida respecto al día de registro (ref): ni futura, ni de hace más de 1 año
export function bautismoValido(bautismo, ref = new Date()) {
  if (!bautismo || !/^\d{4}-\d{2}-\d{2}$/.test(bautismo)) return false;
  const tope = hoy(ref);
  const min = new Date(ref); min.setFullYear(min.getFullYear() - MAX_ANIOS_BAUTISMO);
  return bautismo <= tope && bautismo >= hoy(min);
}

// ====== RITMO DEL PROCESO (se cambia solo aquí) ======
export const META_DIAS_POR_PASO = 30; // meta: 1 paso verificado cada 30 días = 100 % de ritmo

// Calcula el ritmo de una persona. ver = nº de pasos verificados; creadoMs / ultimoMs en milisegundos
export function ritmoDe(ver, total, creadoMs, ultimoMs) {
  const fin = ver >= total && ultimoMs ? ultimoMs : Date.now();     // si ya terminó, se mide hasta su último paso
  const dias = creadoMs ? Math.max(1, (fin - creadoMs) / 864e5) : null;
  if (!ver || !dias) return { dias, diasPorPaso: null, pct: null };
  const dpp = dias / ver;
  return { dias, diasPorPaso: dpp, pct: Math.min(100, Math.round((META_DIAS_POR_PASO / dpp) * 100)) };
}
export const etiquetaRitmo = (pct) => (pct == null ? "Sin datos" : pct >= 100 ? "Muy bien" : pct >= 60 ? "Buen ritmo" : "Lento");
export const claseRitmo = (pct) => (pct == null ? "" : pct >= 100 ? "ok" : pct >= 60 ? "mid" : "low");

const trato = (u) => (u.sexo === "hombre" ? "Querido hermano" : "Querida hermana");

export function waLink(num, texto) {
  return "https://wa.me/" + String(num || "").replace(/\D/g, "") + "?text=" + encodeURIComponent(texto);
}

// Estilo del mensaje de felicitación por paso: cambia "B" por "A" o "C" para probar otro (se cambia solo aquí)
export const MSG_ESTILO = "B";

export function msgPaso(u, n) {
  const nom = u.nombre ? " " + u.nombre.trim().split(" ")[0] : "";
  const def = caminoDe(u.sexo), paso = def[n - 1][0], total = def.length;
  const estilos = {
    // A: cálido y breve
    A: `${trato(u)}${nom} 🎉 ¡Te felicitamos por cumplir el paso ${n} (${paso}) en tu camino hacia el templo! 🙌 Entra a la plataforma y llena los datos de este paso para continuar.`,
    // B: más corto, con el dato clave primero (por defecto)
    B: `🎉 ${trato(u)}${nom}, ¡felicidades! Cumpliste el paso ${n} de ${total}: ${paso}. Sigue adelante en tu camino hacia el templo 🏛️💪 Entra a la plataforma y completa los datos de este paso.`,
    // C: mínimo
    C: `${trato(u)}${nom} 🎉 ¡Felicidades por el paso ${n}/${total} (${paso})! Sigue adelante hacia el templo 💪 Completa tus datos en la plataforma.`
  };
  return estilos[MSG_ESTILO] || estilos.B;
}

// Mensaje cuando un administrador atiende una solicitud de ayuda
export function msgAyuda(u, n, admin) {
  const nom = u.nombre ? " " + u.nombre.trim().split(" ")[0] : "";
  const paso = caminoDe(u.sexo)[n - 1]?.[0] || "tu camino";
  return `${trato(u)}${nom} 👋 Soy ${admin || "un administrador"} del Camino de progreso. Vimos que pediste ayuda con el paso ${n} (${paso}). ¿En qué te podemos apoyar?`;
}

export function msgCorreccion(u, n) {
  const nom = u.nombre ? " " + u.nombre : "";
  return `${trato(u)}${nom}, por motivos técnicos o de logística se modificó el paso ${n} (${caminoDe(u.sexo)[n - 1][0]}) de tu progreso en la plataforma. Te invitamos a entrar y revisar tu avance. ¡Gracias por tu comprensión!`;
}

export function msgHito(u, m) {
  const nom = u.nombre ? " " + u.nombre : "";
  return `${trato(u)}${nom}, ¡hoy cumples ${m} ${m === 1 ? "mes" : "meses"} desde tu bautismo! Te felicitamos y te animamos a seguir adelante en tu camino hacia el templo.`;
}

const INFO = [
  [/charlas para el sacerdocio/i, "Charlas Melquisedec", "📖"], [/melquisedec/i, "Sacerdocio Melquisedec", "✨"],
  [/bautismo/i, "Bautismo", "💧"], [/confirmaci/i, "Confirmación", "🕊️"], [/entrevista con el obispo/i, "Entrevista Obispo", "🤝"],
  [/aar/i, "Sacerdocio Aarónico", "📜"], [/familysearch/i, "Cuenta FamilySearch", "💻"], [/árbol/i, "Árbol Genealógico", "🌳"],
  [/ministrante/i, "Ministrantes", "👫"], [/charlas personalizadas/i, "Charlas Templo", "⛪"], [/tarjetas/i, "Tarjetas Ordenanzas", "🗂️"],
  [/entrevista para la recomend/i, "Entrevista Recomendación", "📋"], [/tener la recomend/i, "Recomendación Templo", "🎫"]
];
export const infoPaso = (nombre) => { const x = INFO.find((i) => i[0].test(nombre)); return x ? [x[1], x[2]] : [nombre, "⭐"]; };
