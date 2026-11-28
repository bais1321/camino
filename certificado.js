// Genera el certificado dibujándolo en un <canvas> (sin librerías) y lo descarga como PDF o imagen.
import { CERTIFICADO } from "./data.js";

const W = 2200, H = 1700; // proporción de hoja carta horizontal (11 x 8.5 in)
const VERDE = "#134b3a", VERDE2 = "#1d6a51", ORO = "#b8923f", ORO_CL = "#d4b46a", CREMA = "#fbf7ea", TINTA = "#15281f", GRIS = "#667a72";
const SERIF = 'Georgia, "Times New Roman", "Noto Serif", serif';

export const fechaLarga = (d) => d.toLocaleDateString("es-GT", { day: "numeric", month: "long", year: "numeric" });

// Código corto y estable a partir del nombre y la fecha (no es secreto, solo da formalidad)
function codigo(nombre, fecha) {
  let h = 7;
  for (const c of nombre + fecha.toISOString().slice(0, 10)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return "CP-" + fecha.getFullYear() + "-" + h.toString(36).toUpperCase().padStart(6, "0").slice(0, 6);
}

function estrella(c, cx, cy, R, r, n = 8) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = (Math.PI * i) / n - Math.PI / 2, rad = i % 2 ? r : R;
    c[i ? "lineTo" : "moveTo"](cx + rad * Math.cos(a), cy + rad * Math.sin(a));
  }
  c.closePath();
}

function rombo(c, x, y, s) { c.beginPath(); c.moveTo(x, y - s); c.lineTo(x + s, y); c.lineTo(x, y + s); c.lineTo(x - s, y); c.closePath(); c.fill(); }

// Texto con espacio entre letras (para los rótulos en mayúsculas)
function espaciado(c, t, x, y, sp) {
  const w = [...t].reduce((s, ch) => s + c.measureText(ch).width + sp, -sp);
  let px = x - w / 2; c.textAlign = "left";
  for (const ch of t) { c.fillText(ch, px, y); px += c.measureText(ch).width + sp; }
  c.textAlign = "center";
}

function ajustar(c, t, max, tam, estilo) {
  while (tam > 40) { c.font = `${estilo} ${tam}px ${SERIF}`; if (c.measureText(t).width <= max) break; tam -= 4; }
}

function envolver(c, t, max) {
  const out = []; let l = "";
  for (const p of t.split(" ")) { const x = l ? l + " " + p : p; if (c.measureText(x).width > max && l) { out.push(l); l = p; } else l = x; }
  return l ? out.concat(l) : out;
}

// Íconos de cada paso (cuadrícula de 24x24). Se dibujan en verde; "c" = detalle en color crema.
const ICONOS = {
  "Bautismo": [["M12 2C12 2 5 10 5 15a7 7 0 0014 0C19 10 12 2 12 2z"]],
  "Confirmación": [["M22 4c-3 1-5 2-7 2-2-2-5-2-7 0 1 0 2 .3 3 1-3 1-5 4-5 7 2-2 4-2 6-2-1 2-3 3-5 4 5 1 10-1 12-6 1-2 2-4 3-6z"]],
  "Entrevista Obispo": [["M12 2L4 5v6c0 5 3.500 9 8 11 4.500-2 8-6 8-11V5z"], ["M12 17l-3.500-3.500a2.200 2.200 0 013.500-2.600 2.200 2.200 0 013.500 2.600z", "c"]],
  "Sacerdocio Aarónico": [["M12 2L4 5v6c0 5 3.500 9 8 11 4.500-2 8-6 8-11V5z"], ["M12 6v12M8 10h8", "cs"]],
  "Cuenta FamilySearch": [["M4 5h16v11H4z", "s"], ["M2 19h20", "s"]],
  "Árbol Genealógico": [["M12 2a5 5 0 00-4.500 7A4 4 0 009 16.900V21h6v-4.100A4 4 0 0016.500 9 5 5 0 0012 2z"], ["M12 21v-7M12 16l-3-3M12 15l3-3", "cs"]],
  "Ministrantes": [["M2 21v-6a3 3 0 013-3h3a3 3 0 013 3v6zM13 21v-6a3 3 0 013-3h3a3 3 0 013 3v6z"], ["M6.500 4a3 3 0 100 6 3 3 0 000-6zM17.500 4a3 3 0 100 6 3 3 0 000-6z"]],
  "Charlas Templo": [["M11 1h2v2h2v2h-2v2l6 4v11H5V11l6-4V5H9V3h2z"], ["M10 21v-5a2 2 0 014 0v5z", "c"]],
  "Tarjetas Ordenanzas": [["M3 6h18v13H3z"], ["M3 6l9 7 9-7", "cs"]],
  "Entrevista Recomendación": [["M6 4h12v17H6z", "s"], ["M9 2h6v4H9z"], ["M9 10h6M9 14h6M9 18h4", "s"]],
  "Recomendación Templo": [["M4 21V11a8 8 0 0116 0v10z", "s"], ["M8 21V12a4 4 0 018 0v9", "s"]],
  "Charlas Melquisedec": [["M3 5c3-1 6-1 9 1v15c-3-2-6-2-9-1zM21 5c-3-1-6-1-9 1v15c3-2 6-2 9-1z"]]
};

function icono(c, nombre, x, y, tam) { // x,y = esquina superior izquierda
  const partes = ICONOS[nombre];
  c.save(); c.translate(x, y); c.scale(tam / 24, tam / 24);
  if (!partes) { c.fillStyle = VERDE; estrella(c, 12, 12, 11, 4.500); c.fill(); }
  else partes.forEach(([d, m = ""]) => {
    const p = new Path2D(d), col = m.includes("c") ? CREMA : VERDE;
    c.lineWidth = 2; c.lineCap = "round"; c.lineJoin = "round";
    if (m.includes("s")) { c.strokeStyle = col; c.stroke(p); } else { c.fillStyle = col; c.fill(p); }
  });
  c.restore();
}

// Marco de tres líneas con esquinas cortadas y muesca en el centro de cada lado
function marco(c, i, mu, ancho, color) {
  const x1 = i, y1 = i, x2 = W - i, y2 = H - i, k = 34 + (150 - i) * 0.0, m = mu;
  c.strokeStyle = color; c.lineWidth = ancho; c.lineJoin = "miter";
  c.beginPath();
  c.moveTo(x1 + k, y1); c.lineTo(W / 2 - m, y1); c.lineTo(W / 2, y1 - m); c.lineTo(W / 2 + m, y1); c.lineTo(x2 - k, y1);
  c.lineTo(x2, y1 + k); c.lineTo(x2, H / 2 - m); c.lineTo(x2 + m, H / 2); c.lineTo(x2, H / 2 + m); c.lineTo(x2, y2 - k);
  c.lineTo(x2 - k, y2); c.lineTo(W / 2 + m, y2); c.lineTo(W / 2, y2 + m); c.lineTo(W / 2 - m, y2); c.lineTo(x1 + k, y2);
  c.lineTo(x1, y2 - k); c.lineTo(x1, H / 2 + m); c.lineTo(x1 - m, H / 2); c.lineTo(x1, H / 2 - m); c.lineTo(x1, y1 + k);
  c.closePath(); c.stroke();
}

// datos: { nombre, pasos: ["Bautismo", ...], fecha: Date }
export function dibujar({ nombre, pasos, fecha }) {
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const c = cv.getContext("2d"); c.textAlign = "center"; c.textBaseline = "alphabetic";

  c.fillStyle = CREMA; c.fillRect(0, 0, W, H);

  // Marco verde de tres líneas + puntos dorados en las esquinas
  marco(c, 150, 34, 8, VERDE); marco(c, 176, 24, 6, VERDE); marco(c, 200, 14, 5, VERDE);
  c.fillStyle = ORO;
  for (const [x, y] of [[100, 100], [W - 100, 100], [100, H - 100], [W - 100, H - 100]]) { c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); }
  for (const [x, y] of [[W / 2, 150 - 0], [W / 2, H - 150], [150, H / 2], [W - 150, H / 2]]) { c.beginPath(); c.arc(x, y, 8, 0, 7); c.fill(); }

  // Encabezado y título
  c.fillStyle = VERDE; ajustar(c, CERTIFICADO.marca, 1560, 82, "500"); c.fillText(CERTIFICADO.marca, W / 2, 345);
  if (CERTIFICADO.organizacion) { c.fillStyle = GRIS; c.font = `italic 34px ${SERIF}`; c.fillText(CERTIFICADO.organizacion, W / 2, 392); }
  c.fillStyle = "#101a15"; c.font = `600 128px ${SERIF}`; c.fillText(CERTIFICADO.titulo, W / 2, 500);

  c.fillStyle = TINTA; c.font = `italic 44px ${SERIF}`; c.fillText(CERTIFICADO.otorgadoA, W / 2, 585);

  // Nombre (se achica solo si es muy largo)
  c.fillStyle = "#101a15"; ajustar(c, nombre, 1560, 120, "italic 500"); c.fillText(nombre, W / 2, 712);

  c.fillStyle = TINTA; c.font = `46px ${SERIF}`;
  envolver(c, CERTIFICADO.texto.replace("{n}", pasos.length), 1480).forEach((l, i) => c.fillText(l, W / 2, 815 + i * 62));

  // Pasos en 3 columnas con su ícono
  const cols = 3, filas = Math.ceil(pasos.length / cols), pitch = 530, x0 = W / 2 - (cols * pitch) / 2 + 40, y0 = 1010;
  c.textAlign = "left"; c.font = `40px ${SERIF}`;
  pasos.forEach((p, i) => {
    const x = x0 + Math.floor(i / filas) * pitch, y = y0 + (i % filas) * 64;
    icono(c, p, x - 4, y - 42, 52);
    c.fillStyle = TINTA; c.fillText(p, x + 70, y);
  });
  c.textAlign = "center";

  // Fecha y firmas
  c.fillStyle = TINTA; c.font = `42px ${SERIF}`; c.fillText("Otorgado el " + fechaLarga(fecha), W / 2, 1362);
  c.strokeStyle = TINTA; c.lineWidth = 2;
  const firmas = CERTIFICADO.firmas;
  [[300, 900], [W - 1000, W - 300]].forEach(([a, b], i) => {
    c.beginPath(); c.moveTo(a, 1428); c.lineTo(b, 1428); c.stroke();
    c.fillStyle = TINTA; c.font = `36px ${SERIF}`; c.fillText(firmas[i] || "", (a + b) / 2, 1474);
  });
  c.fillStyle = GRIS; c.font = `26px ${SERIF}`; c.fillText("N.º " + codigo(nombre, fecha), W / 2, 1474);
  return cv;
}

const baja = (nombre) => "certificado-" + nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

let jsPdfListo = null;
const cargarJsPdf = () => window.jspdf ? Promise.resolve() : (jsPdfListo ??= new Promise((ok, ko) => {
  const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
  s.onload = ok; s.onerror = () => { jsPdfListo = null; ko(new Error("No se pudo cargar jsPDF")); }; document.head.appendChild(s);
}));

// Miniatura para mostrar en pantalla
export const vistaPrevia = (datos) => dibujar(datos).toDataURL("image/jpeg", 0.8);

export async function descargarPdf(datos) {
  const cv = dibujar(datos);
  await cargarJsPdf();
  const D = new window.jspdf.jsPDF({ orientation: "landscape", unit: "in", format: "letter" });
  D.addImage(cv.toDataURL("image/jpeg", 0.95), "JPEG", 0, 0, 11, 8.5);
  D.save(baja(datos.nombre) + ".pdf");
}

export function descargarImagen(datos) {
  dibujar(datos).toBlob((b) => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = baja(datos.nombre) + ".png";
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }, "image/png");
}
