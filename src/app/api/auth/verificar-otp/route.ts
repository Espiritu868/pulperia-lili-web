import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  DEVICE_COOKIE_NAME,
  calcularHashToken,
  generarTokenDispositivo,
  obtenerOpcionesCookieDispositivo,
} from "@/lib/device-auth";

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

  const rawCodigo =
    typeof body === "object" &&
    body !== null &&
    "codigo" in body &&
    typeof (body as { codigo: unknown }).codigo === "string"
      ? (body as { codigo: string }).codigo
      : "";

  const rawNombre =
    typeof body === "object" &&
    body !== null &&
    "nombreDispositivo" in body &&
    typeof (body as { nombreDispositivo: unknown }).nombreDispositivo === "string"
      ? (body as { nombreDispositivo: string }).nombreDispositivo
      : "";

  const codigo = rawCodigo.trim();
  const nombreDispositivo = rawNombre.trim().replace(/\s+/g, " ");

  if (!/^\d{6}$/.test(codigo)) {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "Ingresa el código completo de 6 números.",
      },
      { status: 400 }
    );
  }

  if (
    nombreDispositivo.length < 3 ||
    nombreDispositivo.length > 100 ||
    /^GESTION:/i.test(nombreDispositivo)
  ) {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "El nombre del dispositivo no es válido. Vuelve a solicitar el código.",
      },
      { status: 400 }
    );
  }

  try {
    const ahora = new Date();

    // Buscar código OTP vigente, sin usar y asociado al dispositivo solicitado
    const registroOtp = await prisma.codigoOTP.findFirst({
      where: {
        codigo,
        nombreDispositivo,
        usado: false,
        expiraEn: { gt: ahora },
      },
      orderBy: { creadoEn: "desc" },
    });

    if (!registroOtp) {
      return NextResponse.json(
        {
          ok: false,
          mensaje:
            "El código no es válido o ya venció (duran 10 minutos). Revisa los números o solicita uno nuevo.",
        },
        { status: 400 }
      );
    }

    const tokenPlano = generarTokenDispositivo();
    const tokenHash = calcularHashToken(tokenPlano);

    const activado = await prisma.$transaction(async (tx) => {
      // Actualización condicional atómica para evitar reutilización concurrente del mismo OTP
      const consumido = await tx.codigoOTP.updateMany({
        where: {
          id: registroOtp.id,
          usado: false,
          expiraEn: { gt: new Date() },
        },
        data: {
          usado: true,
        },
      });

      if (consumido.count !== 1) {
        return false;
      }

      await tx.dispositivoAutorizado.create({
        data: {
          nombre: nombreDispositivo,
          tokenHash,
          activo: true,
        },
      });

      return true;
    });

    if (!activado) {
      return NextResponse.json(
        {
          ok: false,
          mensaje: "Este código ya fue utilizado o expiró. Solicita un código nuevo.",
        },
        { status: 400 }
      );
    }

    const respuesta = NextResponse.json({ ok: true }, { status: 200 });
    respuesta.cookies.set(
      DEVICE_COOKIE_NAME,
      tokenPlano,
      obtenerOpcionesCookieDispositivo()
    );

    return respuesta;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "Ocurrió un problema al activar el dispositivo. Intenta nuevamente.",
      },
      { status: 500 }
    );
  }
}
