// Ajuste de un solo uso: arqueo del 11 de diciembre de 2026 (datos de Daniel en el hilo).
// Realidad ese día: Nequi $158.959, la deuda vieja con la fábrica pagada ($434.000), 20 paquetes en
// bodega (llegaron el 10 dic, sin pagar). Cada ajuste lleva `arqueo` y `paso` para no repetirse.
import { crearStore } from "../store.js";
import {
  precios, bodega, cuentaFabrica, saldoNequi, viernesActual, pasoElCorte, sumarDias, esDelEvento, plata
} from "../negocio.js";

const $ = (s) => document.querySelector(s);
const ARQUEO = "2026-12-11";
const NEQUI_REAL = 158959;
const VALERIA_ID = "3mD0gcOf7IrBHOUQgfRD"; // pedido de Valeria Neira del 4 dic
const COSTO = 14000;

// Cómo se anota lo que falta en Nequi (lo elige Daniel)
const DIFERENCIA = {
  monto: 213049,
  movs: [{ tipo: "gasto", categoria: "Otro", fecha: "2026-11-20", descripcion: "Liquidación con Refrijuli (La Chorizada Real)" }]
};

const PASOS = [
  {
    paso: "pago", texto: "Pago a la fábrica: <strong>36 paquetes por " + plata(434000) + "</strong> (lo que se debía antes del 10 dic)",
    mov: { tipo: "proveedor", proveedor: "Fábrica de chorizos", paquetes: 36, monto: 434000, formaPago: "efectivo", fecha: ARQUEO,
      descripcion: "Pago de lo que se debía hasta noviembre (arqueo del 11 dic)" }
  },
  {
    paso: "refrijuli", texto: "Venta a <strong>Refrijuli</strong> para La Chorizada Real: <strong>25 paquetes a " + plata(16000) + "</strong> = " + plata(400000),
    pedido: {
      clienteId: "", clienteNombre: "Refrijuli (La Chorizada Real)", fechaPedido: "2026-11-20", fechaEntrega: "2026-11-20",
      items: {}, resumen: "25 paquetes a $16.000 para La Chorizada Real", recoge: true, domi: 0, envio: 0,
      precio: 400000, total: 400000, paquetes: 25, litros: 0, choripanes: 0, unidades: 25,
      costoProducto: 25 * COSTO, ganancia: 400000 - 25 * COSTO, pagado: true, entregado: true,
      notas: "Acuerdo con Refrijuli: salieron de la bodega (arqueo del 11 dic)", creado: ARQUEO
    }
  },
  { paso: "valeria", texto: "Valeria Neira (4 dic): <strong>3 paquetes</strong> (15 chorizos precocidos) por <strong>" + plata(35000) + "</strong>" },
  {
    paso: "recibido", texto: "<strong>Recibimos 20 paquetes</strong> de la fábrica el 10 dic (sin pagar)",
    mov: { tipo: "bodega", motivo: "recibido", paquetes: 20, fecha: "2026-12-10", descripcion: "Llegaron a la casa (arqueo del 11 dic)" }
  },
  {
    paso: "ajuste", texto: "Bodega: ajuste de <strong>−2 paquetes</strong> para que dé los 20 que hay",
    mov: { tipo: "bodega", motivo: "ajuste", paquetes: -2, conteo: 20, fecha: ARQUEO, descripcion: "Conteo del arqueo del 11 dic" }
  },
  {
    paso: "diferencia", texto: DIFERENCIA.movs[0].descripcion + ": <strong>" + plata(DIFERENCIA.monto) + "</strong>",
    movs: DIFERENCIA.movs.map((m, i, a) => {
      const parte = Math.floor(DIFERENCIA.monto / a.length);
      return { ...m, monto: i === 0 ? DIFERENCIA.monto - parte * (a.length - 1) : parte };
    })
  }
];

let store, datos = null, aplicando = false;

function pedirLogin(entrar) {
  const d = $("#d-login");
  d.showModal();
  return new Promise((res) => {
    $("#login-btn").onclick = async () => {
      try { const u = await entrar(); d.close(); res(u); }
      catch (e) { alert("No se pudo entrar: " + e.message); }
    };
  });
}

const fila = (dt, dd) => '<div style="display:contents"><dt>' + dt + "</dt><dd>" + dd + "</dd></div>";
const paq = (n) => n + (Math.abs(n) === 1 ? " paquete" : " paquetes");
const marca = (x) => ({ ...x, arqueo: ARQUEO });

// Las mismas cuentas que la app (Producción y Contabilidad)
function cuentas(d) {
  const normales = d.pedidos.filter((p) => !esDelEvento(p));
  const confirmado = (p) => p.origen !== "web" || !!p.pagado;
  const v = viernesActual();
  const vf = pasoElCorte(v) ? v : sumarDias(v, -7);
  return {
    nequi: saldoNequi(d).saldo,
    bodega: bodega(normales, d.movimientos, v, null).enBodega,
    deben: cuentaFabrica(d.pedidos.filter(confirmado), d.movimientos, vf, precios(d).costoPaquete).deben
  };
}

function hecho(d, p) {
  if (p.paso === "valeria") {
    const v = d.pedidos.find((x) => x.id === VALERIA_ID);
    return !v || (Number(v.total) === 35000 && Number(v.paquetes) === 3);
  }
  return d.pedidos.concat(d.movimientos).some((x) => x.arqueo === ARQUEO && x.paso === p.paso);
}

function simular(d) {
  const pedidos = d.pedidos.slice(), movimientos = d.movimientos.slice();
  PASOS.filter((p) => !hecho(d, p)).forEach((p) => {
    if (p.paso === "valeria") {
      const i = pedidos.findIndex((x) => x.id === VALERIA_ID);
      if (i >= 0) pedidos[i] = { ...pedidos[i], total: 35000, precio: 35000, paquetes: 3, unidades: 3 };
    }
    if (p.pedido) pedidos.push(marca({ ...p.pedido, paso: p.paso }));
    if (p.mov) movimientos.push(marca({ ...p.mov, paso: p.paso }));
    (p.movs || []).forEach((m) => movimientos.push(marca({ ...m, paso: p.paso })));
  });
  return { ...d, pedidos, movimientos };
}

function pintar() {
  const faltan = PASOS.filter((p) => !hecho(datos, p));
  const antes = cuentas(datos), despues = cuentas(simular(datos));
  $("#lista").innerHTML = PASOS.map((p) => "<li>" + p.texto + (faltan.includes(p) ? "" : " — <em>ya está hecho</em>") + ".</li>").join("");
  $("#resumen").innerHTML =
    fila("Nequi según la app ahora", plata(antes.nequi)) + fila("Nequi después", "<strong>" + plata(despues.nequi) + "</strong> (real " + plata(NEQUI_REAL) + ")") +
    fila("En bodega ahora", paq(antes.bodega)) + fila("En bodega después", "<strong>" + paq(despues.bodega) + "</strong>") +
    fila("Le debemos a la fábrica ahora", paq(antes.deben)) + fila("Le debemos después", "<strong>" + paq(despues.deben) + "</strong>");
  $("#aplicar").hidden = !faltan.length;
  $("#aplicar").disabled = aplicando;
  $("#aplicar").textContent = aplicando ? "Guardando…" : "Hacer los ajustes";
  $("#hecho").hidden = !!faltan.length;
  $("#hecho").textContent = "Listo: los ajustes ya están hechos. La app debe decir " + plata(antes.nequi) + " en Nequi, " +
    paq(antes.bodega) + " en bodega y que le deben " + paq(antes.deben) + " a la fábrica.";
}

$("#aplicar").addEventListener("click", async () => {
  if (aplicando || !datos) return;
  aplicando = true; $("#error").textContent = ""; pintar();
  try {
    const ahora = new Date().toISOString();
    for (const p of PASOS) {
      if (hecho(datos, p)) continue;
      if (p.paso === "valeria") {
        await store.actualizar("pedidos", VALERIA_ID, {
          total: 35000, precio: 35000, paquetes: 3, unidades: 3, costoProducto: 3 * COSTO, ganancia: 35000 - 3 * COSTO,
          resumen: "15 chorizos precocidos (3 paquetes)", editado: ahora
        });
      }
      if (p.pedido) await store.agregar("pedidos", marca({ ...p.pedido, paso: p.paso, creadoEn: ahora }));
      if (p.mov) await store.agregar("movimientos", marca({ ...p.mov, paso: p.paso, creado: ahora }));
      for (const m of p.movs || []) await store.agregar("movimientos", marca({ ...m, paso: p.paso, creado: ahora }));
    }
  } catch (e) {
    $("#error").textContent = "No se pudo guardar: " + e.message + ". Recarga la página e inténtalo otra vez.";
  } finally {
    aplicando = false;
    pintar();
  }
});

async function iniciar() {
  try {
    store = await crearStore();
    await store.iniciar(pedirLogin);
    store.escuchar((d) => { datos = d; $("#cargando").hidden = true; $("#contenido").hidden = false; pintar(); });
  } catch (e) {
    $("#cargando").textContent = e.message;
    console.error(e);
  }
}

iniciar();
