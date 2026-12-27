import { NextResponse } from "next/server";
import { requerirDispositivoAutorizado } from "@/lib/device-auth";
import { buscarImagenesProductoWeb } from "@/lib/buscar-imagenes";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const auth = await requerirDispositivoAutorizado();
  if (!auth.autorizado) {
    return auth.respuestaNoAutorizado;
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().replace(/\s+/g, " ");
  const rawOffset = Number(searchParams.get("offset") ?? "0");
  const offset = Number.isInteger(rawOffset) && rawOffset >= 0 ? rawOffset : 0;

  if (q.length < 2) {
    return NextResponse.json({ imagenes: [] }, { status: 200 });
  }

  const imagenes = await buscarImagenesProductoWeb(q, offset);

  return NextResponse.json(
    { imagenes },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
