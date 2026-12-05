import { auth, db } from "./config.js";
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc, updateDoc, writeBatch, onSnapshot, collection, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { caminoDe, esMinis, CLAVES_MINIS, waLink, esc, edadEn, mensajeFinal, hito, infoPaso, bautismoValido, hoy, MSG_BAUTISMO_INVALIDO } from "./data.js";
import { vistaPrevia, descargarPdf, descargarImagen } from "./certificado.js";

const $app = document.getElementById("app");
const S = { user: null, perfil: null, admin: null, pasos: {}, listo: false };
let unsub = null, unsubP = null;
const cerrado = {}; // avisos de felicitación ya cerrados en esta sesión

const go = (r) => (location.hash = r);
const $ = (id) => document.getElementById(id);
const head = (titulo, atras = true) =>
  `<header>${atras ? '<button class="back" onclick="history.back()">← Atrás</button>' : ""}<h1>${esc(titulo)}</h1></header>`;
const traducir = (e) => ({
  "auth/invalid-credential": "Correo o contraseña incorrectos.",
  "auth/email-already-in-use": "Ese correo ya está registrado.",
  "auth/weak-password": "La contraseña debe tener al menos 6 caracteres.",
  "auth/invalid-email": "Correo no válido."
}[e.code] || "Ocurrió un error: " + e.code);

// ---------- Sesión y datos en tiempo real ----------
onAuthStateChanged(auth, async (u) => {
  if (unsub) unsub();
  if (unsubP) unsubP(); unsubP = null;
  S.user = u; S.perfil = null; S.admin = null; S.pasos = {};
  if (u) {
    const [p, a] = await Promise.all([getDoc(doc(db, "users", u.uid)), getDoc(doc(db, "admins", u.uid))]);
    S.perfil = p.exists() ? p.data() : null;
    S.admin = a.exists() ? a.data().rol || "limitado" : null;
    S.adminNombre = a.exists() ? a.data().nombre : null;
    // Perfil en tiempo real (solicitudes, ayuda y avance); solo redibuja si cambia algo relevante
    const clave = (o) => JSON.stringify([!!o.solicitud, o.solicitud?.paso, !!o.ayuda, o.ayuda?.paso, o.ayuda?.atiende?.nombre || "", o.avance || 0, o.bautismo]);
    if (S.perfil) unsubP = onSnapshot(doc(db, "users", u.uid), (snap) => {
      if (!snap.exists()) return;
      const nuevo = snap.data(), cambio = !S.perfil || clave(nuevo) !== clave(S.perfil);
      S.perfil = nuevo;
      if (cambio && S.listo) render();
    });
    unsub = onSnapshot(collection(db, "users", u.uid, "pasos"), (qs) => {
      S.pasos = {};
      qs.forEach((d) => (S.pasos[d.id] = d.data()));
      render();
    });
  }
  S.listo = true;
  render();
});
window.addEventListener("hashchange", render);

// ---------- Router ----------
async function render() {
  if (!S.listo) return;
  const r = location.hash.replace("#/", "") || "";
  if (!S.user) return r === "registro" ? vRegistro() : r === "recuperar" ? vRecuperar() : vLogin();
  if (!S.perfil && !S.admin) return vSinPerfil();
  if (r.startsWith("admin") && S.admin) {
    const m = await import("./admin.js"); // parte 2
    return m.renderAdmin($app, S, r, go);
  }
  if (r === "perfil") return vPerfil();
  if (r.startsWith("paso/")) return vPaso(+r.split("/")[1]);
  if (S.admin && r === "") return go("#/admin");
  return vCamino();
}

// ---------- Login / registro / recuperar ----------
function vLogin() {
  $app.innerHTML = `<div class="hero"><img class="logo" src="icons/icon-192.png" alt=""><h1>Camino de progreso</h1><p>Tu camino hacia el templo, paso a paso</p></div>
  <label>Correo</label><input id="em" type="email" autocomplete="email">
  <label>Contraseña</label><input id="pw" type="password" autocomplete="current-password">
  <div class="err" id="err"></div>
  <button class="btn" id="ok">Entrar</button>
  <button class="btn sec" onclick="location.hash='#/registro'">Crear cuenta</button>
  <button class="link" onclick="location.hash='#/recuperar'">Olvidé mi contraseña</button>`;
  $("ok").onclick = async () => {
    try { await signInWithEmailAndPassword(auth, $("em").value.trim(), $("pw").value); go("#/"); }
    catch (e) { $("err").textContent = traducir(e); }
  };
}

function vRecuperar() {
  $app.innerHTML = `${head("Recuperar contraseña")}
  <label>Tu correo</label><input id="em" type="email">
  <div class="err" id="err"></div>
  <button class="btn" id="ok">Enviar enlace</button>`;
  $("ok").onclick = async () => {
    try { await sendPasswordResetEmail(auth, $("em").value.trim(), { url: location.origin + location.pathname }); $("err").style.color = "#2e7d32"; $("err").textContent = "Listo: revisa tu correo (y la carpeta de spam)."; }
    catch (e) { $("err").textContent = traducir(e); }
  };
}

function vRegistro() {
  $app.innerHTML = `${head("Crear cuenta")}
  <label>Nombre</label><input id="nom">
  <label>Correo</label><input id="em" type="email">
  <label>Contraseña (mínimo 6)</label><input id="pw" type="password">
  <label>WhatsApp (con código de país, ej. 50212345678)</label><input id="wa" type="tel">
  <label>Sexo</label><select id="sx"><option value="">Elige…</option><option value="hombre">Hombre</option><option value="mujer">Mujer</option></select>
  <label>Fecha de nacimiento</label><input id="nac" type="date">
  <label>Fecha de bautismo</label><input id="bau" type="date" max="${hoy()}">
  <label>¿Tienes hijos?</label><select id="hi"><option value="">Elige…</option><option value="si">Sí</option><option value="no">No</option></select>
  <label><input type="checkbox" id="con">Acepto que se guarden mis datos personales y recibir mensajes de WhatsApp.</label>
  <label><input type="checkbox" id="tut">Si soy menor de 18 años, un padre o tutor lo autoriza.</label>
  <div class="err" id="err"></div>
  <button class="btn" id="ok">Registrarme</button>`;
  $("ok").onclick = async () => {
    const v = (i) => $(i).value.trim();
    const d = { nombre: v("nom"), email: v("em").toLowerCase(), whatsapp: v("wa"), sexo: v("sx"), nacimiento: v("nac"), bautismo: v("bau"), hijos: v("hi") };
    const falta = Object.values(d).some((x) => !x) || !v("pw");
    if (falta) return ($("err").textContent = "Completa todos los campos.");
    if (!$("con").checked) return ($("err").textContent = "Debes aceptar el uso de tus datos.");
    if (edadEn(d.nacimiento, new Date()) < 18 && !$("tut").checked) return ($("err").textContent = "Un menor necesita permiso de un padre o tutor.");
    if (d.bautismo < d.nacimiento) return ($("err").textContent = "La fecha de bautismo no puede ser anterior al nacimiento.");
    if (!bautismoValido(d.bautismo)) return ($("err").textContent = MSG_BAUTISMO_INVALIDO); // futura o de hace más de 1 año
    try {
      const c = await createUserWithEmailAndPassword(auth, d.email, v("pw"));
      await setDoc(doc(db, "users", c.user.uid), { ...d, consentimiento: true, creado: serverTimestamp() });
      S.perfil = d; go("#/"); render();
    } catch (e) { $("err").textContent = traducir(e); }
  };
}

function vSinPerfil() {
  $app.innerHTML = `${head("Camino de progreso", false)}<div class="card">Tu cuenta no tiene perfil de participante.</div>
  <button class="btn sec" id="out">Cerrar sesión</button>`;
  $("out").onclick = () => signOut(auth);
}

// ---------- Camino ----------
let confetiHecho = false;
const prevCache = {};
function confeti() {
  const c = document.createElement("div"); c.id = "conf";
  const col = ["#d4b46a", "#1d6a51", "#e6c97f", "#7fc58f", "#fff"];
  c.innerHTML = Array.from({ length: 36 }, () => `<i style="left:${Math.random() * 100}%;background:${col[(Math.random() * col.length) | 0]};animation-duration:${2.4 + Math.random() * 2.2}s;animation-delay:${Math.random() * 1.2}s"></i>`).join("");
  document.body.appendChild(c); setTimeout(() => c.remove(), 6500);
}
const fechaFin = (pasos) => {
  const ms = Object.values(pasos).map((x) => x.verificadoEn?.toMillis?.() || 0).filter(Boolean);
  return ms.length ? new Date(Math.max(...ms)) : new Date();
};

function vCamino() {
  const p = S.perfil, pasos = caminoDe(p.sexo), ver = (n) => S.pasos[n]?.verificado;
  const hechos = pasos.filter((_, i) => ver(i + 1)).length, pct = Math.round((hechos / pasos.length) * 100), m = hito(p.bautismo);
  const completo = hechos === pasos.length;
  const sig = pasos.findIndex((_, i) => !ver(i + 1)) + 1; // primer paso aún sin verificar
  let visto = 0; try { visto = +localStorage.getItem("cvisto_" + S.user.uid) || 0; } catch {}
  const banner = !completo && hechos > 0 && hechos > Math.max(visto, cerrado[S.user.uid] || 0);
  let h = `<header><h1>Camino de Progreso</h1><button class="avatar" onclick="location.hash='#/perfil'">${esc((p.nombre || "?")[0])}</button></header>
  <div class="myprog"><div class="ring" style="--p:${pct}"><em>${pct}%</em></div><div><small>Hola,</small><h2>${esc(p.nombre.split(" ")[0])}</h2><span class="t">${hechos} de ${pasos.length} pasos completados</span></div></div>`;
  if (banner) h += `<div class="celebra" id="celeb"><button class="x" id="celx" aria-label="Cerrar">✕</button><span class="bounce">🎉</span><div><b>¡Felicidades, ${esc(p.nombre.split(" ")[0])}!</b><br>Cumpliste el paso ${hechos} de ${pasos.length}: ${esc(pasos[hechos - 1][0])}. Te invitamos a seguir adelante en tu camino hacia el templo.</div></div>`;
  if (m) h += `<div class="card fiesta"><span class="bounce">🎉</span>¡Hoy cumples ${m} ${m === 1 ? "mes" : "meses"} desde tu bautismo!</div>`;
  if (completo) {
    h += `<div class="final"><span class="trofeo">🏆</span><h2>¡Camino completado!</h2><p>${esc(mensajeFinal(p))}</p>
    <img id="cprev" alt="Vista previa de tu certificado"><button class="btn gold" id="cpdf">🎓 Descargar mi certificado</button><button class="btn sec" id="cimg">Guardar como imagen</button></div>`;
  } else if (sig) {
    const st = S.pasos[sig], [nm, ic] = infoPaso(pasos[sig - 1][0]), esMin = esMinis(pasos[sig - 1][0]);
    if (!st?.verificado) {
      const sol = p.solicitud?.paso === sig, lleno = !!st?.llenado;
      h += `<div class="proxy"><i>${ic}</i><div><b>Siguiente: ${esc(nm)}</b><br>${esMin ? (lleno ? "Ya registraste a tus ministrantes. Un administrador los revisará y te compartirá sus WhatsApp." : "Registra los nombres de tus ministrantes para que un administrador los verifique.") : "Cuando un administrador verifique este paso, se desbloqueará aquí."}</div></div><div class="acts">`;
      if (esMin && !lleno) h += `<button class="btn" onclick="location.hash='#/paso/${sig}'">👫 Ingresar mis ministrantes</button>`;
      else if (sol || (esMin && lleno)) h += `<div class="aviso ok">✅ Solicitud enviada. Un administrador la revisará pronto.</div>`;
      else h += `<button class="btn" id="solic" data-n="${sig}">✋ Ya cumplí este paso, solicito verificación</button>`;
      h += ayudaHtml(p, sig) + "</div>";
    }
  }
  const filas = [];
  for (let i = 0; i < pasos.length; i += 3) filas.push(pasos.slice(i, i + 3).map((x, j) => [x[0], i + j + 1]));
  h += '<div class="snake">' + filas.map((f, r) => `<div class="srow${r % 2 ? " rev" : ""}${f.length < 2 ? " solo" : ""}">` + f.map(([nombre, n]) => {
    const ok = ver(n), est = ok ? (S.pasos[n]?.llenado ? "done" : "open") : n === sig ? "wait" : "locked", [c, ic] = infoPaso(nombre);
    const minPend = est === "wait" && esMinis(nombre), abre = ok || minPend;
    const etiqueta = est === "open" ? "Llenar datos" : est === "done" ? "Completado" : est === "wait" ? (minPend && !S.pasos[n]?.llenado ? "Ingresar datos" : "Por verificar") : "";
    return `<button class="cell ${est}" ${abre ? `onclick="location.hash='#/paso/${n}'"` : "disabled"}><span class="cdot">${est === "done" ? "✓" : est === "open" ? n : est === "wait" ? "⏳" : "🔒"}</span><span class="ccard"><i>${ic}</i>${esc(c)}${etiqueta ? `<em>${etiqueta}</em>` : ""}</span></button>`;
  }).join("") + "</div>").join("") + "</div>";
  if (hechos > 0 && !completo) h += '<button class="btn sec" id="share">📤 Compartir mi avance</button>';
  $app.innerHTML = h;

  const sb = $("solic"); if (sb) sb.onclick = () => solicitar(+sb.dataset.n, sb);
  const ab = $("ayuda"); if (ab) ab.onclick = () => pedirAyuda(+ab.dataset.n, ab);
  const cx = $("celx"); if (cx) cx.onclick = () => {
    cerrado[S.user.uid] = hechos; try { localStorage.setItem("cvisto_" + S.user.uid, String(hechos)); } catch {}
    const el = $("celeb"); if (el) el.remove();
  };
  const sh = $("share"); if (sh) sh.onclick = async () => {
    sh.disabled = true; const t = sh.textContent; sh.textContent = "Preparando…";
    try { await compartirAvance(p.nombre.trim().split(" ")[0], hechos, pasos.length, pct); } catch (e) { if (e.name !== "AbortError") alert("No se pudo compartir: " + e.message); }
    sh.disabled = false; sh.textContent = t;
  };

  if (completo) {
    const datos = { nombre: p.nombre.trim(), pasos: pasos.map((x) => infoPaso(x[0])[0]), fecha: fechaFin(S.pasos) };
    const llave = datos.nombre + datos.fecha.getTime();
    setTimeout(() => { // se dibuja después para no frenar la pantalla
      const img = $("cprev"); if (!img) return;
      img.src = prevCache[llave] ??= vistaPrevia(datos);
    }, 50);
    const hazlo = (fn, b, txt) => async () => { b.disabled = true; b.textContent = "Preparando…"; try { await fn(datos); } catch (e) { alert("No se pudo generar el certificado: " + e.message); } b.disabled = false; b.textContent = txt; };
    $("cpdf").onclick = hazlo(descargarPdf, $("cpdf"), "🎓 Descargar mi certificado");
    $("cimg").onclick = hazlo(async (d) => descargarImagen(d), $("cimg"), "Guardar como imagen");
    if (!confetiHecho) { confetiHecho = true; confeti(); }
  } else confetiHecho = false;
}

// ---------- Solicitar verificación / pedir ayuda / compartir avance ----------
const ayudaHtml = (p, n) => p.ayuda
  ? `<div class="aviso">🙋 Pediste ayuda con el paso ${p.ayuda.paso}. ${p.ayuda.atiende ? "<b>" + esc(p.ayuda.atiende.nombre) + "</b> te atenderá por WhatsApp." : "Un administrador te escribirá por WhatsApp."}</div>`
  : `<button class="btn sec" id="ayuda" data-n="${n}">🙋 Pedir ayuda con este paso</button>`;

async function solicitar(n, b) {
  b.disabled = true;
  try { await updateDoc(doc(db, "users", S.user.uid), { solicitud: { paso: n, tipo: "verificacion", en: serverTimestamp() } }); }
  catch (e) { b.disabled = false; alert("No se pudo enviar la solicitud: " + e.code); }
}

async function pedirAyuda(n, b) {
  const t = prompt("¿En qué necesitas ayuda? (puedes dejarlo en blanco)", "");
  if (t === null) return;
  b.disabled = true;
  try { await updateDoc(doc(db, "users", S.user.uid), { ayuda: { paso: n, texto: t.trim().slice(0, 200), en: serverTimestamp() } }); }
  catch (e) { b.disabled = false; alert("No se pudo enviar el aviso: " + e.code); }
}

// Imagen de avance (PNG) para compartir o descargar
async function compartirAvance(nombre, hechos, total, pct) {
  const W = 1080, H = 1350, c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), F = "system-ui, -apple-system, 'Segoe UI', sans-serif";
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#134b3a"); g.addColorStop(1, "#0d3528");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.textAlign = "center"; x.fillStyle = "#d4b46a"; x.font = `700 54px ${F}`; x.fillText("CAMINO DE PROGRESO", W / 2, 170);
  const cx = W / 2, cy = 640, r = 290;
  x.lineWidth = 64; x.lineCap = "round";
  x.strokeStyle = "#ffffff26"; x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.stroke();
  x.strokeStyle = "#d4b46a"; x.beginPath(); x.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (pct / 100)); x.stroke();
  x.fillStyle = "#fff"; x.font = `800 170px ${F}`; x.fillText(pct + "%", cx, cy + 40);
  x.font = `500 48px ${F}`; x.fillStyle = "#ffffffcc"; x.fillText(`${hechos} de ${total} pasos`, cx, cy + 120);
  x.fillStyle = "#fff"; x.font = `700 66px ${F}`; x.fillText(nombre, cx, 1090);
  x.fillStyle = "#e6c97f"; x.font = `500 46px ${F}`; x.fillText("Avanzando hacia el templo 🏛️", cx, 1165);
  x.fillStyle = "#ffffff99"; x.font = `500 38px ${F}`; x.fillText("¡Sigue adelante! 💪", cx, 1250);
  const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
  const file = new File([blob], "mi-avance.png", { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) return navigator.share({ files: [file], text: "Mi avance en el Camino de progreso 🙌" });
  const url = URL.createObjectURL(blob), l = document.createElement("a");
  l.href = url; l.download = "mi-avance.png"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000);
}

// ---------- Paso ----------
function vPaso(n) {
  const p = S.perfil, todos = caminoDe(p.sexo), def = todos[n - 1];
  if (!def) return go("#/");
  const ver = !!S.pasos[n]?.verificado, minis = esMinis(def[0]);
  const sig = todos.findIndex((_, i) => !S.pasos[i + 1]?.verificado) + 1;
  if (!ver && !(minis && n === sig)) return go("#/"); // los ministrantes se registran ANTES de la verificación
  const datos = S.pasos[n]?.datos || {}, fijo = !!S.pasos[n]?.llenado;
  const pre = (k) => datos[k] ?? (n === 1 && k === "fecha" ? p.bautismo : "");
  const campos = minis
    ? `<div class="dup">${def[1].map(([k, l, t, opc], i) => `<div class="${i === 2 ? "full" : ""}"><label>${esc(l)}</label><input id="f_${k}" type="${t}" placeholder="Nombre completo" value="${esc(pre(k))}" ${fijo ? "disabled" : ""}></div>`).join("")}</div>`
    : def[1].map(([k, l, t]) => `<label>${esc(l)}</label><input id="f_${k}" type="${t}" value="${esc(pre(k))}" ${fijo ? "disabled" : ""}>`).join("");
  const tels = S.pasos[n]?.ministrantesTel || {};
  const wa = minis && ver ? CLAVES_MINIS.filter((k) => datos[k] && tels[k]).map((k) =>
    `<a class="btn wa" target="_blank" href="${waLink(tels[k], `Hola ${datos[k].split(" ")[0]} 👋 Soy ${p.nombre.split(" ")[0]}. Me indicaron que eres mi ministrante. ¡Gracias por tu servicio!`)}">💬 Escribir a ${esc(datos[k])}</a>`).join("") : "";
  const estado = !fijo ? '<div class="err" id="err"></div><button class="btn" id="ok">Guardar</button>'
    : minis && !ver ? '<div class="card">⏳ Un administrador revisará a tus ministrantes y te compartirá sus WhatsApp aquí.</div>'
    : '<div class="card">🔒 Estos datos ya fueron guardados y no se pueden modificar. Si hay un error, habla con un administrador.</div>';
  $app.innerHTML = `${head(`Paso ${n}`)}<h2>${esc(def[0])}</h2>${campos}${wa}${estado}${ayudaHtml(p, n)}`;
  const ab = $("ayuda"); if (ab) ab.onclick = () => pedirAyuda(n, ab);
  if (fijo) return;
  $("ok").onclick = async () => {
    const nuevo = {};
    for (const [k, , , opc] of def[1]) { nuevo[k] = $("f_" + k).value.trim(); if (!nuevo[k] && !opc) return ($("err").textContent = "Completa todos los campos."); }
    if (n === 1) {
      const reg = S.perfil.creado?.toDate ? S.perfil.creado.toDate() : new Date(); // se valida contra el día en que se registró
      if (!bautismoValido(nuevo.fecha, reg)) return ($("err").textContent = MSG_BAUTISMO_INVALIDO);
    }
    if (n === 2 && nuevo.fecha < p.bautismo) return ($("err").textContent = "La confirmación no puede ser anterior al bautismo.");
    if (!confirm("Una vez guardados, estos datos NO se podrán modificar. ¿Quieres guardarlos?")) return;
    $("ok").disabled = true;
    try {
      const bt = writeBatch(db);
      bt.set(doc(db, "users", S.user.uid, "pasos", String(n)), { datos: nuevo, llenado: true }, { merge: true });
      if (n === 1) { bt.update(doc(db, "users", S.user.uid), { bautismo: nuevo.fecha }); S.perfil.bautismo = nuevo.fecha; }
      if (minis && !ver) bt.update(doc(db, "users", S.user.uid), { solicitud: { paso: n, tipo: "ministrantes", en: serverTimestamp() } }); // aviso a los administradores
      await bt.commit();
      history.back();
    } catch (e) { $("ok").disabled = false; $("err").textContent = "No se pudo guardar: " + e.code; }
  };
}

// ---------- Perfil (solo lectura) ----------
function vPerfil() {
  const p = S.perfil, fila = (l, v) => `<label>${l}</label><input value="${esc(v)}" disabled>`;
  $app.innerHTML = `${head("Mi perfil")}
  ${fila("Nombre", p.nombre)}${fila("Correo", p.email)}${fila("WhatsApp", p.whatsapp)}${fila("Sexo", p.sexo === "hombre" ? "Hombre" : "Mujer")}
  ${fila("Fecha de nacimiento", p.nacimiento)}${fila("Fecha de bautismo", p.bautismo)}${fila("¿Tienes hijos?", p.hijos === "si" ? "Sí" : "No")}
  <div class="card">🔒 Tus datos de registro no se pueden modificar. Si hay un error, habla con un administrador.</div>
  <button class="btn red" id="out">Cerrar sesión</button>`;
  $("out").onclick = () => signOut(auth).then(() => go("#/"));
}
