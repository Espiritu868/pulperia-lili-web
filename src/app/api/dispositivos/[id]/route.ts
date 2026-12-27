import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import {
  DEVICE_COOKIE_NAME,
  requerirDispositivoAutorizado,
} from "@/lib/device-auth";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsearIdDispositivo(rawId: string): number | null {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return id;
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requerirDispositivoAutorizado();
  if (!auth.autorizado) {
    return auth.respuestaNoAutorizado;
  }

  const { id: rawId } = await context.params;
  const id = parsearIdDispositivo(rawId);
  if (id === null) {
    return NextResponse.json(
      { ok: false, mensaje: "Identificador de dispositivo no válido." },
      { status: 400 }
    );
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

  const payload =
    typeof body === "object" && body !== null
      ? (body as Record<string, unknown>)
      : {};

  const rawNuevoNombre =
    typeof payload.nuevoNombre === "string" ? payload.nuevoNombre : "";
  const nuevoNombre = rawNuevoNombre.trim().replace(/\s+/g, " ");

  if (
    nuevoNombre.length < 3 ||
    nuevoNombre.length > 100 ||
    /^GESTION:/i.test(nuevoNombre)
  ) {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "El nuevo nombre debe tener entre 3 y 100 caracteres.",
      },
      { status: 400 }
    );
  }

  const codigo =
    typeof payload.codigo === "string" ? payload.codigo.trim() : "";
  if (!/^\d{6}$/.test(codigo)) {
    return NextResponse.json(
      { ok: false, mensaje: "Ingresa el código OTP completo de 6 dígitos." },
      { status: 400 }
    );
  }

  const etiquetaAccion = `GESTION:EDITAR:${id}`;

  try {
    const existente = await prisma.dispositivoAutorizado.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existente) {
      return NextResponse.json(
        { ok: false, mensaje: "El dispositivo no existe." },
        { status: 404 }
      );
    }

    const resultado = await prisma.$transaction(async (tx) => {
      // Consumo atómico del OTP específico para GESTION:EDITAR:{id}
      const consumido = await tx.codigoOTP.updateMany({
        where: {
          nombreDispositivo: etiquetaAccion,
          codigo,
          usado: false,
          expiraEn: { gt: new Date() },
        },
        data: {
          usado: true,
        },
      });

      if (consumido.count !== 1) {
        return null;
      }

      return tx.dispositivoAutorizado.update({
        where: { id },
        data: { nombre: nuevoNombre },
        select: {
          id: true,
          nombre: true,
          activo: true,
          creadoEn: true,
          ultimoAcceso: true,
        },
      });
    });

    if (!resultado) {
      return NextResponse.json(
        {
          ok: false,
          mensaje:
            "El código OTP no es válido o ya venció (duran 10 minutos). Solicita uno nuevo.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        dispositivo: {
          id: resultado.id,
          nombre: resultado.nombre,
          activo: resultado.activo,
          creadoEn: resultado.creadoEn.toISOString(),
          ultimoAcceso: resultado.ultimoAcceso.toISOString(),
          esActual: resultado.id === auth.dispositivo.id,
        },
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "No se pudo actualizar el nombre del dispositivo.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(request: Request, context: RouteContext) {
  const auth = await requerirDispositivoAutorizado();
  if (!auth.autorizado) {
    return auth.respuestaNoAutorizado;
  }

  const { id: rawId } = await context.params;
  const id = parsearIdDispositivo(rawId);
  if (id === null) {
    return NextResponse.json(
      { ok: false, mensaje: "Identificador de dispositivo no válido." },
      { status: 400 }
    );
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

  const codigo =
    typeof body === "object" &&
    body !== null &&
    "codigo" in body &&
    typeof (body as { codigo: unknown }).codigo === "string"
      ? (body as { codigo: string }).codigo.trim()
      : "";

  if (!/^\d{6}$/.test(codigo)) {
    return NextResponse.json(
      { ok: false, mensaje: "Ingresa el código OTP completo de 6 dígitos." },
      { status: 400 }
    );
  }

  const etiquetaAccion = `GESTION:ELIMINAR:${id}`;
  const esDispositivoActual = id === auth.dispositivo.id;

  try {
    const existente = await prisma.dispositivoAutorizado.findUnique({
      where: { id },
      select: { id: true },
    });

    if (!existente) {
      return NextResponse.json(
        { ok: false, mensaje: "El dispositivo ya fue eliminado o no existe." },
        { status: 404 }
      );
    }

    const eliminado = await prisma.$transaction(async (tx) => {
      // Consumo atómico del OTP específico para GESTION:ELIMINAR:{id}
      const consumido = await tx.codigoOTP.updateMany({
        where: {
          nombreDispositivo: etiquetaAccion,
          codigo,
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

      await tx.dispositivoAutorizado.delete({
        where: { id },
      });

      return true;
    });

    if (!eliminado) {
      return NextResponse.json(
        {
          ok: false,
          mensaje:
            "El código OTP no es válido o ya venció (duran 10 minutos). Solicita uno nuevo.",
        },
        { status: 400 }
      );
    }

    const respuesta = NextResponse.json(
      { ok: true, eliminoActual: esDispositivoActual },
      { status: 200 }
    );

    if (esDispositivoActual) {
      respuesta.cookies.set(DEVICE_COOKIE_NAME, "", {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 0,
      });
    }

    return respuesta;
  } catch {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "No se pudo eliminar el dispositivo.",
      },
      { status: 500 }
    );
  }
}
