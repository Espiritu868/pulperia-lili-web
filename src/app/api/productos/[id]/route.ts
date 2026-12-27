import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import prisma from "@/lib/prisma";
import { requerirDispositivoAutorizado } from "@/lib/device-auth";
import {
  serializarProducto,
  validarPayloadProducto,
} from "@/lib/productos";

interface RouteContext {
  params: Promise<{ id: string }>;
}

function parsearIdProducto(rawId: string): number | null {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return null;
  }
  return id;
}

function esErrorNoEncontrado(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2025"
  );
}

export async function PATCH(request: Request, context: RouteContext) {
  const auth = await requerirDispositivoAutorizado();
  if (!auth.autorizado) {
    return auth.respuestaNoAutorizado;
  }

  const { id: rawId } = await context.params;
  const id = parsearIdProducto(rawId);
  if (id === null) {
    return NextResponse.json(
      { ok: false, mensaje: "Identificador de producto no válido." },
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

  const validacion = validarPayloadProducto(body);
  if (!validacion.valido) {
    return NextResponse.json(
      { ok: false, mensaje: validacion.mensaje },
      { status: 400 }
    );
  }

  try {
    // Una sola consulta directa a SQL Server para minimizar latencia de red
    const actualizado = await prisma.producto.update({
      where: { id },
      data: validacion.datos,
    });

    return NextResponse.json(
      { ok: true, producto: serializarProducto(actualizado) },
      { status: 200 }
    );
  } catch (error) {
    if (esErrorNoEncontrado(error)) {
      return NextResponse.json(
        { ok: false, mensaje: "El producto que intentas editar no existe." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        ok: false,
        mensaje: "No se pudo actualizar el producto. Intenta nuevamente.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  const auth = await requerirDispositivoAutorizado();
  if (!auth.autorizado) {
    return auth.respuestaNoAutorizado;
  }

  const { id: rawId } = await context.params;
  const id = parsearIdProducto(rawId);
  if (id === null) {
    return NextResponse.json(
      { ok: false, mensaje: "Identificador de producto no válido." },
      { status: 400 }
    );
  }

  try {
    await prisma.producto.delete({
      where: { id },
    });

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    if (esErrorNoEncontrado(error)) {
      return NextResponse.json(
        { ok: false, mensaje: "El producto ya fue eliminado o no existe." },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        ok: false,
        mensaje: "No se pudo eliminar el producto. Intenta nuevamente.",
      },
      { status: 500 }
    );
  }
}
