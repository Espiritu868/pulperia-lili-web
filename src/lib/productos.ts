import type { Producto } from "@prisma/client";

export interface ProductoDTO {
  id: number;
  nombre: string;
  costo: number;
  precioVenta: number;
  creadoEn: string;
  actualizadoEn: string;
}

const MAX_MONTO_DECIMAL_10_2 = 99999999.99;

export function serializarProducto(producto: Producto): ProductoDTO {
  return {
    id: producto.id,
    nombre: producto.nombre,
    costo: Number(producto.costo),
    precioVenta: Number(producto.precioVenta),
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

export type ResultadoValidacionProducto =
  | {
      valido: true;
      datos: {
        nombre: string;
        costo: number;
        precioVenta: number;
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
  const nombre = rawNombre.trim().replace(/\s+/g, " ");

  if (nombre.length < 2 || nombre.length > 150) {
    return {
      valido: false,
      mensaje:
        "El nombre del producto debe tener entre 2 y 150 caracteres.",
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

  const costo = Math.round(rawCosto * 100) / 100;
  const precioVenta = Math.round(rawPrecioVenta * 100) / 100;

  return {
    valido: true,
    datos: {
      nombre,
      costo,
      precioVenta,
    },
  };
}
