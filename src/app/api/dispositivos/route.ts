import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requerirDispositivoAutorizado } from "@/lib/device-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requerirDispositivoAutorizado();
  if (!auth.autorizado) {
    return auth.respuestaNoAutorizado;
  }

  try {
    const registros = await prisma.dispositivoAutorizado.findMany({
      orderBy: { ultimoAcceso: "desc" },
      select: {
        id: true,
        nombre: true,
        activo: true,
        creadoEn: true,
        ultimoAcceso: true,
      },
    });

    const dispositivos = registros.map((d) => ({
      id: d.id,
      nombre: d.nombre,
      activo: d.activo,
      creadoEn: d.creadoEn.toISOString(),
      ultimoAcceso: d.ultimoAcceso.toISOString(),
      esActual: d.id === auth.dispositivo.id,
    }));

    return NextResponse.json({ ok: true, dispositivos }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "No se pudo consultar la lista de dispositivos registrados.",
      },
      { status: 500 }
    );
  }
}
