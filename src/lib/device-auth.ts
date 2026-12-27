import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import type { DispositivoAutorizado } from "@prisma/client";
import prisma from "@/lib/prisma";

export const DEVICE_COOKIE_NAME = "pl_device_token";
export const DEVICE_COOKIE_MAX_AGE = 400 * 24 * 60 * 60; // 400 días en segundos (máximo Chrome/Safari)

// Intervalo mínimo para actualizar `ultimoAcceso` (5 minutos) y evitar bloqueos/latencia en SQL Server remoto
const INTERVALO_ACTUALIZACION_ACCESO_MS = 5 * 60 * 1000;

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

interface OpcionesVerificacionDispositivo {
  /**
   * Si es `true`, registra `ultimoAcceso` únicamente cuando hayan transcurrido más de 5 minutos.
   * En mutaciones API (`POST`, `PATCH`, `DELETE`) se desactiva para no abrir escrituras concurrentes.
   */
  registrarAcceso?: boolean;
}

/**
 * Verifica en el servidor si la petición actual proviene de un dispositivo vinculado y activo.
 */
export async function verificarDispositivoActual(
  opciones: OpcionesVerificacionDispositivo = {}
): Promise<DispositivoAutorizado | null> {
  const { registrarAcceso = true } = opciones;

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

    const ahoraMs = Date.now();
    const ultimoAccesoMs = dispositivo.ultimoAcceso.getTime();

    // Solo actualizar en BD si se solicita explícitamente y pasaron > 5 minutos
    // Se usa `await` controlado para no dejar promesas TDS colgadas al congelarse un contenedor serverless
    if (
      registrarAcceso &&
      ahoraMs - ultimoAccesoMs > INTERVALO_ACTUALIZACION_ACCESO_MS
    ) {
      try {
        const ahora = new Date(ahoraMs);
        await prisma.dispositivoAutorizado.update({
          where: { id: dispositivo.id },
          data: { ultimoAcceso: ahora },
        });
        dispositivo.ultimoAcceso = ahora;
      } catch {
        // Ignorar fallos transitorios de auditoría sin afectar el acceso del usuario
      }
    }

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
 * Helper reutilizable para proteger API Routes.
 * No ejecuta escrituras de `ultimoAcceso` para mantener las mutaciones rápidas y sin contención en SQL Server.
 */
export async function requerirDispositivoAutorizado(): Promise<ResultadoDispositivoAutorizado> {
  const dispositivo = await verificarDispositivoActual({
    registrarAcceso: false,
  });

  if (!dispositivo) {
    return {
      autorizado: false,
      dispositivo: null,
      respuestaNoAutorizado: NextResponse.json(
        {
          ok: false,
          mensaje:
            "Acceso no autorizado. Este dispositivo no está vinculado o fue bloqueado.",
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
