import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requerirDispositivoAutorizado } from "@/lib/device-auth";
import {
  serializarProducto,
  validarPayloadProducto,
} from "@/lib/productos";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requerirDispositivoAutorizado();
  if (!auth.autorizado) {
    return auth.respuestaNoAutorizado;
  }

  try {
    const registros = await prisma.producto.findMany({
      orderBy: [{ creadoEn: "desc" }, { id: "desc" }],
    });

    const productos = registros.map(serializarProducto);

    return NextResponse.json({ ok: true, productos }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "No se pudo cargar el catálogo de productos.",
      },
      { status: 500 }
    );
  }
}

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

  const validacion = validarPayloadProducto(body);
  if (!validacion.valido) {
    return NextResponse.json(
      { ok: false, mensaje: validacion.mensaje },
      { status: 400 }
    );
  }

  try {
    const creado = await prisma.producto.create({
      data: validacion.datos,
    });

    return NextResponse.json(
      { ok: true, producto: serializarProducto(creado) },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "No se pudo guardar el producto. Intenta nuevamente.",
      },
      { status: 500 }
    );
  }
}
