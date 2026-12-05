import { db, auth } from "./config.js";
import { signOut } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { collection, collectionGroup, doc, onSnapshot, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, runTransaction, deleteField, arrayUnion, arrayRemove, serverTimestamp, query, orderBy, limit }
  from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { esMinis, CLAVES_MINIS, msgAyuda, caminoDe, CAMINO_HOMBRE, CAMINO_MUJER, esc, hito, waLink, msgPaso, msgCorreccion, msgHito, infoPaso, esAntiguo, mesesDesde, textoMeses, diasSinAvanzar, nivelDemora, MESES_ANTIGUO, bautismoValido, ritmoDe, etiquetaRitmo, claseRitmo, META_DIAS_POR_PASO } from "./data.js";
import { descargarPdf as certPdf } from "./certificado.js";

let hU = null, acts = [], busq = "", fil = "todos", abiertos = new Set(), C = null, users = {}, pasos = {}, started = null, pUid = null, uU = null, pU = null, gp = {}, gU = null, gpListo = false, gpErr = false, tab = "general", busr = "";
const fmt = (t) => (t?.toDate ? t.toDate().toLocaleDateString("es") : "");
const fmtH = (t) => (t?.toDate ? t.toDate().toLocaleString("es") : "");
const gen = () => C.S.admin === "general";
const quien = () => C.S.adminNombre || C.S.user.email;
const head = (t, atras = true) => `<header>${atras ? '<button class="back" onclick="history.back()">← Atrás</button>' : ""}<h1>${esc(t)}</h1></header>`;
const uid = () => C.r.split("/")[2];
const MSG_BAU_ADMIN = "Fecha de bautismo no válida: no puede ser futura ni de hace más de 1 año desde el registro de la persona.";
const cuenta = () => Object.values(pasos).filter((p) => p.verificado).length;

export function renderAdmin(app, S, r, go) {
  C = { app, S, r, go };
  if (started !== S.user.uid) {
    uU && uU(); hU && hU(); hU = null; acts = []; started = S.user.uid; users = {};
    gU && gU(); gU = null; gp = {}; gpListo = false; gpErr = false;
    if (S.admin === "general") hU = onSnapshot(query(collection(db, "historial"), orderBy("en", "desc"), limit(6)), (qs) => { acts = qs.docs.map((d) => d.data()); draw(); }, () => {});
    uU = onSnapshot(collection(db, "users"), (qs) => { users = {}; qs.forEach((d) => (users[d.id] = d.data())); draw(); }, () => {});
  }
  const parts = r.split("/");
  const quiere = parts[1] === "u" || parts[1] === "hist" ? parts[2] : null;
  // Todos los pasos de todos los participantes, en tiempo real, solo mientras se está en Reportes
  if (parts[1] === "reportes" && S.admin === "general" && !gU) {
    gU = onSnapshot(collectionGroup(db, "pasos"), (qs) => {
      gp = {}; qs.forEach((d) => { const id = d.ref.parent.parent.id; (gp[id] ??= {})[d.id] = d.data(); });
      gpListo = true; gpErr = false; draw();
    }, () => { gpErr = true; draw(); });
  } else if (parts[1] !== "reportes" && gU) { gU(); gU = null; gp = {}; gpListo = false; gpErr = false; }
  if (quiere !== pUid) {
    pU && pU(); pU = null; pUid = quiere; pasos = {}; abiertos.clear();
    if (quiere) pU = onSnapshot(collection(db, "users", quiere, "pasos"), (qs) => { pasos = {}; qs.forEach((d) => (pasos[d.id] = d.data())); draw(); }, () => {});
  }
  draw();
}

function draw() {
  const p = C.r.split("/")[1];
  C.app.onclick = clic;
  C.app.oninput = (e) => {
    if (e.target.id === "bus") { busq = e.target.value; document.getElementById("lst").innerHTML = filas(); }
    if (e.target.id === "busr") { busr = e.target.value; document.getElementById("lstr").innerHTML = listaHist(); }
  };
  if (p === "u") return vPersona();
  if (p === "reportes" && gen()) return vReportes();
  if (p === "hist" && gen()) return vHistPersona();
  if (p === "historial" && gen()) return vHistorial();
  vLista();
}

const txt = (x) => x.accion === "marcó" ? `${x.persona}: Paso ${x.paso} verificado por ${x.porNombre}`
  : x.accion === "quitó" ? `${x.persona}: Paso ${x.paso} quitado por ${x.porNombre}`
  : x.accion === "editó" ? `${x.persona}: ${x.paso ? "Paso " + x.paso : "Perfil"} editado por ${x.porNombre}` : `${x.porNombre} eliminó a ${x.persona}`;
const ICO = { "marcó": "✅", "quitó": "↩️", "editó": "✏️", "eliminó a": "🗑️" };
const lineaTiempo = (arr) => `<div>${arr.map((x) => `<div class="ev"><i>${ICO[x.accion] || "•"}</i><div>${esc(txt(x))}<span class="hint">${fmtH(x.en)}</span></div></div>`).join("")}</div>`;

const ini = (n) => esc(((n || "?").trim()[0] || "?").toUpperCase());
const pctDe = (a, t) => (t ? Math.min(100, Math.round((a / t) * 100)) : 0);
const estadoDe = (u) => { const t = caminoDe(u.sexo).length, a = u.avance || 0; return a >= t ? "completo" : a > 0 ? "progreso" : "nuevo"; };
const atencion = (u) => estadoDe(u) !== "completo" && !!nivelDemora(diasSinAvanzar(u));
const dots = (a, t) => '<span class="dots">' + Array.from({ length: t }, (_, i) => `<i class="${i < a ? "on" : i === a ? "cur" : ""}"></i>`).join("") + "</span>";
const toast = (m) => { const t = document.getElementById("toast"); if (!t) return; t.textContent = m; t.classList.add("on"); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove("on"), 2200); };

const tarjeta = ([id, u]) => {
  const d = caminoDe(u.sexo), t = d.length, a = Math.min(u.avance || 0, t), pc = pctDe(a, t), sg = a < t ? infoPaso(d[a][0]) : null;
  const dias = a < t ? diasSinAvanzar(u) : null, niv = nivelDemora(dias), meses = mesesDesde(u.bautismo);
  const demora = niv ? `<span class="tagd ${niv}">⏳ ${dias} días sin avanzar</span>` : "";
  return `<button class="pc${a >= t ? " fin" : ""} ${niv}" onclick="location.hash='#/admin/u/${id}'"><span class="av" style="--p:${pc}"><b>${ini(u.nombre)}</b></span>
  <span class="pinfo"><span class="pn"><b>${esc(u.nombre)}</b><em>${a}/${t}</em></span>
  <span class="hint sig">${sg ? `Siguiente: ${sg[1]} ${esc(sg[0])}` : "🏆 Camino completado"}</span>${dots(a, t)}
  <span class="hint">Bautizado hace ${textoMeses(meses)} ${demora}</span></span><span class="chev">›</span></button>`;
};

const filas = () => {
  const q = busq.toLowerCase();
  const l = Object.entries(users).filter(([, u]) => (u.nombre || "").toLowerCase().includes(q) && (fil === "todos" || (fil === "atencion" ? atencion(u) : fil === "ayuda" ? !!u.ayuda : fil === "solic" ? !!u.solicitud : fil === "sinmsg" ? (u.msgPend || []).length > 0 : estadoDe(u) === fil)));
  // más antiguos primero; los que ya terminaron al final de cada apartado
  const orden = (x, y) => (estadoDe(x[1]) === "completo") - (estadoDe(y[1]) === "completo") || (x[1].bautismo || "9").localeCompare(y[1].bautismo || "9") || (x[1].nombre || "").localeCompare(y[1].nombre || "");
  const ant = l.filter(([, u]) => esAntiguo(u.bautismo)).sort(orden), rec = l.filter(([, u]) => !esAntiguo(u.bautismo)).sort(orden);
  const grupo = (ic, t, sub, arr) => arr.length ? `<div class="grp"><div><b>${ic} ${t}</b><small>${sub}</small></div><span>${arr.length}</span></div>${arr.map(tarjeta).join("")}` : "";
  return grupo("🕰️", "Antiguos", `${MESES_ANTIGUO} meses o más desde el bautismo`, ant) + grupo("🌱", "Recientes", `Menos de ${MESES_ANTIGUO} meses desde el bautismo`, rec) || '<div class="card">Sin resultados.</div>';
};

function vLista() {
  const us = Object.values(users), hitos = us.map((u) => [u, hito(u.bautismo)]).filter((x) => x[1]);
  const n = { todos: us.length, nuevo: 0, progreso: 0, completo: 0, atencion: 0, ayuda: 0, solic: 0, sinmsg: 0 };
  us.forEach((u) => { n[estadoDe(u)]++; if (atencion(u)) n.atencion++; if (u.ayuda) n.ayuda++; if (u.solicitud) n.solic++; if ((u.msgPend || []).length) n.sinmsg++; });
  const tot = us.reduce((s, u) => s + caminoDe(u.sexo).length, 0), suma = us.reduce((s, u) => s + Math.min(u.avance || 0, caminoDe(u.sexo).length), 0), pct = tot ? Math.round((suma / tot) * 100) : 0;
  const nom = (C.S.adminNombre || "").split(" ")[0] || "Administrador";
  let h = `<div class="ahead"><div class="ah-row"><div><small>Panel de administración</small><h1>Hola, ${esc(nom)} 👋</h1></div><span class="badge dk">${gen() ? "General" : "Administrador"}</span></div>
    <div class="ah-main"><div class="ring dk lg" style="--p:${pct}"><em>${pct}%</em></div>
    <div class="ah-grid"><div><b>${n.todos}</b><span>Participantes</span></div><div><b>${n.progreso}</b><span>En camino</span></div><div><b>${n.completo}</b><span>Completaron</span></div></div></div></div>`;
  if (hitos.length) h += `<div class="card fiesta" style="text-align:left"><span class="bounce" style="text-align:center">🎉</span><b style="display:block;text-align:center">Hitos de hoy</b>${hitos.map(([u, m]) =>
    `<div class="mhit"><span><b>${esc(u.nombre)}</b><br>${m} ${m === 1 ? "mes" : "meses"} de bautismo</span><a class="btn wa sm" target="_blank" href="${waLink(u.whatsapp, msgHito(u, m))}">Felicitar</a></div>`).join("")}</div>`;
  h += bandeja();
  const chip = (k, t) => `<button class="fchip${fil === k ? " on" : ""}" data-f="${k}">${t}<b>${n[k]}</b></button>`;
  h += `<h3 class="sech">Participantes</h3><div class="fchips">${chip("todos", "Todos")}${chip("ayuda", "🙋 Ayuda")}${chip("solic", "✋ Verificación")}${chip("sinmsg", "💬 Sin mensaje")}${chip("atencion", "⏳ Atención")}${chip("progreso", "En camino")}${chip("nuevo", "Sin empezar")}${chip("completo", "Completaron 🏆")}</div>
    <div class="search"><input id="bus" placeholder="Buscar participante" value="${esc(busq)}"></div><div id="lst">${filas()}</div>`;
  if (gen() && acts.length) h += `<h3 class="sech">Actividad reciente</h3><div class="card" style="text-align:left;padding:8px 16px">${lineaTiempo(acts.slice(0, 4))}</div>`;
  h += `<h3 class="sech">Herramientas</h3><div class="tools">${gen() ? `<button class="btn sec" style="margin:0" onclick="location.hash='#/admin/reportes'">📊 Reportes</button><button class="btn sec" style="margin:0" onclick="location.hash='#/admin/historial'">📋 Actividad</button>` : ""}</div>
    <button class="btn red" data-a="out">Cerrar sesión</button>`;
  C.app.innerHTML = h;
}

// Botón de WhatsApp: si el mensaje ya se envió, queda bloqueado y muestra quién lo envió
function btnWA(m, accion, n, texto) {
  if (!m?.en) return `<button class="btn wa" data-a="${accion}" data-n="${n}">${texto}</button>`;
  const des = gen() ? `<button class="btn ghost sm" data-a="${accion === "wapaso" ? "desbloqpaso" : "desbloqcorr"}" data-n="${n}">Desbloquear</button>` : "";
  return `<div class="hint" style="margin:10px 0">✅ Mensaje ya enviado por ${esc(m.nombre || "un administrador")} el ${fmtH(m.en)}</div>${des}`;
}

// Reserva el envío con una transacción (solo UN admin puede lograrlo) y luego abre WhatsApp
async function enviarWA(n, tipo, id = uid()) {
  const u = users[id], campo = tipo === "corr" ? "msgCorr" : "msgPaso";
  const w = window.open("", "_blank"); // se abre ya, dentro del toque del usuario, para que el celular no lo bloquee
  const ref = doc(db, "users", id, "pasos", String(n)), uref = doc(db, "users", id);
  let ya = null;
  try {
    await runTransaction(db, async (tx) => {
      const d = (await tx.get(ref)).data() || {};
      if (campo === "msgPaso") tx.update(uref, { msgPend: arrayRemove(n) });
      if (d[campo]?.en) { ya = d[campo]; return; }
      tx.set(ref, { [campo]: { por: C.S.user.uid, nombre: quien(), en: serverTimestamp() } }, { merge: true });
    });
  } catch (err) { w && w.close(); throw err; }
  if (ya) { w && w.close(); return alert("Este mensaje ya fue enviado por " + (ya.nombre || "otro administrador") + "."); }
  const url = waLink(u.whatsapp, tipo === "corr" ? msgCorreccion(u, n) : msgPaso(u, n));
  if (w) w.location.href = url; else location.href = url;
}

// ---- Ayuda y solicitudes de los participantes ----
function ayudaFila(id, u) {
  const a = u.ayuda, d = caminoDe(u.sexo)[a.paso - 1], mio = a.atiende?.por === C.S.user.uid;
  const info = `🙋 <b>${esc(u.nombre)}</b> pide ayuda · Paso ${a.paso}${d ? " (" + esc(d[0]) + ")" : ""}${a.texto ? `<br><i>“${esc(a.texto)}”</i>` : ""}`;
  let b = "";
  if (!a.atiende) b = `<button class="btn wa sm" data-a="ayudawa" data-id="${id}">💬 Atender por WhatsApp</button>`;
  else {
    b = `<span class="hint">🔒 En atención por ${esc(a.atiende.nombre)}</span>`;
    if (mio) b += `<button class="btn wa sm" data-a="ayudawa" data-id="${id}">💬 Abrir chat</button>`;
    if (mio || gen()) b += `<button class="btn sec sm" data-a="ayudaok" data-id="${id}">✔ Resuelta</button>`;
    if (gen() && !mio) b += `<button class="btn ghost sm" data-a="ayudalib" data-id="${id}">Liberar</button>`;
  }
  return `<div>${info}</div><div class="hint">${fmtH(a.en)}</div><div class="arow">${b}</div>`;
}
const solicitudTxt = (u) => { const s = u.solicitud, d = caminoDe(u.sexo)[s.paso - 1]; return s.tipo === "ministrantes" ? `👫 <b>${esc(u.nombre)}</b> registró a sus ministrantes (paso ${s.paso})` : `✋ <b>${esc(u.nombre)}</b> solicita verificar el paso ${s.paso}${d ? ": " + esc(d[0]) : ""}`; };

function avisosPersona(id, u) {
  let h = "";
  if (u.solicitud) h += `<div class="aviso">${solicitudTxt(u)}<div class="hint">${fmtH(u.solicitud.en)}</div></div>`;
  if (u.ayuda) h += `<div class="aviso">${ayudaFila(id, u)}</div>`;
  return h;
}

function bandeja() {
  const ent = Object.entries(users).sort((x, y) => (x[1].nombre || "").localeCompare(y[1].nombre || ""));
  const ay = ent.filter(([, u]) => u.ayuda), so = ent.filter(([, u]) => u.solicitud);
  const mp = ent.flatMap(([id, u]) => (u.msgPend || []).slice().sort((a, b) => a - b).map((n) => [id, u, n]));
  if (!ay.length && !so.length && !mp.length) return "";
  const mas = (t, l) => (t > l ? `<div class="hint">+${t - l} más: usa el filtro de abajo</div>` : "");
  let h = '<h3 class="sech">Pendientes</h3>';
  if (ay.length) h += `<div class="card" style="text-align:left"><b>🙋 Piden ayuda · ${ay.length}</b>${ay.slice(0, 5).map(([id, u]) => `<div class="aviso">${ayudaFila(id, u)}</div>`).join("")}${mas(ay.length, 5)}</div>`;
  if (so.length) h += `<div class="card" style="text-align:left"><b>✋ Esperan verificación · ${so.length}</b>${so.slice(0, 5).map(([id, u]) => `<div class="aviso">${solicitudTxt(u)}<div class="arow"><button class="btn sec sm" onclick="location.hash='#/admin/u/${id}'">Abrir</button></div></div>`).join("")}${mas(so.length, 5)}</div>`;
  if (mp.length) h += `<div class="card" style="text-align:left"><b>💬 Mensajes por enviar · ${mp.length}</b>${mp.slice(0, 5).map(([id, u, n]) => `<div class="aviso"><b>${esc(u.nombre)}</b> · Paso ${n}${caminoDe(u.sexo)[n - 1] ? " (" + esc(caminoDe(u.sexo)[n - 1][0]) + ")" : ""}<div class="arow"><button class="btn wa sm" data-a="wapasoL" data-id="${id}" data-n="${n}">💬 Enviar mensaje</button></div></div>`).join("")}${mas(mp.length, 5)}</div>`;
  return h;
}

const minNombres = (n) => { const d = pasos[n]?.datos || {}; return CLAVES_MINIS.map((k) => d[k]).filter(Boolean); };
const infoMinis = (n, nombrePaso) => !esMinis(nombrePaso) ? "" : `<div class="hint" style="margin-top:10px">${pasos[n]?.llenado ? "👫 Ministrantes registrados: <b>" + esc(minNombres(n).join(", ")) + "</b>. Al marcar el paso se te pedirá el WhatsApp de cada uno." : "Aún no registra a sus ministrantes."}</div>`;

function vPersona() {
  const u = users[uid()];
  if (!u) return (C.app.innerHTML = head("Participante") + '<div class="card">Cargando…</div>');
  const def = caminoDe(u.sexo), g = gen(), a = cuenta(), t = def.length, pc = pctDe(a, t);
  const cur = def.findIndex((_, i) => !pasos[i + 1]?.verificado) + 1; // primer paso por verificar (0 si ya terminó)
  let h = head("Participante") + `<div class="pban"><div class="av lg dk" style="--p:${pc}"><b>${ini(u.nombre)}</b></div><h2>${esc(u.nombre)}</h2>
  <div class="sub">${esc(u.email)}</div>
  <div class="chips"><span class="chip">${u.sexo === "hombre" ? "Hombre" : "Mujer"}</span><span class="chip">Bautismo ${esc(u.bautismo)}</span><span class="chip">Hijos: ${u.hijos === "si" ? "Sí" : "No"}</span><span class="chip">${esAntiguo(u.bautismo) ? "🕰️ Antiguo" : "🌱 Reciente"} · ${textoMeses(mesesDesde(u.bautismo))}</span></div>
  <div class="pb-prog"><div class="bar"><i style="width:${pc}%"></i></div><span>${a} de ${t} pasos verificados · ${pc}%</span></div>
  <div class="pb-act"><a class="btn wa sm" target="_blank" href="${waLink(u.whatsapp, "")}">💬 WhatsApp</a>${g ? '<button class="btn sec sm" data-a="perfil">✏️ Editar perfil</button>' : ""}</div></div>`;
  h += avisosPersona(uid(), u);
  if (cur) {
    const [nm, ic] = infoPaso(def[cur - 1][0]);
    h += `<div class="next"><small>Siguiente paso por verificar</small><div class="nx"><i>${ic}</i><div><b>${esc(def[cur - 1][0])}</b><span>Paso ${cur} de ${t}</span></div></div>${nivelDemora(diasSinAvanzar(u)) ? `<div class="tagd ${nivelDemora(diasSinAvanzar(u))}" style="margin-top:12px">⏳ Lleva ${diasSinAvanzar(u)} días sin avanzar</div>` : ""}${infoMinis(cur, def[cur - 1][0])}<button class="btn" data-a="marcar" data-n="${cur}">✓ Marcar paso cumplido</button></div>`;
  } else {
    h += `<div class="done-box">🏆 ¡${esc(u.nombre.split(" ")[0])} completó todo su camino!<button class="btn gold" data-a="cert">🎓 Descargar certificado</button></div>`;
  }
  h += '<h3 class="sech">Todos los pasos</h3>';
  def.forEach(([nm, campos], i) => {
    const n = i + 1, p = pasos[n] || {}, ok = !!p.verificado, es = n === cur, ic = infoPaso(nm)[1], abierto = abiertos.has(n);
    const cls = ok ? "ok" : es ? "cur" : "lock";
    h += `<div class="stp ${cls}"><span class="sdot">${ok ? "✓" : es ? ic : "🔒"}</span><div class="sbody"><div class="sh"><div><small>Paso ${n}</small><b>${esc(nm)}</b></div><span class="pill ${ok ? "" : es ? "cur" : "lock"}">${ok ? "Completado" : es ? "Siguiente" : "Bloqueado"}</span></div>`;
    if (ok) {
      h += `<div class="hint">Verificado ${fmt(p.verificadoEn)} por ${esc(p.verificadoNombre)}</div>`;
      h += `<button class="tg" data-a="toggle" data-n="${n}">${abierto ? "Ocultar detalle ▴" : "Ver detalle ▾"}</button>`;
      if (abierto) {
        h += '<div class="det">' + (p.datos ? campos.map(([k, l]) => `<div class="dato"><span>${esc(l)}</span><b>${esc(p.datos[k] || "")}</b></div>`).join("") : '<span class="hint">La persona aún no llena los datos.</span>');
        if (esMinis(nm) && p.ministrantesTel) h += CLAVES_MINIS.filter((k) => p.ministrantesTel[k]).map((k) => `<div class="dato"><span>WhatsApp de ${esc(p.datos?.[k] || k)}</span><b>${esc(p.ministrantesTel[k])}</b></div>`).join("");
        if (esMinis(nm)) h += `<button class="btn sec" data-a="telmin" data-n="${n}">📞 Editar WhatsApp de ministrantes</button>`;
        h += btnWA(p.msgPaso, "wapaso", n, "💬 Enviar mensaje por WhatsApp");
        if (g) h += `<button class="btn sec" data-a="editar" data-n="${n}">✏️ Editar datos</button><button class="btn ghost" data-a="quitar" data-n="${n}">Quitar check</button>`;
        h += "</div>";
      }
    } else {
      if (p.quitadoEn) h += `<div class="hint">Check quitado por ${esc(p.quitadoNombre)} el ${fmt(p.quitadoEn)}</div>${btnWA(p.msgCorr, "wacorr", n, "💬 Avisar por WhatsApp")}`;
      if (es) h += `<div class="hint">Es el siguiente: márcalo arriba cuando se cumpla.</div>`;
      else if (!es && !p.quitadoEn) h += '<div class="hint">Se desbloquea al verificar el paso anterior.</div>';
    }
    h += "</div></div>";
  });
  if (g) h += `<h3 class="sech">Zona de administración</h3><button class="btn ghost" data-a="borrar">Eliminar participante</button>`;
  C.app.innerHTML = h;
}

async function vHistorial() {
  C.app.innerHTML = head("Historial") + '<div class="card">Cargando…</div>';
  const qs = await getDocs(query(collection(db, "historial"), orderBy("en", "desc"), limit(100)));
  const arr = qs.docs.map((d) => d.data());
  C.app.innerHTML = head("Historial") + `<p class="hint" style="margin:0 2px 6px">Verificaciones y cambios hechos por los administradores</p>
  <div class="card" style="text-align:left;padding:8px 16px">${arr.length ? lineaTiempo(arr) : "Aún no hay actividad."}</div>`;
}

const log = (b, accion, paso) => b.set(doc(collection(db, "historial")), { uid: uid(), persona: users[uid()].nombre, paso: paso || 0, accion, por: C.S.user.uid, porNombre: quien(), en: serverTimestamp() });

// Pide el WhatsApp de cada ministrante (uno por persona). Devuelve {min1:"502...", ...} o null si se cancela
async function pedirTelefonos(datos, previos) {
  const tels = {};
  for (const k of CLAVES_MINIS) {
    if (!datos?.[k]) continue;
    const v = prompt(`WhatsApp de ${datos[k]} (con código de país, ej. 50212345678)`, previos[k] || "");
    if (v === null) return null;
    const t = v.replace(/\D/g, "");
    if (t.length < 8) { alert("Número no válido para " + datos[k] + "."); return null; }
    tels[k] = t;
  }
  return tels;
}

const acciones = {
  async marcar(n) {
    const u = users[uid()], nombrePaso = caminoDe(u.sexo)[n - 1][0];
    if (esMinis(nombrePaso) && !pasos[n]?.llenado) return alert("Esta persona aún no registra a sus ministrantes. Cuando los guarde, te aparecerá el aviso.");
    if (!confirm(`¿Marcar el paso ${n} (${nombrePaso}) como cumplido para ${u.nombre}?`)) return;
    let tels = null;
    if (esMinis(nombrePaso)) { tels = await pedirTelefonos(pasos[n].datos, {}); if (!tels) return; }
    const b = writeBatch(db);
    b.set(doc(db, "users", uid(), "pasos", String(n)), { verificado: true, verificadoPor: C.S.user.uid, verificadoNombre: quien(), verificadoEn: serverTimestamp(), quitadoEn: null, ...(tels ? { ministrantesTel: tels } : {}) }, { merge: true });
    const up = { avance: cuenta() + 1, ultimoAvance: serverTimestamp(), msgPend: arrayUnion(n) };
    if (u.solicitud?.paso === n) up.solicitud = deleteField();
    b.update(doc(db, "users", uid()), up);
    log(b, "marcó", n); await b.commit(); toast("✓ Paso " + n + " marcado");
  },
  async telmin(n) {
    const tels = await pedirTelefonos(pasos[n]?.datos || {}, pasos[n]?.ministrantesTel || {});
    if (!tels) return;
    await updateDoc(doc(db, "users", uid(), "pasos", String(n)), { ministrantesTel: tels }); toast("WhatsApp guardados");
  },
  wapasoL: (n, ds) => enviarWA(n, "paso", ds.id),
  async ayudawa(n, ds) {
    const id = ds.id, w = window.open("", "_blank"), ref = doc(db, "users", id);
    let ya = null, ay = null;
    try {
      await runTransaction(db, async (tx) => {
        const d = (await tx.get(ref)).data() || {};
        if (!d.ayuda) { ya = { resuelta: true }; return; }
        ay = d.ayuda;
        if (d.ayuda.atiende && d.ayuda.atiende.por !== C.S.user.uid) { ya = d.ayuda.atiende; return; }
        if (!d.ayuda.atiende) tx.update(ref, { "ayuda.atiende": { por: C.S.user.uid, nombre: quien(), en: serverTimestamp() } });
      });
    } catch (err) { w && w.close(); throw err; }
    if (ya) { w && w.close(); return alert(ya.resuelta ? "Esta solicitud ya fue resuelta." : "Esta persona ya está siendo atendida por " + (ya.nombre || "otro administrador") + "."); }
    const url = waLink(users[id].whatsapp, msgAyuda(users[id], ay.paso, quien()));
    if (w) w.location.href = url; else location.href = url;
  },
  async ayudaok(n, ds) { if (!confirm("¿Marcar esta solicitud de ayuda como resuelta?")) return; await updateDoc(doc(db, "users", ds.id), { ayuda: deleteField() }); toast("Ayuda resuelta"); },
  async ayudalib(n, ds) { if (!confirm("¿Liberar esta solicitud para que otro administrador la atienda?")) return; await updateDoc(doc(db, "users", ds.id), { "ayuda.atiende": deleteField() }); toast("Solicitud liberada"); },
  async quitar(n) {
    if (!confirm(`¿Quitar el check del paso ${n}? Los demás pasos no cambian.`)) return;
    const b = writeBatch(db);
    b.set(doc(db, "users", uid(), "pasos", String(n)), { verificado: false, quitadoPor: C.S.user.uid, quitadoNombre: quien(), quitadoEn: serverTimestamp() }, { merge: true });
    b.update(doc(db, "users", uid()), { avance: Math.max(0, cuenta() - 1), msgPend: arrayRemove(n) });
    log(b, "quitó", n); await b.commit(); toast("Check del paso " + n + " quitado");
  },
  async editar(n) {
    const u = users[uid()], campos = caminoDe(u.sexo)[n - 1][1], datos = { ...(pasos[n]?.datos || {}) };
    for (const [k, l] of campos) { const v = prompt(l + (k.includes("fecha") ? " (AAAA-MM-DD)" : ""), datos[k] || ""); if (v === null) return; datos[k] = v.trim(); }
    if (n === 1 && datos.fecha !== pasos[1]?.datos?.fecha && !bautismoValido(datos.fecha, u.creado?.toDate?.() || new Date())) return alert(MSG_BAU_ADMIN);
    if (n === 2 && datos.fecha < u.bautismo) return alert("La confirmación no puede ser anterior al bautismo.");
    const b = writeBatch(db);
    b.set(doc(db, "users", uid(), "pasos", String(n)), { datos, llenado: true }, { merge: true });
    if (n === 1) b.update(doc(db, "users", uid()), { bautismo: datos.fecha });
    log(b, "editó", n); await b.commit(); toast("Datos actualizados");
  },
  async perfil() {
    const u = users[uid()], campos = [["nombre", "Nombre"], ["whatsapp", "WhatsApp (con código de país)"], ["hijos", "¿Tiene hijos? (si / no)"], ["nacimiento", "Fecha de nacimiento (AAAA-MM-DD)"], ["bautismo", "Fecha de bautismo (AAAA-MM-DD)"]];
    const nuevo = {};
    for (const [k, l] of campos) { const v = prompt(l, u[k] || ""); if (v === null) return; nuevo[k] = v.trim(); }
    if (campos.some(([k]) => !nuevo[k])) return alert("Ningún campo puede quedar vacío.");
    if (!["si", "no"].includes(nuevo.hijos)) return alert('En hijos escribe "si" o "no".');
    if (nuevo.bautismo < nuevo.nacimiento) return alert("El bautismo no puede ser anterior al nacimiento.");
    if (nuevo.bautismo !== u.bautismo && !bautismoValido(nuevo.bautismo, u.creado?.toDate?.() || new Date())) return alert(MSG_BAU_ADMIN);
    const b = writeBatch(db);
    b.update(doc(db, "users", uid()), nuevo);
    log(b, "editó", 0); await b.commit(); toast("Perfil actualizado");
  },
  async borrar() {
    if (!confirm("¿Eliminar a este participante y todos sus datos? No se puede deshacer.")) return;
    const id = uid(), nombre = users[id].nombre;
    for (const k of Object.keys(pasos)) await deleteDoc(doc(db, "users", id, "pasos", k));
    await deleteDoc(doc(db, "users", id));
    await setDoc(doc(collection(db, "historial")), { uid: id, persona: nombre, paso: 0, accion: "eliminó a", por: C.S.user.uid, porNombre: quien(), en: serverTimestamp() });
    C.go("#/admin");
  },
  wapaso: (n) => enviarWA(n, "paso"),
  wacorr: (n) => enviarWA(n, "corr"),
  async desbloqpaso(n) { if (!confirm("¿Desbloquear el mensaje del paso " + n + "? Podrá enviarse una vez más.")) return; await updateDoc(doc(db, "users", uid(), "pasos", String(n)), { msgPaso: deleteField() }); toast("Mensaje desbloqueado"); },
  async desbloqcorr(n) { if (!confirm("¿Desbloquear el aviso del paso " + n + "?")) return; await updateDoc(doc(db, "users", uid(), "pasos", String(n)), { msgCorr: deleteField() }); toast("Aviso desbloqueado"); },
  toggle(n) { abiertos.has(n) ? abiertos.delete(n) : abiertos.add(n); draw(); },
  async cert() {
    const u = users[uid()], def = caminoDe(u.sexo);
    const ms = Object.values(pasos).map((x) => x.verificadoEn?.toMillis?.() || 0).filter(Boolean);
    await certPdf({ nombre: u.nombre.trim(), pasos: def.map((x) => infoPaso(x[0])[0]), fecha: ms.length ? new Date(Math.max(...ms)) : new Date() });
  },
  out: () => signOut(auth),
  pdfGeneral,
  pdfHist: () => pdfHistorial([uid()]),
  pdfTodos: () => pdfHistorial(Object.keys(users).sort((a, b) => (users[a].nombre || "").localeCompare(users[b].nombre || "")))
};

async function clic(e) {
  const f = e.target.closest("[data-f]");
  if (f) { fil = f.dataset.f; return draw(); }
  const t = e.target.closest("[data-t]");
  if (t) { tab = t.dataset.t; return draw(); }
  const b = e.target.closest("[data-a]");
  if (!b) return;
  b.disabled = true;
  try { await acciones[b.dataset.a](+b.dataset.n, b.dataset); } catch (err) { alert("Error: " + (err.code || err.message)); }
  b.disabled = false;
}

// =====================================================================
//  REPORTES (en tiempo real): general/estadístico + historial por participante
// =====================================================================
const msDe = (t) => t?.toMillis?.() || 0;
const fechaTxt = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s || "") ? s.split("-").reverse().join("/") : s || "");
const slug = (t) => String(t || "participante").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
const hoyTxt = () => new Date().toISOString().slice(0, 10);
const ritmoTxt = (x) => (x.r.pct == null ? "Sin datos" : x.r.pct + "% · " + etiquetaRitmo(x.r.pct));
const cadaTxt = (x) => (x.r.diasPorPaso == null ? "Sin pasos verificados" : "1 paso cada " + Math.max(1, Math.round(x.r.diasPorPaso)) + " días");

// Resumen de una persona a partir de sus pasos (ps)
function filaPersona(id, u, ps) {
  const def = caminoDe(u.sexo), t = def.length;
  const vs = Object.values(ps || {}).filter((p) => p.verificado);
  const ver = Math.min(vs.length, t), ms = vs.map((p) => msDe(p.verificadoEn)).filter(Boolean);
  const ultimo = ms.length ? Math.max(...ms) : msDe(u.ultimoAvance);
  return { id, u, t, ver, pct: pctDe(ver, t), ms, completo: ver >= t, r: ritmoDe(ver, t, msDe(u.creado), ultimo) };
}

// Estadísticas de todo el proceso
function stats(G) {
  const R = Object.entries(users).map(([id, u]) => filaPersona(id, u, G[id]));
  const ahora = Date.now(), tot = R.reduce((s, x) => s + x.t, 0), ver = R.reduce((s, x) => s + x.ver, 0);
  const con = R.filter((x) => x.r.pct != null), fechas = R.flatMap((x) => x.ms);
  const porPaso = new Map();
  [...CAMINO_HOMBRE, ...CAMINO_MUJER].forEach(([nm]) => { const [k, ic] = infoPaso(nm); if (!porPaso.has(k)) porPaso.set(k, { ver: 0, total: 0, ic }); });
  R.forEach((x) => caminoDe(x.u.sexo).forEach(([nm], i) => { const e = porPaso.get(infoPaso(nm)[0]); e.total++; if (G[x.id]?.[i + 1]?.verificado) e.ver++; }));
  const cl = (c) => R.filter((x) => claseRitmo(x.r.pct) === c).length;
  return {
    R, n: R.length, tot, ver, pct: pctDe(ver, tot),
    comp: R.filter((x) => x.completo).length, curso: R.filter((x) => !x.completo && x.ver > 0).length, nuevo: R.filter((x) => x.ver === 0).length,
    s7: fechas.filter((m) => m >= ahora - 7 * 864e5).length, s30: fechas.filter((m) => m >= ahora - 30 * 864e5).length,
    dpp: con.length ? con.reduce((s, x) => s + x.r.diasPorPaso, 0) / con.length : null,
    ritmo: con.length ? Math.round(con.reduce((s, x) => s + x.r.pct, 0) / con.length) : null,
    dist: { ok: cl("ok"), mid: cl("mid"), low: cl("low"), sin: R.filter((x) => x.r.pct == null).length },
    porPaso: [...porPaso.entries()]
  };
}

async function pasosActuales() {
  if (gpListo) return gp;
  const ps = {};
  (await getDocs(collectionGroup(db, "pasos"))).forEach((d) => { const id = d.ref.parent.parent.id; (ps[id] ??= {})[d.id] = d.data(); });
  return ps;
}

// ---------- Pantalla: Reportes ----------
const filaRep = (x, extra) => `<button class="pc rk" onclick="location.hash='#/admin/hist/${x.id}'"><span class="pinfo"><span class="pn"><b>${esc(x.u.nombre)}</b><em>${x.ver}/${x.t}</em></span>
  <span class="bar"><i style="width:${x.pct}%"></i></span>${extra}</span><span class="chev">›</span></button>`;

const listaHist = () => {
  const q = busr.toLowerCase(), G = gp;
  const l = Object.entries(users).filter(([, u]) => (u.nombre || "").toLowerCase().includes(q)).sort((a, b) => (a[1].nombre || "").localeCompare(b[1].nombre || ""));
  return l.map(([id, u]) => { const x = filaPersona(id, u, G[id]); return filaRep(x, `<span class="hint">${x.pct}% completado · Ver historial</span>`); }).join("") || '<div class="card">Sin resultados.</div>';
};

function vReportes() {
  let h = head("Reportes") + `<div class="tabs"><button data-t="general" class="${tab === "general" ? "on" : ""}">📊 General</button><button data-t="personas" class="${tab === "personas" ? "on" : ""}">👤 Por participante</button></div>`;
  if (gpErr) return (C.app.innerHTML = h + '<div class="card">No se pudieron leer los pasos. Revisa que las reglas de Firestore permitan a los administradores leer la colección "pasos".</div>');
  if (!gpListo) return (C.app.innerHTML = h + '<div class="card">Cargando…</div>');
  if (tab === "personas") {
    h += `<p class="hint" style="margin:0 2px 6px">Historial de pasos de cada participante: fecha, quién verificó y qué falta.</p>
    <div class="search"><input id="busr" placeholder="Buscar participante" value="${esc(busr)}"></div><div id="lstr">${listaHist()}</div>
    <button class="btn gold" data-a="pdfTodos">📄 Descargar historiales de todos (PDF, 1 hoja por persona)</button>`;
    return (C.app.innerHTML = h);
  }
  const s = stats(gp), mx = Math.max(1, s.dist.ok, s.dist.mid, s.dist.low, s.dist.sin);
  h += `<div class="kpis">
    <div class="kpi dk"><small>Participantes</small><b>${s.n}</b><span>${s.comp} completaron · ${s.curso} en camino · ${s.nuevo} sin empezar</span></div>
    <div class="kpi dk"><small>Productividad general</small><b>${s.pct}%</b><span>${s.ver} de ${s.tot} pasos posibles</span></div>
    <div class="kpi"><small>Pasos verificados</small><b>${s.ver}</b><span>${s.s7} esta semana · ${s.s30} en 30 días</span></div>
    <div class="kpi gold"><small>Ritmo promedio</small><b>${s.ritmo == null ? "—" : s.ritmo + "%"}</b><span>${s.dpp == null ? "Aún sin datos" : "1 paso cada " + Math.max(1, Math.round(s.dpp)) + " días"}</span></div></div>
    <p class="hint" style="margin:0 2px">Ritmo: 100 % significa 1 paso verificado cada ${META_DIAS_POR_PASO} días o menos, contado desde el registro de cada persona.</p>
    <h3 class="sech">¿Qué tan rápido va el proceso?</h3><div class="card" style="text-align:left">
    ${[["ok", "Muy bien (100 %)", s.dist.ok], ["mid", "Buen ritmo (60–99 %)", s.dist.mid], ["low", "Lento (menos de 60 %)", s.dist.low], ["", "Sin pasos aún", s.dist.sin]].map(([c, t, v]) => `<div class="frow"><span>${t}</span><span class="bar"><i class="r-${c || "no"}" style="width:${(v / mx) * 100}%"></i></span><b>${v}</b></div>`).join("")}</div>
    <h3 class="sech">Avance por paso</h3><div class="card" style="text-align:left">${s.porPaso.map(([nm, e]) => `<div class="frow"><span>${e.ic} ${esc(nm)}</span><span class="bar"><i style="width:${pctDe(e.ver, e.total)}%"></i></span><b>${e.ver}/${e.total}</b></div>`).join("")}</div>
    <h3 class="sech">Ritmo por participante</h3>${[...s.R].sort((a, b) => (a.r.pct ?? 999) - (b.r.pct ?? 999) || (a.u.nombre || "").localeCompare(b.u.nombre || "")).map((x) => filaRep(x, `<span class="hint">${cadaTxt(x)} <span class="tagr ${claseRitmo(x.r.pct)}">${ritmoTxt(x)}</span></span>`)).join("") || '<div class="card">Aún no hay participantes.</div>'}
    <button class="btn gold" data-a="pdfGeneral">📄 Descargar reporte general (PDF)</button>`;
  C.app.innerHTML = h;
}

// ---------- Pantalla: historial de un participante ----------
function vHistPersona() {
  const u = users[uid()];
  if (!u) return (C.app.innerHTML = head("Historial") + '<div class="card">Cargando…</div>');
  const x = filaPersona(uid(), u, pasos), def = caminoDe(u.sexo);
  let h = head("Historial") + `<div class="pban"><div class="av lg dk" style="--p:${x.pct}"><b>${ini(u.nombre)}</b></div><h2>${esc(u.nombre)}</h2>
    <div class="chips"><span class="chip">Bautismo ${esc(fechaTxt(u.bautismo))}</span><span class="chip">${esAntiguo(u.bautismo) ? "🕰️ Antiguo" : "🌱 Reciente"} · ${textoMeses(mesesDesde(u.bautismo))}</span><span class="chip">${ritmoTxt(x)}</span></div>
    <div class="pb-prog"><div class="bar"><i style="width:${x.pct}%"></i></div><span>${x.ver} de ${x.t} pasos verificados · ${x.pct}%</span></div></div>`;
  def.forEach(([nm, campos], i) => {
    const n = i + 1, p = pasos[n] || {}, ok = !!p.verificado, q = !ok && !!p.quitadoEn, ic = infoPaso(nm)[1];
    let d;
    if (ok) {
      d = `<div class="hint">📅 Verificado el <b>${fmt(p.verificadoEn)}</b> por <b>${esc(p.verificadoNombre || "—")}</b></div>` +
        (p.datos ? campos.map(([k, l]) => `<div class="dato"><span>${esc(l)}</span><b>${esc(fechaTxt(p.datos[k] || ""))}</b></div>`).join("") : '<div class="hint">La persona aún no llena los datos.</div>');
    } else if (q) d = `<div class="hint">↩️ Check quitado por ${esc(p.quitadoNombre || "—")} el ${fmt(p.quitadoEn)}</div>`;
    else d = '<div class="hint">Sin fecha · sin marcar · sin asignar</div>';
    h += `<div class="hrow ${ok ? "ok" : q ? "quit" : "pend"}"><span class="hn">${ok ? "✓" : n}</span><div class="hb"><div class="sh"><div><small>Paso ${n}</small><b>${ic} ${esc(nm)}</b></div><span class="pill ${ok ? "" : q ? "cur" : "lock"}">${ok ? "Verificado" : q ? "Quitado" : "Sin marcar"}</span></div>${d}</div></div>`;
  });
  C.app.innerHTML = h + '<button class="btn gold" data-a="pdfHist">📄 Descargar historial (PDF)</button>';
}

// =====================================================================
//  PDF
// =====================================================================
async function prepPdf() {
  if (!window.jspdf) await new Promise((ok, ko) => { const s = document.createElement("script"); s.src = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js"; s.onload = ok; s.onerror = ko; document.head.appendChild(s); });
  const D = new window.jspdf.jsPDF({ unit: "mm", format: "letter" }), W = 215.9, H = 279.4, M = 14, CW = W - 2 * M;
  const P = { D, W, H, M, CW, y: 30, G: [19, 75, 58], GOLD: [212, 180, 106], TAN: [230, 218, 178], INK: [21, 40, 34], MUT: [106, 122, 116], BG: [238, 241, 244], WH: [255, 255, 255], RED: [198, 60, 60], AMB: [200, 150, 30] };
  P.fill = (c) => D.setFillColor(...c); P.ink = (c) => D.setTextColor(...c);
  P.font = (st, sz) => { D.setFont("helvetica", st); D.setFontSize(sz); };
  P.rr = (x, y, w, h, r, c) => { P.fill(c); D.roundedRect(x, y, w, h, r, r, "F"); };
  P.pagina = () => {
    P.fill(P.BG); D.rect(0, 0, W, H, "F"); P.fill(P.G); D.rect(0, 0, W, 16, "F");
    D.setDrawColor(...P.GOLD); D.setLineWidth(0.8); D.circle(M + 4, 8, 4, "S");
    P.ink(P.GOLD); P.font("bold", 9); D.text("C", M + 4, 9.3, { align: "center" });
    P.ink(P.WH); P.font("bold", 12.5); D.text("Camino de Progreso", M + 12, 9.6);
  };
  P.nueva = () => { D.addPage(); P.pagina(); P.y = 28; };
  P.titulo = (t) => { if (P.y > H - 40) P.nueva(); P.ink(P.INK); P.font("normal", 13); D.text(t, M, P.y); P.fill(P.GOLD); D.rect(M, P.y + 2, 18, 0.9, "F"); P.y += 10; };
  P.pie = (txt) => { const N = D.getNumberOfPages(); for (let i = 1; i <= N; i++) { D.setPage(i); P.ink(P.MUT); P.font("normal", 8); D.text(`Camino de Progreso  |  ${txt}  |  Página ${i} de ${N}`, W / 2, H - 7, { align: "center" }); } };
  P.pagina();
  return P;
}
const colRitmo = (P, pct) => (pct == null ? P.MUT : pct >= 100 ? P.G : pct >= 60 ? P.AMB : P.RED);

// ---- Reporte general (estadístico) ----
async function pdfGeneral() {
  const P = await prepPdf(), { D, M, CW, W, H } = P, G = await pasosActuales(), s = stats(G);
  const hs = (await getDocs(collection(db, "historial"))).docs.map((d) => d.data());
  P.ink(P.INK); P.font("bold", 18); D.text("Reporte General del Proceso", M, P.y);
  P.ink(P.MUT); P.font("normal", 9); D.text("Generado el " + new Date().toLocaleDateString("es"), W - M, P.y, { align: "right" });
  P.y += 8;
  const cw = (CW - 10) / 3, ch = 34;
  const card = (col, row, c, t, v, sub) => { const x = M + col * (cw + 5), y = P.y + row * (ch + 5); P.rr(x, y, cw, ch, 3, c); P.ink(P.WH); P.font("normal", 8.5); D.text(t, x + 5, y + 8); P.font("bold", 24); D.text(String(v), x + 5, y + 20); P.font("normal", 7.5); D.text(sub, x + 5, y + 29); };
  card(0, 0, P.G, "Participantes", s.n, `${s.comp} completaron su camino`);
  card(1, 0, P.GOLD, "Pasos verificados", s.ver, `${s.s7} esta semana | ${s.s30} en 30 días`);
  card(2, 0, P.G, "Productividad general", s.pct + "%", `${s.ver} de ${s.tot} pasos posibles`);
  card(0, 1, P.GOLD, "En camino", s.curso, `${s.nuevo} aún sin empezar`);
  card(1, 1, P.G, "Días por paso (promedio)", s.dpp == null ? "-" : Math.max(1, Math.round(s.dpp)), `Meta: 1 paso cada ${META_DIAS_POR_PASO} días`);
  card(2, 1, P.GOLD, "Ritmo promedio", s.ritmo == null ? "-" : s.ritmo + "%", "100% = cumple la meta de ritmo");
  P.y += 2 * ch + 5 + 10;

  P.titulo("¿Qué tan rápido va el proceso?");
  P.ink(P.INK); P.font("normal", 9.5);
  [["Muy bien (100%)", s.dist.ok], ["Buen ritmo (60 a 99%)", s.dist.mid], ["Lento (menos de 60%)", s.dist.low], ["Sin pasos verificados aún", s.dist.sin]].forEach(([t, v]) => {
    P.ink(P.INK); P.font("normal", 9.5); D.text(t, M + 3, P.y); P.rr(M + 70, P.y - 3.4, 90, 3.6, 1.8, P.TAN);
    if (v) P.rr(M + 70, P.y - 3.4, Math.max(3.6, (90 * v) / Math.max(1, s.n)), 3.6, 1.8, P.G);
    P.font("bold", 9.5); D.text(String(v), M + CW - 3, P.y, { align: "right" }); P.y += 7;
  });
  P.y += 4; P.titulo("Avance por paso");
  s.porPaso.forEach(([nm, e]) => {
    if (P.y + 8 > H - 14) P.nueva();
    P.ink(P.INK); P.font("normal", 9); D.text(nm, M + 3, P.y); P.rr(M + 70, P.y - 3.4, 90, 3.6, 1.8, P.TAN);
    if (e.ver) P.rr(M + 70, P.y - 3.4, Math.max(3.6, (90 * e.ver) / Math.max(1, e.total)), 3.6, 1.8, P.G);
    P.font("bold", 9); D.text(`${e.ver}/${e.total}  (${pctDe(e.ver, e.total)}%)`, M + CW - 3, P.y, { align: "right" }); P.y += 7;
  });

  P.y += 4; P.titulo("Ritmo por participante");
  [...s.R].sort((a, b) => (a.r.pct ?? 999) - (b.r.pct ?? 999) || (a.u.nombre || "").localeCompare(b.u.nombre || "")).forEach((x) => {
    if (P.y + 14 > H - 14) P.nueva();
    const y = P.y; P.rr(M, y, CW, 12.5, 2.5, P.WH);
    P.fill(P.G); D.circle(M + 8, y + 6.25, 4, "F"); P.ink(P.WH); P.font("bold", 9); D.text((String(x.u.nombre || "?")[0] || "?").toUpperCase(), M + 8, y + 7.6, { align: "center" });
    P.ink(P.INK); P.font("bold", 9.5); D.text(D.splitTextToSize(String(x.u.nombre || ""), 62)[0], M + 15, y + 5.4);
    P.ink(P.MUT); P.font("normal", 7.5); D.text(`${x.ver} de ${x.t} pasos  |  ${cadaTxt(x)}`, M + 15, y + 9.6);
    P.rr(M + 88, y + 4.4, 45, 3.6, 1.8, P.TAN); if (x.ver) P.rr(M + 88, y + 4.4, Math.max(3.6, (45 * x.ver) / x.t), 3.6, 1.8, P.G);
    P.ink(colRitmo(P, x.r.pct)); P.font("bold", 8.5); D.text(x.r.pct == null ? "Sin datos" : `${x.r.pct}% ${etiquetaRitmo(x.r.pct)}`, M + CW - 4, y + 7.6, { align: "right" });
    P.y += 14;
  });

  P.y += 4; P.titulo("Por administrador");
  const ad = {};
  hs.forEach((x) => { const a = (ad[x.porNombre || "?"] ??= { "marcó": 0, "quitó": 0, "editó": 0, ult: null }); if (a[x.accion] !== undefined) a[x.accion]++; if (x.en?.toMillis && (!a.ult || x.en.toMillis() > a.ult.toMillis())) a.ult = x.en; });
  if (P.y + 18 > H - 14) P.nueva();
  P.rr(M, P.y, CW, 8, 2, P.G); P.ink(P.WH); P.font("bold", 8.5);
  D.text("Administrador", M + 5, P.y + 5.5); D.text("Verificó", M + 85, P.y + 5.5); D.text("Quitó", M + 110, P.y + 5.5); D.text("Editó", M + 130, P.y + 5.5); D.text("Última actividad", M + CW - 5, P.y + 5.5, { align: "right" });
  P.y += 9;
  Object.entries(ad).forEach(([n, a]) => {
    if (P.y + 9 > H - 14) P.nueva();
    P.rr(M, P.y, CW, 8, 2, P.WH); P.ink(P.INK); P.font("bold", 9); D.text(n, M + 5, P.y + 5.5); P.font("normal", 9);
    D.text(String(a["marcó"]), M + 85, P.y + 5.5); D.text(String(a["quitó"]), M + 110, P.y + 5.5); D.text(String(a["editó"]), M + 130, P.y + 5.5); D.text(fmt(a.ult) || "-", M + CW - 5, P.y + 5.5, { align: "right" });
    P.y += 9.5;
  });
  P.pie("Reporte general");
  D.save(`reporte-general-camino-${hoyTxt()}.pdf`);
}

// ---- Historial por participante (una hoja por persona) ----
async function pdfHistorial(ids) {
  const P = await prepPdf(), { D, M, CW, W } = P, G = await pasosActuales();
  let k = 0;
  for (const id of ids) {
    const u = users[id]; if (!u) continue;
    if (k++) { D.addPage(); P.pagina(); }
    const x = filaPersona(id, u, G[id]), def = caminoDe(u.sexo), ps = G[id] || {};
    let y = 30;
    P.ink(P.INK); P.font("bold", 17); D.text(D.splitTextToSize(String(u.nombre || ""), CW - 40)[0], M, y);
    P.ink(P.MUT); P.font("normal", 9); D.text("Generado el " + new Date().toLocaleDateString("es"), W - M, y, { align: "right" });
    y += 6.5; P.font("normal", 9);
    D.text(`${u.sexo === "hombre" ? "Hombre" : "Mujer"}  |  Bautismo: ${fechaTxt(u.bautismo)}  |  ${esAntiguo(u.bautismo) ? "Antiguo" : "Reciente"} (${textoMeses(mesesDesde(u.bautismo))})`, M, y);
    y += 5.5; D.text(`${x.ver} de ${x.t} pasos verificados (${x.pct}%)  |  Ritmo: ${x.r.pct == null ? "sin datos" : x.r.pct + "% " + etiquetaRitmo(x.r.pct)}  |  ${cadaTxt(x)}`, M, y);
    y += 4; P.rr(M, y, CW, 3.2, 1.6, P.TAN); if (x.ver) P.rr(M, y, Math.max(3.2, (CW * x.ver) / x.t), 3.2, 1.6, P.G);
    y += 9;
    P.rr(M, y, CW, 8, 2, P.G); P.ink(P.WH); P.font("bold", 8.5);
    D.text("Paso", M + 8, y + 5.4); D.text("Estado", M + 70, y + 5.4); D.text("Fecha", M + 93, y + 5.4); D.text("Verificado por", M + 115, y + 5.4); D.text("Datos del paso", M + 147, y + 5.4);
    y += 10;
    def.forEach(([nm, campos], i) => {
      const p = ps[i + 1] || {}, ok = !!p.verificado, q = !ok && !!p.quitadoEn, rh = 14;
      P.rr(M, y, CW, rh - 1.5, 2, P.WH);
      P.fill(ok ? P.G : q ? P.RED : [190, 200, 196]); D.circle(M + 4, y + 5.2, 1.6, "F");
      P.ink(ok ? P.INK : P.MUT); P.font(ok ? "bold" : "normal", 8); D.text(D.splitTextToSize(`${i + 1}. ${nm}`, 58).slice(0, 2), M + 8, y + 4.6, { lineHeightFactor: 1.25 });
      P.font("bold", 8); P.ink(ok ? P.G : q ? P.RED : P.MUT); D.text(ok ? "Verificado" : q ? "Quitado" : "Sin marcar", M + 70, y + 4.6);
      P.font("normal", 8); P.ink(ok ? P.INK : P.MUT);
      D.text(ok ? fmt(p.verificadoEn) : q ? fmt(p.quitadoEn) : "-", M + 93, y + 4.6);
      D.text(D.splitTextToSize(ok ? p.verificadoNombre || "-" : q ? "Quitó: " + (p.quitadoNombre || "-") : "Sin asignar", 30)[0], M + 115, y + 4.6);
      const dt = ok && p.datos ? campos.map(([kk]) => p.datos[kk]).filter(Boolean).map(fechaTxt).join(" | ") : ok ? "Aún sin llenar" : "";
      if (dt) { P.font("normal", 7.5); D.text(D.splitTextToSize(dt, 38).slice(0, 2), M + 147, y + 4.6, { lineHeightFactor: 1.25 }); }
      y += rh;
    });
  }
  P.pie("Historial por participante");
  D.save(ids.length === 1 ? `historial-${slug(users[ids[0]]?.nombre)}-${hoyTxt()}.pdf` : `historiales-camino-${hoyTxt()}.pdf`);
}
