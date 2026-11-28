import { auth, db } from "./config.js";
import { onAuthStateChanged, createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, sendPasswordResetEmail }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { doc, getDoc, setDoc, updateDoc, writeBatch, onSnapshot, collection, serverTimestamp }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { caminoDe, esc, edadEn, mensajeFinal, hito, infoPaso, bautismoValido, hoy, MSG_BAUTISMO_INVALIDO } from "./data.js";
import { vistaPrevia, descargarPdf, descargarImagen } from "./certificado.js";

const $app = document.getElementById("app");
const S = { user: null, perfil: null, admin: null, pasos: {}, listo: false };
let unsub = null;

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
  S.user = u; S.perfil = null; S.admin = null; S.pasos = {};
  if (u) {
    const [p, a] = await Promise.all([getDoc(doc(db, "users", u.uid)), getDoc(doc(db, "admins", u.uid))]);
    S.perfil = p.exists() ? p.data() : null;
    S.admin = a.exists() ? a.data().rol || "limitado" : null;
    S.adminNombre = a.exists() ? a.data().nombre : null;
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
  let h = `<header><h1>Camino de Progreso</h1><button class="avatar" onclick="location.hash='#/perfil'">${esc((p.nombre || "?")[0])}</button></header>
  <div class="myprog"><div class="ring" style="--p:${pct}"><em>${pct}%</em></div><div><small>Hola,</small><h2>${esc(p.nombre.split(" ")[0])}</h2><span class="t">${hechos} de ${pasos.length} pasos completados</span></div></div>`;
  if (m) h += `<div class="card fiesta"><span class="bounce">🎉</span>¡Hoy cumples ${m} ${m === 1 ? "mes" : "meses"} desde tu bautismo!</div>`;
  if (completo) {
    h += `<div class="final"><span class="trofeo">🏆</span><h2>¡Camino completado!</h2><p>${esc(mensajeFinal(p))}</p>
    <img id="cprev" alt="Vista previa de tu certificado"><button class="btn gold" id="cpdf">🎓 Descargar mi certificado</button><button class="btn sec" id="cimg">Guardar como imagen</button></div>`;
  } else if (sig) {
    const st = S.pasos[sig], [nm, ic] = infoPaso(pasos[sig - 1][0]);
    h += st?.verificado ? "" : `<div class="proxy"><i>${ic}</i><div><b>Siguiente: ${esc(nm)}</b><br>Cuando un administrador verifique este paso, se desbloqueará aquí.</div></div>`;
  }
  const filas = [];
  for (let i = 0; i < pasos.length; i += 3) filas.push(pasos.slice(i, i + 3).map((x, j) => [x[0], i + j + 1]));
  h += '<div class="snake">' + filas.map((f, r) => `<div class="srow${r % 2 ? " rev" : ""}${f.length < 2 ? " solo" : ""}">` + f.map(([nombre, n]) => {
    const ok = ver(n), est = ok ? (S.pasos[n]?.llenado ? "done" : "open") : n === sig ? "wait" : "locked", [c, ic] = infoPaso(nombre);
    const etiqueta = est === "open" ? "Llenar datos" : est === "done" ? "Completado" : est === "wait" ? "Por verificar" : "";
    return `<button class="cell ${est}" ${ok ? `onclick="location.hash='#/paso/${n}'"` : "disabled"}><span class="cdot">${est === "done" ? "✓" : est === "open" ? n : est === "wait" ? "⏳" : "🔒"}</span><span class="ccard"><i>${ic}</i>${esc(c)}${etiqueta ? `<em>${etiqueta}</em>` : ""}</span></button>`;
  }).join("") + "</div>").join("") + "</div>";
  $app.innerHTML = h;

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

// ---------- Paso ----------
function vPaso(n) {
  const p = S.perfil, def = caminoDe(p.sexo)[n - 1];
  if (!def || !S.pasos[n]?.verificado) return go("#/");
  const datos = S.pasos[n].datos || {}, fijo = !!S.pasos[n].llenado;
  const pre = (k) => datos[k] ?? (n === 1 && k === "fecha" ? p.bautismo : "");
  $app.innerHTML = `${head(`Paso ${n}`)}<h2>${esc(def[0])}</h2>
  ${def[1].map(([k, l, t]) => `<label>${esc(l)}</label><input id="f_${k}" type="${t}" value="${esc(pre(k))}" ${fijo ? "disabled" : ""}>`).join("")}
  ${fijo ? '<div class="card">🔒 Estos datos ya fueron guardados y no se pueden modificar. Si hay un error, habla con un administrador.</div>'
         : '<div class="err" id="err"></div><button class="btn" id="ok">Guardar</button>'}`;
  if (fijo) return;
  $("ok").onclick = async () => {
    const nuevo = {};
    for (const [k] of def[1]) { nuevo[k] = $("f_" + k).value.trim(); if (!nuevo[k]) return ($("err").textContent = "Completa todos los campos."); }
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
