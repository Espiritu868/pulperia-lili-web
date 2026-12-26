import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";
import { requerirSesionAdmin } from "@/lib/admin-auth";

export const dynamic = "force-dynamic";

export async function GET() {
  const errorAuth = await requerirSesionAdmin();
  if (errorAuth) {
    return errorAuth;
  }

  try {
    const dispositivos = await prisma.dispositivoAutorizado.findMany({
      orderBy: { ultimoAcceso: "desc" },
      select: {
        id: true,
        nombre: true,
        activo: true,
        creadoEn: true,
        ultimoAcceso: true,
      },
    });

    return NextResponse.json({ ok: true, dispositivos }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "No se pudo consultar la lista de dispositivos.",
      },
      { status: 500 }
    );
  }
}
