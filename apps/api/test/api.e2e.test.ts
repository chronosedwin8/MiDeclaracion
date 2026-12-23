import { afterAll, beforeAll, describe, expect, it } from "vitest";
import request from "supertest";
import * as XLSX from "xlsx";
import type { INestApplication } from "@nestjs/common";
import { cargarEntorno } from "../src/config.js";

// Flujo completo contra la base de pruebas (mideclaracion_test) con datos sintéticos.
let app: INestApplication;
let http: ReturnType<typeof request>;
let token = "";
let casoId = "";

function exogena(): Buffer {
  const filas = [
    ["Consulta de información reportada por terceros"],
    ["Año al que se refiere la información:", 2026],
    [],
    ["NIT", "Nombre / Razón social", "Detalle", "Valor", "Uso declaración Sugerida", "Información adicional"],
    ["", "", "Tope 1 - Ingresos", 95000000, "", ""],
    ["900123456", "EMPRESA EJEMPLO SAS", "Pagos por salarios (Concepto: 2276)", 95000000, "R32", ""],
    ["900123456", "EMPRESA EJEMPLO SAS", "Aportes obligatorios a salud a cargo Trabajador (Concepto: 2276)", 3800000, "R33", ""],
    ["900123456", "EMPRESA EJEMPLO SAS", "Aporte obligatorio fondos pensiones y solidaridad a cargo del trabajador (Concepto: 2276)", 4750000, "R33", ""],
    ["900123456", "EMPRESA EJEMPLO SAS", "Retención por pagos rentas de trabajo o pensiones (Concepto: 2276)", 2500000, "R132", ""],
    ["890903938", "BANCOLOMBIA S.A.", "Saldo cuentas bancarias (Titular Principal)", 3000000, "R29", ""],
  ];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(filas), "Hoja1");
  return Buffer.from(XLSX.write(wb, { type: "array", bookType: "xlsx" }) as ArrayBuffer);
}

beforeAll(async () => {
  cargarEntorno(".env.test");
  const { crearApp } = await import("../src/app.js");
  app = await crearApp();
  await app.init();
  http = request(app.getHttpServer());
});

afterAll(async () => {
  if (token) await http.delete("/api/auth/yo").set("Authorization", `Bearer ${token}`);
  await app?.close();
});

describe("API", () => {
  it("verificador público", async () => {
    const r = await http.post("/api/debo-declarar").send({ anioGravable: 2026, patrimonioBruto: 300_000_000 });
    expect(r.status).toBe(200);
    expect(r.body.obligado).toBe(true);
  });

  it("registro exige autorización de datos", async () => {
    const r = await http.post("/api/auth/registro").send({ email: "x@ejemplo.co", password: "una-clave-larga", nombre: "X", numeroDocumento: "123456", aceptaTratamientoDatos: false });
    expect(r.status).toBe(400);
  });

  it("registro, login y protección de rutas", async () => {
    const sufijo = Date.now().toString().slice(-8);
    const datos = { email: `prueba${sufijo}@ejemplo.co`, password: "una-clave-larga", nombre: "Persona Prueba", numeroDocumento: `9${sufijo}`, aceptaTratamientoDatos: true };
    expect((await http.post("/api/auth/registro").send(datos)).status).toBe(201);
    const login = await http.post("/api/auth/login").send({ email: datos.email, password: datos.password });
    expect(login.status).toBe(200);
    token = login.body.token;
    expect((await http.get("/api/casos")).status).toBe(401);
    expect((await http.get("/api/casos").set("Authorization", "Bearer x.y")).status).toBe(401);
  });

  it("caso completo: carga, liquidación y descargas", async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const caso = await http.post("/api/casos").set(auth).send({ anioGravable: 2026 });
    expect(caso.status).toBe(201);
    casoId = caso.body.id;

    const sube = await http.post(`/api/casos/${casoId}/documentos`).set(auth).attach("archivo", exogena(), "reporteExogena2026.xlsx");
    expect(sube.status).toBe(201);
    const repetido = await http.post(`/api/casos/${casoId}/documentos`).set(auth).attach("archivo", exogena(), "otra-copia.xlsx");
    expect(repetido.body.duplicado).toBe(true);

    await http.put(`/api/casos/${casoId}/respuestas`).set(auth).send({ perfil: { declaracionesPrevias: 2 }, saldoFavorSolicitado: false }).expect(200);

    const liq = await http.post(`/api/casos/${casoId}/liquidar`).set(auth);
    expect(liq.status).toBe(200);
    const r32 = liq.body.renglones.find((r: { numero: number }) => r.numero === 32);
    expect(r32.valor).toBe(95_000_000);
    expect(liq.body.liquidacion.retenciones).toBe(2_500_000);
    expect(liq.body.bloqueos).toEqual([]);

    const docs = await http.get(`/api/casos/${casoId}/documentos`).set(auth);
    expect(docs.body[0].estado).toBe("EXTRAIDO");
    expect(docs.body[0].rutaAlmacenamiento).toBeUndefined();

    const pdf = await http.get(`/api/casos/${casoId}/descargas/borrador.pdf`).set(auth).buffer(true);
    expect(pdf.status).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    const guia = await http.get(`/api/casos/${casoId}/descargas/guia.md`).set(auth);
    expect(guia.text).toContain("Formulario 210");
    const xlsx = await http.get(`/api/casos/${casoId}/descargas/papeles.xlsx`).set(auth);
    expect(xlsx.status).toBe(200);
  });

  it("histórico: la declaración del año anterior alimenta la liquidación", async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const manual = await http.post("/api/historico/manual").set(auth).send({ anioGravable: 2025, valores: { totalSaldoFavor: 600_000, patrimonioLiquido: 50_000_000 } });
    expect(manual.status).toBe(201);
    expect((await http.post("/api/historico/manual").set(auth).send({ anioGravable: 2025, valores: {} })).status).toBe(409);
    expect((await http.post("/api/historico").set(auth).attach("archivo", exogena(), "exogena.xlsx")).status).toBe(400);

    const lista = await http.get("/api/historico").set(auth);
    const porAnio = Object.fromEntries(lista.body.map((d: { anioGravable: number; origen: string }) => [`${d.anioGravable}-${d.origen}`, d]));
    expect(porAnio["2025-PRESENTADA"]).toBeDefined();
    expect(porAnio["2026-CALCULADA"].valores.retenciones).toBe(2_500_000); // la liquidación anterior quedó guardada

    const liq = await http.post(`/api/casos/${casoId}/liquidar`).set(auth);
    expect(liq.body.liquidacion.saldoAFavorAnterior).toBe(600_000);

    await http.put(`/api/historico/${manual.body.id}`).set(auth).send({ valores: { totalSaldoFavor: 700_000 } }).expect(200);
    const liq2 = await http.post(`/api/casos/${casoId}/liquidar`).set(auth);
    expect(liq2.body.liquidacion.saldoAFavorAnterior).toBe(700_000);

    await http.delete(`/api/historico/${manual.body.id}`).set(auth).expect(204);
    const liq3 = await http.post(`/api/casos/${casoId}/liquidar`).set(auth);
    expect(liq3.body.liquidacion.saldoAFavorAnterior).toBe(0);
  });

  it("asistente con IA: autorización, datos mínimos y sugerencias validadas", async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const { AsistenteService } = await import("../src/asistente.service.js");
    const asistente = app.get(AsistenteService);
    // Cliente falso: la prueba nunca llama a la API de Claude.
    const enviados: unknown[] = [];
    const falso = {
      beta: {
        messages: {
          parse: async (p: unknown) => {
            enviados.push(p);
            return {
              stop_reason: "end_turn",
              parsed_output: {
                resumen: "Falta confirmar tus declaraciones anteriores.",
                sugerencias: [
                  { preguntaId: "declaraciones_previas", opcion: null, valor: 2.4, explicacion: "Hay dos años en el histórico.", confianza: "media", datoFaltante: null },
                  { preguntaId: "inventada", opcion: null, valor: 1, explicacion: "x", confianza: "alta", datoFaltante: null },
                ],
                revisar: [],
              },
            };
          },
          create: async (p: unknown) => {
            enviados.push(p);
            return { stop_reason: "end_turn", content: [{ type: "text", text: "Es el 25 % el primer año." }] };
          },
        },
      },
    };
    const previa = process.env.ANTHROPIC_API_KEY;
    process.env.ANTHROPIC_API_KEY = "clave-de-prueba";
    (asistente as unknown as { cliente: unknown }).cliente = falso;
    try {
      await http.put(`/api/casos/${casoId}/respuestas`).set(auth).send({}).expect(200);
      expect((await http.get(`/api/casos/${casoId}/asistente`).set(auth)).body).toEqual({ disponible: true, autorizado: false });
      expect((await http.post(`/api/casos/${casoId}/asistente/sugerencias`).set(auth)).status).toBe(400);

      await http.put(`/api/casos/${casoId}/asistente/autorizacion`).set(auth).send({ autoriza: true }).expect(200);
      // El formulario no puede cambiar la autorización (podría traer un valor viejo).
      await http.put(`/api/casos/${casoId}/respuestas`).set(auth).send({ autorizaAsistenteIa: false }).expect(200);
      expect((await http.get(`/api/casos/${casoId}/asistente`).set(auth)).body.autorizado).toBe(true);

      const sug = await http.post(`/api/casos/${casoId}/asistente/sugerencias`).set(auth);
      expect(sug.status).toBe(200);
      expect(sug.body.sugerencias).toEqual([expect.objectContaining({ preguntaId: "declaraciones_previas", valor: 2 })]);
      const contexto = JSON.stringify(enviados[0]);
      expect(contexto).toContain("declaraciones_previas");
      expect(contexto).not.toContain("Persona Prueba");
      expect(contexto).not.toContain("@ejemplo.co");

      const chat = await http.post(`/api/casos/${casoId}/asistente/chat`).set(auth).send({ mensajes: [{ rol: "usuario", texto: "¿Cuánto es el anticipo?" }] });
      expect(chat.body.respuesta).toContain("25 %");
      expect((await http.post(`/api/casos/${casoId}/asistente/chat`).set(auth).send({ mensajes: [] })).status).toBe(400);

      await http.put(`/api/casos/${casoId}/asistente/autorizacion`).set(auth).send({ autoriza: false }).expect(200);
      expect((await http.post(`/api/casos/${casoId}/asistente/chat`).set(auth).send({ mensajes: [{ rol: "usuario", texto: "hola" }] })).status).toBe(400);
    } finally {
      if (previa === undefined) delete process.env.ANTHROPIC_API_KEY;
      else process.env.ANTHROPIC_API_KEY = previa;
    }
  });

  it("otro usuario no puede ver el caso", async () => {
    const sufijo = (Date.now() + 1).toString().slice(-8);
    const otro = await http.post("/api/auth/registro").send({ email: `otro${sufijo}@ejemplo.co`, password: "otra-clave-larga", nombre: "Otro", numeroDocumento: `8${sufijo}`, aceptaTratamientoDatos: true });
    const r = await http.get(`/api/casos/${casoId}`).set("Authorization", `Bearer ${otro.body.token}`);
    expect(r.status).toBe(403);
    await http.delete("/api/auth/yo").set("Authorization", `Bearer ${otro.body.token}`).expect(204);
  });

  it("borrado del caso", async () => {
    await http.delete(`/api/casos/${casoId}`).set("Authorization", `Bearer ${token}`).expect(204);
    expect((await http.get(`/api/casos/${casoId}`).set("Authorization", `Bearer ${token}`)).status).toBe(404);
  });
});
