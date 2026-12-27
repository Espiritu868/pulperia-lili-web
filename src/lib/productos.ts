import type { Producto } from "@prisma/client";

export interface ProductoDTO {
  id: number;
  nombre: string;
  costo: number;
  precioVenta: number;
  imagenUrl: string | null;
  creadoEn: string;
  actualizadoEn: string;
}

const MAX_MONTO_DECIMAL_10_2 = 99999999.99;
const MAX_LONGITUD_IMAGEN_URL = 500;

export function serializarProducto(producto: Producto): ProductoDTO {
  return {
    id: producto.id,
    nombre: producto.nombre,
    costo: Number(producto.costo),
    precioVenta: Number(producto.precioVenta),
    imagenUrl: producto.imagenUrl ?? null,
    creadoEn: producto.creadoEn.toISOString(),
    actualizadoEn: producto.actualizadoEn.toISOString(),
  };
}

function tieneMaximoDosDecimales(valor: number): boolean {
  const multiplicado = valor * 100;
  return Math.abs(Math.round(multiplicado) - multiplicado) < 1e-6;
}

function parsearNumero(valor: unknown): number | null {
  if (typeof valor === "number") {
    return Number.isFinite(valor) ? valor : null;
  }
  if (typeof valor === "string") {
    const limpio = valor.trim().replace(",", ".");
    if (!/^-?\d+(\.\d+)?$/.test(limpio)) {
      return null;
    }
    const num = Number(limpio);
    return Number.isFinite(num) ? num : null;
  }
  return null;
}

function validarImagenUrlOpcional(
  valor: unknown
): { valido: true; url: string | null } | { valido: false; mensaje: string } {
  if (valor === undefined || valor === null) {
    return { valido: true, url: null };
  }

  if (typeof valor !== "string") {
    return {
      valido: false,
      mensaje: "El formato de la imagen del producto no es válido.",
    };
  }

  const limpia = valor.trim();
  if (limpia.length === 0) {
    return { valido: true, url: null };
  }

  if (limpia.length > MAX_LONGITUD_IMAGEN_URL) {
    return {
      valido: false,
      mensaje: "La dirección de la imagen supera el límite de 500 caracteres.",
    };
  }

  try {
    const parsed = new URL(limpia);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return {
        valido: false,
        mensaje: "La dirección de la imagen debe iniciar con http:// o https://.",
      };
    }
    return { valido: true, url: limpia };
  } catch {
    return {
      valido: false,
      mensaje: "La dirección de la imagen no es una URL válida.",
    };
  }
}

export type ResultadoValidacionProducto =
  | {
      valido: true;
      datos: {
        nombre: string;
        costo: number;
        precioVenta: number;
        imagenUrl: string | null;
      };
    }
  | {
      valido: false;
      mensaje: string;
    };

export function validarPayloadProducto(
  body: unknown
): ResultadoValidacionProducto {
  if (typeof body !== "object" || body === null) {
    return { valido: false, mensaje: "Datos del producto no válidos." };
  }

  const registro = body as Record<string, unknown>;

  const rawNombre = typeof registro.nombre === "string" ? registro.nombre : "";
  const nombre = rawNombre.trim().replace(/\s+/g, " ").toUpperCase();

  if (nombre.length < 2 || nombre.length > 150) {
    return {
      valido: false,
      mensaje: "El nombre del producto debe tener entre 2 y 150 caracteres.",
    };
  }

  const rawCosto = parsearNumero(registro.costo);
  if (
    rawCosto === null ||
    rawCosto < 0 ||
    rawCosto > MAX_MONTO_DECIMAL_10_2
  ) {
    return {
      valido: false,
      mensaje: "Ingresa un precio de costo válido (mayor o igual a L 0.00).",
    };
  }

  if (!tieneMaximoDosDecimales(rawCosto)) {
    return {
      valido: false,
      mensaje: "El precio de costo puede tener como máximo 2 decimales.",
    };
  }

  const rawPrecioVenta = parsearNumero(registro.precioVenta);
  if (
    rawPrecioVenta === null ||
    rawPrecioVenta <= 0 ||
    rawPrecioVenta > MAX_MONTO_DECIMAL_10_2
  ) {
    return {
      valido: false,
      mensaje: "Ingresa un precio de venta válido (mayor a L 0.00).",
    };
  }

  if (!tieneMaximoDosDecimales(rawPrecioVenta)) {
    return {
      valido: false,
      mensaje: "El precio de venta puede tener como máximo 2 decimales.",
    };
  }

  const validacionImagen = validarImagenUrlOpcional(registro.imagenUrl);
  if (!validacionImagen.valido) {
    return {
      valido: false,
      mensaje: validacionImagen.mensaje,
    };
  }

  const costo = Math.round(rawCosto * 100) / 100;
  const precioVenta = Math.round(rawPrecioVenta * 100) / 100;

  return {
    valido: true,
    datos: {
      nombre,
      costo,
      precioVenta,
      imagenUrl: validacionImagen.url,
    },
  };
}
