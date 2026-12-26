import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  crearTokenSesionAdmin,
  obtenerOpcionesCookieAdmin,
  validarPinAdmin,
} from "@/lib/admin-auth";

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

  const pin =
    typeof body === "object" &&
    body !== null &&
    "pin" in body &&
    typeof (body as { pin: unknown }).pin === "string"
      ? (body as { pin: string }).pin
      : "";

  if (!pin || pin.trim().length === 0) {
    return NextResponse.json(
      { ok: false, mensaje: "Ingresa el PIN de administrador." },
      { status: 400 }
    );
  }

  const validacion = validarPinAdmin(pin);

  if (!validacion.configurado) {
    return NextResponse.json(
      {
        ok: false,
        mensaje:
          "El PIN de administración aún no está configurado en el servidor (ADMIN_PANEL_PIN).",
      },
      { status: 503 }
    );
  }

  if (!validacion.valido) {
    return NextResponse.json(
      { ok: false, mensaje: "PIN incorrecto. Verifica e intenta nuevamente." },
      { status: 401 }
    );
  }

  const tokenSesion = crearTokenSesionAdmin();
  const respuesta = NextResponse.json({ ok: true }, { status: 200 });
  respuesta.cookies.set(
    ADMIN_COOKIE_NAME,
    tokenSesion,
    obtenerOpcionesCookieAdmin()
  );

  return respuesta;
}
