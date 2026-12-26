import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "pl_admin_session";
export const ADMIN_COOKIE_MAX_AGE = 2 * 60 * 60; // 2 horas en segundos

function obtenerPinConfigurado(): string | null {
  const pin = process.env.ADMIN_PANEL_PIN;
  if (!pin || pin.trim().length === 0) {
    return null;
  }
  return pin.trim();
}

function firmarPayloadAdmin(payload: string, adminPin: string): string {
  return crypto
    .createHmac("sha256", `pulperia-lili-admin-session-v1:${adminPin}`)
    .update(payload, "utf8")
    .digest("hex");
}

/**
 * Valida en tiempo constante el PIN recibido contra process.env.ADMIN_PANEL_PIN.
 */
export function validarPinAdmin(pinIngresado: string): {
  configurado: boolean;
  valido: boolean;
} {
  const pinReal = obtenerPinConfigurado();
  if (!pinReal) {
    return { configurado: false, valido: false };
  }

  const hashIngresado = crypto
    .createHash("sha256")
    .update(pinIngresado.trim(), "utf8")
    .digest();
  const hashReal = crypto
    .createHash("sha256")
    .update(pinReal, "utf8")
    .digest();

  return {
    configurado: true,
    valido: crypto.timingSafeEqual(hashIngresado, hashReal),
  };
}

/**
 * Crea un token firmado con HMAC-SHA256 y expiración embebida de 2 horas.
 * No almacena el PIN ni secretos en la cookie.
 */
export function crearTokenSesionAdmin(): string {
  const pinReal = obtenerPinConfigurado();
  if (!pinReal) {
    throw new Error("ADMIN_PANEL_PIN no está configurado.");
  }

  const expiraMs = Date.now() + ADMIN_COOKIE_MAX_AGE * 1000;
  const nonce = crypto.randomBytes(16).toString("hex");
  const payload = `${expiraMs}.${nonce}`;
  const firma = firmarPayloadAdmin(payload, pinReal);

  return `${payload}.${firma}`;
}

export function obtenerOpcionesCookieAdmin() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: ADMIN_COOKIE_MAX_AGE,
  };
}

/**
 * Verifica criptográficamente la cookie HttpOnly `pl_admin_session` y su vigencia.
 */
export async function verificarSesionAdmin(): Promise<boolean> {
  const pinReal = obtenerPinConfigurado();
  if (!pinReal) {
    return false;
  }

  const cookieStore = await cookies();
  const valorCookie = cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  if (!valorCookie) {
    return false;
  }

  const partes = valorCookie.split(".");
  if (partes.length !== 3) {
    return false;
  }

  const [expiraStr, nonce, firmaRecibida] = partes;
  const expiraMs = Number(expiraStr);

  if (!Number.isFinite(expiraMs) || expiraMs <= Date.now()) {
    return false;
  }

  if (!/^[0-9a-f]{32}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(firmaRecibida)) {
    return false;
  }

  const payload = `${expiraStr}.${nonce}`;
  const firmaEsperada = firmarPayloadAdmin(payload, pinReal);

  const bufRecibida = Buffer.from(firmaRecibida, "hex");
  const bufEsperada = Buffer.from(firmaEsperada, "hex");

  if (bufRecibida.length !== bufEsperada.length) {
    return false;
  }

  return crypto.timingSafeEqual(bufRecibida, bufEsperada);
}

/**
 * Helper para proteger endpoints `/api/admin/*`.
 */
export async function requerirSesionAdmin(): Promise<NextResponse | null> {
  const autenticado = await verificarSesionAdmin();
  if (!autenticado) {
    return NextResponse.json(
      {
        ok: false,
        mensaje: "Sesión de administrador no válida o expirada. Ingrese el PIN nuevamente.",
      },
      { status: 401 }
    );
  }
  return null;
}
