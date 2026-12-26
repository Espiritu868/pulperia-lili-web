import { NextResponse } from "next/server";
import prisma from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      {
        ok: false,
        servicio: "Pulpería Lili",
        baseDatos: "no_configurada",
        mensaje: "La variable de entorno DATABASE_URL aún no está configurada.",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }

  try {
    await prisma.$queryRaw`SELECT 1 AS resultado`;

    return NextResponse.json(
      {
        ok: true,
        servicio: "Pulpería Lili",
        baseDatos: "conectada",
        mensaje: "Conexión a SQL Server verificada correctamente (SELECT 1).",
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    );
  } catch {
    // No se exponen detalles internos, hosts ni credenciales en caso de fallo
    return NextResponse.json(
      {
        ok: false,
        servicio: "Pulpería Lili",
        baseDatos: "desconectada",
        mensaje:
          "No fue posible conectar con SQL Server. Verifique la red, credenciales en .env y que la base de datos exista.",
        timestamp: new Date().toISOString(),
      },
      { status: 503 }
    );
  }
}
