import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { DispositivoAutorizado } from "@prisma/client";
import prisma from "@/lib/prisma";

export const DEVICE_COOKIE_NAME = "pl_device_token";
export const DEVICE_COOKIE_MAX_AGE = 400 * 24 * 60 * 60; // 400 días en segundos (máximo Chrome/Safari)

export function generarTokenDispositivo(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function calcularHashToken(token: string): string {
  return crypto.createHash("sha256").update(token, "utf8").digest("hex");
}

export function obtenerOpcionesCookieDispositivo() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DEVICE_COOKIE_MAX_AGE,
  };
}

/**
 * Verifica en el servidor si la petición actual proviene de un dispositivo vinculado y activo.
 * Si es válido, actualiza `ultimoAcceso` en segundo plano y devuelve el dispositivo.
 */
export async function verificarDispositivoActual(): Promise<DispositivoAutorizado | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(DEVICE_COOKIE_NAME)?.value;

  if (!token || token.trim().length === 0) {
    return null;
  }

  const tokenHash = calcularHashToken(token);

  try {
    const dispositivo = await prisma.dispositivoAutorizado.findUnique({
      where: { tokenHash },
    });

    if (!dispositivo || !dispositivo.activo) {
      return null;
    }

    // Actualizar fecha de último acceso en segundo plano sin bloquear la respuesta
    void prisma.dispositivoAutorizado
      .update({
        where: { id: dispositivo.id },
        data: { ultimoAcceso: new Date() },
      })
      .catch(() => {
        // Ignorar fallos transitorios de escritura de auditoría para no interrumpir la lectura
      });

    return dispositivo;
  } catch {
    return null;
  }
}

export type ResultadoDispositivoAutorizado =
  | {
      autorizado: true;
      dispositivo: DispositivoAutorizado;
      respuestaNoAutorizado: null;
    }
  | {
      autorizado: false;
      dispositivo: null;
      respuestaNoAutorizado: NextResponse;
    };

/**
 * Helper reutilizable para proteger cualquier API Route futura (ej. CRUD de productos en Fase 3).
 * Devuelve una respuesta HTTP 401 Unauthorized lista para retornar si el dispositivo no es válido.
 */
export async function requerirDispositivoAutorizado(): Promise<ResultadoDispositivoAutorizado> {
  const dispositivo = await verificarDispositivoActual();

  if (!dispositivo) {
    return {
      autorizado: false,
      dispositivo: null,
      respuestaNoAutorizado: NextResponse.json(
        {
          ok: false,
          mensaje: "Acceso no autorizado. Este dispositivo no está vinculado o fue bloqueado.",
        },
        { status: 401 }
      ),
    };
  }

  return {
    autorizado: true,
    dispositivo,
    respuestaNoAutorizado: null,
  };
}
