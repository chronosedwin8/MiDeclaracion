import { renglones210, type ResultadoDeclaracion } from "@mideclaracion/tax-engine";
import { ultimosDosDigitos } from "@mideclaracion/shared";
import { pesos, type MetaDeclaracion } from "./comun.js";

export interface SeccionGuia {
  titulo: string;
  pasos: string[];
  casillas?: { renglon: number; concepto: string; valor: number }[];
}

/** Guía paso a paso para transcribir el borrador en el Formulario 210 de MUISCA y presentarlo. */
export function guiaMuisca(res: ResultadoDeclaracion, meta: MetaDeclaracion = {}): SeccionGuia[] {
  const presentacion = res.anioGravable + 1;
  const digitos = meta.identificacion ? ultimosDosDigitos(meta.identificacion) : undefined;
  const renglones = renglones210(res).filter((r) => r.valor !== 0);
  const porSeccion = new Map<string, typeof renglones>();
  for (const r of renglones) porSeccion.set(r.seccion, [...(porSeccion.get(r.seccion) ?? []), r]);
  const l = res.liquidacion;
  const secciones: SeccionGuia[] = [
    {
      titulo: "1. Antes de empezar",
      pasos: [
        "Verifica que tu RUT esté actualizado y tenga la responsabilidad 05 (impuesto de renta y complementarios, régimen ordinario).",
        "Ten a la mano tu firma electrónica (FE) de la DIAN. Si no la tienes, habilítala desde \"Usuario registrado\" en www.dian.gov.co.",
        `Consulta en el calendario tributario de ${presentacion} la fecha de vencimiento${digitos ? ` para los dos últimos dígitos de tu NIT (${digitos})` : ""}. Presentar después genera sanción por extemporaneidad (art. 641 ET).`,
      ],
    },
    {
      titulo: "2. Abrir el formulario",
      pasos: [
        "Ingresa a www.dian.gov.co → \"Transaccional\" → \"Usuario registrado\" con tu tipo y número de documento y contraseña.",
        "En el menú, selecciona \"Diligenciar y presentar\" → \"Formulario 210\" (Declaración de renta y complementarios personas naturales y asimiladas residentes).",
        `Elige el año gravable ${res.anioGravable} y el tipo de declaración \"Inicial\". Si el sistema ofrece una declaración sugerida, no la aceptes sin compararla con este borrador.`,
      ],
    },
    {
      titulo: "3. Diligenciar los renglones",
      pasos: [
        "Digita cada valor en la casilla indicada, en pesos y sin decimales. Las casillas que no aparecen van en cero.",
        "Algunos totales los calcula el formulario automáticamente; comprueba que coincidan con este borrador antes de seguir.",
        "Usa \"Guardar\" con frecuencia: el formulario cierra la sesión por inactividad.",
      ],
    },
  ];
  for (const [seccion, rs] of porSeccion) secciones.push({ titulo: `   ${seccion}`, pasos: [], casillas: rs.map((r) => ({ renglon: r.numero, concepto: r.concepto, valor: r.valor })) });
  secciones.push(
    {
      titulo: "4. Firmar y presentar",
      pasos: [
        "Revisa el borrador generado por MUISCA (botón \"Borrador\") y compáralo renglón por renglón con este documento.",
        "Pulsa \"Presentar\", firma con tu firma electrónica y descarga el PDF de la declaración presentada.",
        "Sube ese PDF a MiDeclaración para verificar que coincida con lo calculado y conservarlo para el próximo año.",
      ],
    },
    l.totalSaldoAPagar > 0
      ? {
          titulo: "5. Pagar",
          pasos: [
            `Saldo a pagar: ${pesos(l.totalSaldoAPagar)}. Genera el recibo oficial de pago (Formulario 490) desde la declaración presentada.`,
            "Paga por PSE (botón de pagos electrónicos) o en un banco autorizado, a más tardar en la fecha de vencimiento. Después se causan intereses de mora (arts. 634 y 635 ET).",
          ],
        }
      : l.totalSaldoAFavor > 0
        ? {
            titulo: "5. Saldo a favor",
            pasos: [
              `Saldo a favor: ${pesos(l.totalSaldoAFavor)}. Puedes solicitar su devolución (Formulario 010) en los servicios en línea, o dejarlo para imputarlo en la declaración del próximo año.`,
              "Para pedir la devolución necesitas una cuenta bancaria a tu nombre certificada; por regla general la DIAN tiene 50 días hábiles para resolver (art. 855 ET).",
            ],
          }
        : { titulo: "5. Sin saldo", pasos: ["La declaración no arroja saldo a pagar ni a favor."] },
    {
      titulo: "6. Conservar soportes",
      pasos: [
        "Guarda los certificados y documentos usados durante el término de firmeza de la declaración (por regla general 3 años, art. 714 ET; 5 años si hay pérdidas fiscales).",
        res.beneficioAuditoria.aplica ? "Esta declaración puede quedar en firme anticipadamente por beneficio de auditoría si la presentas y pagas a tiempo (art. 689-3 ET)." : "",
      ].filter(Boolean),
    },
  );
  return secciones;
}

export function guiaMuiscaMarkdown(res: ResultadoDeclaracion, meta: MetaDeclaracion = {}): string {
  const out: string[] = [`# Guía para presentar la declaración de renta AG ${res.anioGravable}`, ""];
  for (const s of guiaMuisca(res, meta)) {
    out.push(s.casillas ? `### ${s.titulo.trim()}` : `## ${s.titulo}`, "");
    for (const p of s.pasos) out.push(`- ${p}`);
    if (s.casillas) {
      out.push("| Renglón | Concepto | Valor |", "|---:|---|---:|");
      for (const c of s.casillas) out.push(`| ${c.renglon} | ${c.concepto} | ${pesos(c.valor)} |`);
    }
    out.push("");
  }
  return out.join("\n");
}
