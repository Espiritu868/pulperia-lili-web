import crypto from "node:crypto";
import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { enviarCorreoOTP } from "@/lib/mailer";
import { obtenerDestinatarioOtpAutorizado } from "@/lib/otp-destinatarios";

const EXPIRACION_OTP_MINUTOS = 10;

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, mensaje: "Solicitud inválida." },
      { status: 400 }
    );
  }

  const rawNombre =
    typeof body === "object" &&
    body !== null &&
    "nombreDispositivo" in body &&
    typeof (body as { nombreDispositivo: unknown }).nombreDispositivo === "string"
      ? (body as { nombreDispositivo: string }).nombreDispositivo
      : "";

  const rawCorreoDestino =
    typeof body === "object" &&
    body !== null &&
    "correoDestino" in body
      ? (body as { correoDestino: unknown }).correoDestino
      : undefined;

  const nombreDispositivo = rawNombre.trim().replace(/\s+/g, " ");

  if (
    nombreDispositivo.length < 3 ||
    nombreDispositivo.length > 100 ||
    /^GESTION:/i.test(nombreDispositivo)
  ) {
    return NextResponse.json(
      {
        ok: false,
        mensaje:
          "Escribe un nombre válido para identificar este celular (entre 3 y 100 caracteres).",
      },
      { status: 400 }
    );
  }

  // Validación estricta contra la lista blanca en el servidor (400 Bad Request si no coincide)
  const destinatarioAutorizado =
    obtenerDestinatarioOtpAutorizado(rawCorreoDestino);

  if (!destinatarioAutorizado) {
    return NextResponse.json(
      {
        ok: false,
        mensaje:
          "El correo seleccionado no está autorizado para recibir códigos de permiso.",
      },
      { status: 400 }
    );
  }

  // Código numérico aleatorio criptográficamente seguro de 6 dígitos (100000 - 999999)
  const codigo = crypto.randomInt(100000, 1000000).toString();
  const ahora = new Date();
  const expiraEn = new Date(ahora.getTime() + EXPIRACION_OTP_MINUTOS * 60 * 1000);

  let otpCreadoId: number | null = null;

  try {
    const nuevoOtp = await prisma.$transaction(async (tx) => {
      // 1. Limpiar códigos expirados antiguos
      await tx.codigoOTP.deleteMany({
        where: { expiraEn: { lt: ahora } },
      });

      // 2. Invalidar cualquier código previo sin usar para este mismo dispositivo
      await tx.codigoOTP.updateMany({
        where: {
          nombreDispositivo,
          usado: false,
        },
        data: {
          usado: true,
        },
      });

      // 3. Guardar el nuevo código con vigencia de 10 minutos
      return tx.codigoOTP.create({
        data: {
          codigo,
          nombreDispositivo,
          usado: false,
          expiraEn,
        },
        select: { id: true },
      });
    });

    otpCreadoId = nuevoOtp.id;

    // 4. Enviar el código exclusivamente al correo canónico validado en la lista blanca
    await enviarCorreoOTP({
      codigo,
      nombreDispositivo,
      correoDestino: destinatarioAutorizado.correo,
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    // Si falló el envío de correo tras crear el registro, invalidarlo para no dejar códigos huérfanos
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
          "No se pudo enviar el código de permiso en este momento. Intenta de nuevo en unos segundos.",
      },
      { status: 500 }
    );
  }
}
