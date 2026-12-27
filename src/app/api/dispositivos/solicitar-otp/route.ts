import crypto from "node:crypto";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requerirDispositivoAutorizado } from "@/lib/device-auth";
import { obtenerDestinatarioOtpAutorizado } from "@/lib/otp-destinatarios";
import {
  enviarCorreoGestionDispositivoOTP,
  type AccionGestionDispositivo,
} from "@/lib/mailer";

const EXPIRACION_OTP_MINUTOS = 10;

export async function POST(request: Request) {
  const auth = await requerirDispositivoAutorizado();
  if (!auth.autorizado) {
    return auth.respuestaNoAutorizado;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, mensaje: "Solicitud inválida." },
      { status: 400 }
    );
  }

  if (typeof body !== "object" || body === null) {
    return NextResponse.json(
      { ok: false, mensaje: "Datos de solicitud no válidos." },
      { status: 400 }
    );
  }

  const payload = body as Record<string, unknown>;

  const rawAccion = payload.accion;
  if (rawAccion !== "EDITAR" && rawAccion !== "ELIMINAR") {
    return NextResponse.json(
      { ok: false, mensaje: "Acción de gestión no válida." },
      { status: 400 }
    );
  }
  const accion: AccionGestionDispositivo = rawAccion;

  const dispositivoId =
    typeof payload.dispositivoId === "number"
      ? payload.dispositivoId
      : Number(payload.dispositivoId);

  if (!Number.isInteger(dispositivoId) || dispositivoId <= 0) {
    return NextResponse.json(
      { ok: false, mensaje: "Identificador de dispositivo no válido." },
      { status: 400 }
    );
  }

  // Validación estricta de correo contra la lista blanca del servidor
  const destinatarioAutorizado = obtenerDestinatarioOtpAutorizado(
    payload.correoDestino
  );
  if (!destinatarioAutorizado) {
    return NextResponse.json(
      {
        ok: false,
        mensaje:
          "El correo seleccionado no pertenece a la lista blanca autorizada.",
      },
      { status: 400 }
    );
  }

  let nuevoNombreLimpio: string | undefined;
  if (accion === "EDITAR") {
    const rawNuevoNombre =
      typeof payload.nuevoNombre === "string" ? payload.nuevoNombre : "";
    nuevoNombreLimpio = rawNuevoNombre.trim().replace(/\s+/g, " ");

    if (
      nuevoNombreLimpio.length < 3 ||
      nuevoNombreLimpio.length > 100 ||
      /^GESTION:/i.test(nuevoNombreLimpio)
    ) {
      return NextResponse.json(
        {
          ok: false,
          mensaje:
            "Escribe un nuevo nombre válido (entre 3 y 100 caracteres).",
        },
        { status: 400 }
      );
    }
  }

  let otpCreadoId: number | null = null;

  try {
    const objetivo = await prisma.dispositivoAutorizado.findUnique({
      where: { id: dispositivoId },
      select: { id: true, nombre: true },
    });

    if (!objetivo) {
      return NextResponse.json(
        { ok: false, mensaje: "El dispositivo seleccionado no existe." },
        { status: 404 }
      );
    }

    const etiquetaAccion = `GESTION:${accion}:${dispositivoId}`;
    const codigo = crypto.randomInt(100000, 1000000).toString();
    const ahora = new Date();
    const expiraEn = new Date(
      ahora.getTime() + EXPIRACION_OTP_MINUTOS * 60 * 1000
    );

    const nuevoOtp = await prisma.$transaction(async (tx) => {
      // 1. Limpiar OTPs expirados
      await tx.codigoOTP.deleteMany({
        where: { expiraEn: { lt: ahora } },
      });

      // 2. Invalidar cualquier OTP previo sin usar con la misma etiqueta de acción y dispositivo
      await tx.codigoOTP.updateMany({
        where: {
          nombreDispositivo: etiquetaAccion,
          usado: false,
        },
        data: {
          usado: true,
        },
      });

      // 3. Crear nuevo OTP de gestión con vigencia de 10 minutos
      return tx.codigoOTP.create({
        data: {
          codigo,
          nombreDispositivo: etiquetaAccion,
          usado: false,
          expiraEn,
        },
        select: { id: true },
      });
    });

    otpCreadoId = nuevoOtp.id;

    // 4. Enviar correo detallando claramente qué acción se está autorizando (NUNCA devolver el código)
    await enviarCorreoGestionDispositivoOTP({
      codigo,
      accion,
      nombreActual: objetivo.nombre,
      nuevoNombre: nuevoNombreLimpio,
      dispositivoSolicitante: auth.dispositivo.nombre,
      correoDestino: destinatarioAutorizado.correo,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    if (otpCreadoId !== null) {
      await prisma.codigoOTP
        .update({
          where: { id: otpCreadoId },
          data: { usado: true },
        })
        .catch(() => {});
    }

    return NextResponse.json(
      {
        ok: false,
        mensaje:
          "No se pudo enviar el código OTP en este momento. Intenta de nuevo en unos segundos.",
      },
      { status: 500 }
    );
  }
}
