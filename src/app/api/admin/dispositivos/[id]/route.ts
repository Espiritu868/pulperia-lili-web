import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requerirSesionAdmin } from "@/lib/admin-auth";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsearId(rawId: string): number | null {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return id;
}

export async function PATCH(_request: Request, context: RouteContext) {
  const errorAuth = await requerirSesionAdmin();
  if (errorAuth) {
    return errorAuth;
  }

  const { id: rawId } = await context.params;
  const id = parsearId(rawId);

  if (id === null) {
    return NextResponse.json(
      { ok: false, mensaje: "Identificador de dispositivo no válido." },
      { status: 400 }
    );
  }

  try {
    const existente = await prisma.dispositivoAutorizado.findUnique({
      where: { id },
      select: { id: true, activo: true },
    });

    if (!existente) {
      return NextResponse.json(
        { ok: false, mensaje: "El dispositivo no existe." },
        { status: 404 }
      );
    }

    const dispositivo = await prisma.dispositivoAutorizado.update({
      where: { id },
      data: { activo: !existente.activo },
      select: {
        id: true,
        nombre: true,
        activo: true,
        creadoEn: true,
        ultimoAcceso: true,
      },
    });

    return NextResponse.json({ ok: true, dispositivo }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "No se pudo actualizar el estado del dispositivo.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const errorAuth = await requerirSesionAdmin();
  if (errorAuth) {
    return errorAuth;
  }

  const { id: rawId } = await context.params;
  const id = parsearId(rawId);

  if (id === null) {
    return NextResponse.json(
      { ok: false, mensaje: "Identificador de dispositivo no válido." },
      { status: 400 }
    );
  }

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

    await prisma.dispositivoAutorizado.delete({
      where: { id },
    });

    return NextResponse.json({ ok: true }, { status: 200 });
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
