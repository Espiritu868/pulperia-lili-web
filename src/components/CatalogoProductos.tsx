"use client";

import { useState, useMemo, useRef, useEffect, FormEvent, ReactNode } from "react";
import { useRouter } from "next/navigation";
import ModalGestionUsuarios from "@/components/ModalGestionUsuarios";
import type { ProductoDTO } from "@/lib/productos";

interface OpcionMenuOculto {
  id: string;
  etiqueta: string;
  icono: ReactNode;
  alSeleccionar: () => void;
}

interface CatalogoProductosProps {
  productosIniciales: ProductoDTO[];
  errorInicial?: boolean;
}

type ModoFormulario =
  | { tipo: "CERRADO" }
  | { tipo: "CREAR" }
  | { tipo: "EDITAR"; producto: ProductoDTO };

const formateadorLempiras = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatearLempiras(monto: number): string {
  return `L ${formateadorLempiras.format(monto)}`;
}

function normalizarParaBusqueda(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function ordenarAlfabeticamente(lista: ProductoDTO[]): ProductoDTO[] {
  return [...lista].sort((a, b) =>
    a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" })
  );
}

function limpiarEntradaDecimal(valor: string): string {
  // Permitir dígitos y un único separador decimal (convirtiendo coma en punto)
  const conPunto = valor.replace(/,/g, ".").replace(/[^0-9.]/g, "");
  const partes = conPunto.split(".");
  if (partes.length <= 1) {
    return partes[0] ?? "";
  }
  return `${partes[0]}.${partes.slice(1).join("").slice(0, 2)}`;
}

function parsearMontoInput(texto: string): number | null {
  const limpio = texto.trim().replace(",", ".");
  if (limpio === "" || !/^\d+(\.\d{1,2})?$/.test(limpio)) {
    return null;
  }
  const numero = Number(limpio);
  return Number.isFinite(numero) ? numero : null;
}

export default function CatalogoProductos({
  productosIniciales,
  errorInicial = false,
}: CatalogoProductosProps) {
  const router = useRouter();
  const inputBusquedaRef = useRef<HTMLInputElement>(null);

  const [productos, setProductos] = useState<ProductoDTO[]>(() =>
    ordenarAlfabeticamente(productosIniciales)
  );
  const [busqueda, setBusqueda] = useState("");
  const [errorCarga, setErrorCarga] = useState(errorInicial);
  const [recargandoLista, setRecargandoLista] = useState(false);

  // Estado del modal Crear / Editar
  const [modalFormulario, setModalFormulario] = useState<ModoFormulario>({
    tipo: "CERRADO",
  });
  const [nombreForm, setNombreForm] = useState("");
  const [costoForm, setCostoForm] = useState("");
  const [precioVentaForm, setPrecioVentaForm] = useState("");
  const [guardandoForm, setGuardandoForm] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  // Estado del modal de confirmación para Eliminar
  const [productoAEliminar, setProductoAEliminar] =
    useState<ProductoDTO | null>(null);
  const [eliminando, setEliminando] = useState(false);
  const [errorEliminar, setErrorEliminar] = useState<string | null>(null);

  // Aviso breve de confirmación de acciones
  const [avisoExito, setAvisoExito] = useState<string | null>(null);

  // Menú oculto extensible en el ícono "PL"
  const menuLogoRef = useRef<HTMLDivElement>(null);
  const [menuOcultoAbierto, setMenuOcultoAbierto] = useState(false);
  const [modalUsuariosAbierto, setModalUsuariosAbierto] = useState(false);

  useEffect(() => {
    if (!menuOcultoAbierto) return;

    function manejarClickFuera(evento: MouseEvent | TouchEvent) {
      if (
        menuLogoRef.current &&
        !menuLogoRef.current.contains(evento.target as Node)
      ) {
        setMenuOcultoAbierto(false);
      }
    }

    function manejarEscape(evento: KeyboardEvent) {
      if (evento.key === "Escape") {
        setMenuOcultoAbierto(false);
      }
    }

    document.addEventListener("mousedown", manejarClickFuera);
    document.addEventListener("touchstart", manejarClickFuera);
    document.addEventListener("keydown", manejarEscape);

    return () => {
      document.removeEventListener("mousedown", manejarClickFuera);
      document.removeEventListener("touchstart", manejarClickFuera);
      document.removeEventListener("keydown", manejarEscape);
    };
  }, [menuOcultoAbierto]);

  const opcionesMenuOculto: OpcionMenuOculto[] = [
    {
      id: "gestion-usuarios",
      etiqueta: "Gestión de usuarios",
      icono: (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={2.1}
          className="h-4 w-4 shrink-0 text-primario"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m13-10a4 4 0 1 0 0-8m-6 4a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm13 14v-2a4 4 0 0 0-3-3.87"
          />
        </svg>
      ),
      alSeleccionar: () => {
        setMenuOcultoAbierto(false);
        setModalUsuariosAbierto(true);
      },
    },
  ];

  function mostrarAvisoTemporal(texto: string) {
    setAvisoExito(texto);
    window.setTimeout(() => {
      setAvisoExito((actual) => (actual === texto ? null : actual));
    }, 3000);
  }

  // Filtrado instantáneo insensible a mayúsculas y tildes/acentos
  const productosFiltrados = useMemo(() => {
    const consulta = normalizarParaBusqueda(busqueda);
    if (!consulta) {
      return productos;
    }
    const terminos = consulta.split(/\s+/).filter(Boolean);
    return productos.filter((p) => {
      const nombreNorm = normalizarParaBusqueda(p.nombre);
      return terminos.every((termino) => nombreNorm.includes(termino));
    });
  }, [productos, busqueda]);

  // Cálculo en vivo para el aviso preventivo suave (venta < costo)
  const mostrarAvisoVentaMenorCosto = useMemo(() => {
    const costoNum = parsearMontoInput(costoForm);
    const ventaNum = parsearMontoInput(precioVentaForm);
    if (costoNum === null || ventaNum === null) {
      return false;
    }
    return ventaNum > 0 && ventaNum < costoNum;
  }, [costoForm, precioVentaForm]);

  function abrirModalCrear() {
    setNombreForm("");
    setCostoForm("");
    setPrecioVentaForm("");
    setErrorForm(null);
    setModalFormulario({ tipo: "CREAR" });
  }

  function abrirModalEditar(producto: ProductoDTO) {
    setNombreForm(producto.nombre);
    setCostoForm(producto.costo.toFixed(2));
    setPrecioVentaForm(producto.precioVenta.toFixed(2));
    setErrorForm(null);
    setModalFormulario({ tipo: "EDITAR", producto });
  }

  function cerrarModalFormulario() {
    if (guardandoForm) return;
    setModalFormulario({ tipo: "CERRADO" });
    setErrorForm(null);
  }

  async function recargarProductosDesdeServidor() {
    setRecargandoLista(true);
    try {
      const res = await fetch("/api/productos", { cache: "no-store" });
      if (res.status === 401) {
        router.refresh();
        return;
      }
      const datos = (await res.json()) as {
        ok?: boolean;
        productos?: ProductoDTO[];
      };
      if (res.ok && datos.ok && datos.productos) {
        setProductos(ordenarAlfabeticamente(datos.productos));
        setErrorCarga(false);
      }
    } catch {
      setErrorCarga(true);
    } finally {
      setRecargandoLista(false);
    }
  }

  async function manejarGuardarProducto(e: FormEvent) {
    e.preventDefault();
    if (modalFormulario.tipo === "CERRADO") return;
    setErrorForm(null);

    const nombreLimpio = nombreForm.trim().replace(/\s+/g, " ");
    if (nombreLimpio.length < 2 || nombreLimpio.length > 150) {
      setErrorForm("Escribe el nombre del producto (mínimo 2 letras).");
      return;
    }

    const costoNum = parsearMontoInput(costoForm);
    if (costoNum === null || costoNum < 0) {
      setErrorForm("Escribe un precio de costo válido (ejemplo: 20 o 20.50).");
      return;
    }

    const ventaNum = parsearMontoInput(precioVentaForm);
    if (ventaNum === null || ventaNum <= 0) {
      setErrorForm(
        "Escribe un precio de venta mayor a L 0.00 (ejemplo: 25 o 25.50)."
      );
      return;
    }

    setGuardandoForm(true);
    const esEdicion = modalFormulario.tipo === "EDITAR";
    const url = esEdicion
      ? `/api/productos/${modalFormulario.producto.id}`
      : "/api/productos";
    const metodo = esEdicion ? "PATCH" : "POST";

    try {
      const res = await fetch(url, {
        method: metodo,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nombre: nombreLimpio,
          costo: costoNum,
          precioVenta: ventaNum,
        }),
      });

      if (res.status === 401) {
        router.refresh();
        return;
      }

      const datos = (await res.json()) as {
        ok?: boolean;
        producto?: ProductoDTO;
        mensaje?: string;
      };

      if (!res.ok || !datos.ok || !datos.producto) {
        setErrorForm(
          datos.mensaje ?? "No se pudo guardar el producto. Intenta de nuevo."
        );
        return;
      }

      const productoGuardado = datos.producto;

      setProductos((prev) => {
        const nuevaLista = esEdicion
          ? prev.map((p) =>
              p.id === productoGuardado.id ? productoGuardado : p
            )
          : [...prev, productoGuardado];
        return ordenarAlfabeticamente(nuevaLista);
      });

      setModalFormulario({ tipo: "CERRADO" });
      mostrarAvisoTemporal(
        esEdicion ? "Producto actualizado" : "Producto agregado"
      );
    } catch {
      setErrorForm(
        "Sin conexión a internet. Revisa tu señal e intenta guardar otra vez."
      );
    } finally {
      setGuardandoForm(false);
    }
  }

  async function confirmarEliminacionProducto() {
    if (!productoAEliminar) return;
    setErrorEliminar(null);
    setEliminando(true);

    try {
      const res = await fetch(`/api/productos/${productoAEliminar.id}`, {
        method: "DELETE",
      });

      if (res.status === 401) {
        router.refresh();
        return;
      }

      const datos = (await res.json()) as { ok?: boolean; mensaje?: string };

      if (!res.ok && res.status !== 404) {
        setErrorEliminar(
          datos.mensaje ?? "No se pudo eliminar el producto. Intenta otra vez."
        );
        return;
      }

      const idEliminado = productoAEliminar.id;
      setProductos((prev) => prev.filter((p) => p.id !== idEliminado));
      setProductoAEliminar(null);
      mostrarAvisoTemporal("Producto eliminado");
    } catch {
      setErrorEliminar(
        "Sin conexión a internet. Revisa tu señal e intenta otra vez."
      );
    } finally {
      setEliminando(false);
    }
  }

  function limpiarBusqueda() {
    setBusqueda("");
    inputBusquedaRef.current?.focus();
  }

  const textoTotalProductos =
    productos.length === 1 ? "1 producto" : `${productos.length} productos`;

  return (
    <div className="min-h-screen bg-fondo flex flex-col">
      {/* Bloque superior fijo: Encabezado #084C83 + Buscador gigante */}
      <div className="sticky top-0 z-30 shadow-md">
        <header className="bg-primario border-b-4 border-acento">
          <div className="mx-auto max-w-3xl px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div ref={menuLogoRef} className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setMenuOcultoAbierto((prev) => !prev)}
                  aria-expanded={menuOcultoAbierto}
                  aria-haspopup="menu"
                  aria-label="Pulpería Lili"
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 border-2 border-acento cursor-default select-none focus:outline-none"
                >
                  <span className="text-lg font-extrabold tracking-wide text-white">
                    P<span className="text-acento">L</span>
                  </span>
                </button>

                {menuOcultoAbierto && (
                  <div
                    role="menu"
                    className="absolute left-0 top-full mt-2 w-56 rounded-2xl bg-tarjeta shadow-xl border border-slate-200 py-1.5 z-50 overflow-hidden"
                  >
                    {opcionesMenuOculto.map((opcion) => (
                      <button
                        key={opcion.id}
                        type="button"
                        role="menuitem"
                        onClick={opcion.alSeleccionar}
                        className="w-full px-4 py-3 text-left text-sm font-bold text-slate-800 hover:bg-slate-100 active:bg-slate-200 flex items-center gap-2.5 transition"
                      >
                        {opcion.icono}
                        <span>{opcion.etiqueta}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-extrabold text-white leading-tight truncate">
                  Pulpería Lili
                </h1>
                <p className="text-xs sm:text-sm text-slate-200 font-medium">
                  {textoTotalProductos}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={abrirModalCrear}
              className="shrink-0 min-h-[48px] rounded-xl bg-acento hover:brightness-95 active:scale-[0.98] text-slate-950 font-extrabold text-base sm:text-lg px-4 sm:px-5 py-2.5 shadow-sm inline-flex items-center gap-1.5 transition"
            >
              <span aria-hidden="true" className="text-xl leading-none">
                +
              </span>
              <span>Agregar</span>
            </button>
          </div>
        </header>

        {/* Buscador gigante fijo justo debajo del header */}
        <div className="bg-fondo/95 backdrop-blur-sm border-b border-slate-200 px-3 py-3 sm:px-4">
          <div className="mx-auto max-w-3xl relative flex items-center">
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2.5}
              className="pointer-events-none absolute left-4 h-6 w-6 text-primario"
            >
              <circle cx="11" cy="11" r="7" />
              <path strokeLinecap="round" d="m20 20-3.5-3.5" />
            </svg>

            <input
              ref={inputBusquedaRef}
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar producto..."
              aria-label="Buscar producto"
              autoComplete="off"
              className="w-full min-h-[56px] rounded-2xl border-2 border-slate-300 focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 bg-tarjeta pl-12 pr-14 py-3 text-lg sm:text-xl font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal shadow-sm transition"
            />

            {busqueda.length > 0 && (
              <button
                type="button"
                onClick={limpiarBusqueda}
                aria-label="Limpiar búsqueda"
                className="absolute right-2 min-h-[44px] min-w-[44px] rounded-xl bg-slate-200 hover:bg-slate-300 active:scale-95 text-slate-800 font-black text-lg flex items-center justify-center transition"
              >
                X
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Contenido principal */}
      <main className="mx-auto w-full max-w-3xl flex-1 px-3 py-4 sm:px-4 sm:py-6 space-y-4">
        {/* Aviso temporal de confirmación */}
        {avisoExito && (
          <div
            role="status"
            className="rounded-2xl bg-emerald-50 border-2 border-emerald-400 px-4 py-3 text-emerald-950 font-bold text-base text-center shadow-sm"
          >
            {avisoExito}
          </div>
        )}

        {/* Error de carga inicial con opción de reintento */}
        {errorCarga && (
          <div
            role="alert"
            className="rounded-2xl bg-red-50 border-2 border-peligro p-5 text-center space-y-3"
          >
            <p className="text-base font-bold text-peligro">
              No se pudieron cargar los productos en este momento.
            </p>
            <button
              type="button"
              onClick={recargarProductosDesdeServidor}
              disabled={recargandoLista}
              className="min-h-[48px] rounded-xl bg-primario text-white font-extrabold px-5 py-2.5 text-base"
            >
              {recargandoLista ? "Cargando..." : "Intentar de nuevo"}
            </button>
          </div>
        )}

        {/* Estados vacíos o lista de tarjetas */}
        {!errorCarga && productos.length === 0 ? (
          <section className="rounded-3xl bg-tarjeta border border-slate-200 p-8 text-center shadow-sm space-y-4 mt-2">
            <p className="text-xl font-extrabold text-primario">
              Todavía no hay productos guardados
            </p>
            <p className="text-base text-slate-600">
              Toca el botón amarillo para registrar el primer producto con su
              precio.
            </p>
            <button
              type="button"
              onClick={abrirModalCrear}
              className="min-h-[54px] rounded-2xl bg-acento hover:brightness-95 active:scale-[0.98] text-slate-950 font-extrabold text-lg px-6 py-3.5 shadow-sm inline-flex items-center gap-2 transition"
            >
              <span aria-hidden="true" className="text-2xl leading-none">
                +
              </span>
              <span>Agregar primer producto</span>
            </button>
          </section>
        ) : !errorCarga && productosFiltrados.length === 0 ? (
          <section className="rounded-3xl bg-tarjeta border border-slate-200 p-8 text-center shadow-sm space-y-4 mt-2">
            <p className="text-xl font-extrabold text-slate-800">
              No encontramos &laquo;{busqueda.trim()}&raquo;
            </p>
            <p className="text-base text-slate-600">
              Revisa cómo está escrito o toca abajo para ver todos los
              productos.
            </p>
            <button
              type="button"
              onClick={limpiarBusqueda}
              className="min-h-[50px] rounded-2xl bg-primario hover:opacity-95 text-white font-extrabold text-base px-6 py-3 shadow-sm transition"
            >
              Ver todos los productos
            </button>
          </section>
        ) : (
          <div className="space-y-3">
            {productosFiltrados.map((producto) => (
              <article
                key={producto.id}
                className="rounded-2xl bg-tarjeta border border-slate-200 shadow-sm p-4 sm:p-5"
              >
                <div className="flex items-start justify-between gap-4">
                  {/* Nombre y costo discreto */}
                  <div className="min-w-0 flex-1">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug break-words">
                      {producto.nombre}
                    </h2>
                    <p className="mt-1.5 text-sm font-medium text-slate-500">
                      Costo: {formatearLempiras(producto.costo)}
                    </p>
                  </div>

                  {/* Precio de Venta: elemento MÁS grande y destacado */}
                  <div className="shrink-0 text-right">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Precio
                    </span>
                    <p className="text-3xl sm:text-4xl font-black text-primario tracking-tight leading-none mt-0.5">
                      {formatearLempiras(producto.precioVenta)}
                    </p>
                  </div>
                </div>

                {/* Botones claros con ícono + texto */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => abrirModalEditar(producto)}
                    className="min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-[0.98] text-primario font-bold text-base px-4 py-2 inline-flex items-center gap-2 transition"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.2}
                      className="h-4 w-4 shrink-0"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M16.862 3.487a2.1 2.1 0 1 1 2.97 2.97L8.25 18.04 4 19l.96-4.25L16.862 3.487Z"
                      />
                    </svg>
                    <span>Editar</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setErrorEliminar(null);
                      setProductoAEliminar(producto);
                    }}
                    className="min-h-[44px] rounded-xl bg-red-50 hover:bg-red-100 active:scale-[0.98] text-peligro border border-peligro/25 font-bold text-base px-4 py-2 inline-flex items-center gap-2 transition"
                  >
                    <svg
                      aria-hidden="true"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.2}
                      className="h-4 w-4 shrink-0"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M19 7l-.867 12.142A2 2 0 0 1 16.138 21H7.862a2 2 0 0 1-1.995-1.858L5 7m5 4v6m4-6v6M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3M4 7h16"
                      />
                    </svg>
                    <span>Eliminar</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </main>

      {/* Modal Crear / Editar Producto */}
      {modalFormulario.tipo !== "CERRADO" && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-producto"
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-900/60 p-3 sm:p-4 overflow-y-auto"
        >
          <div className="my-4 w-full max-w-md rounded-3xl bg-tarjeta shadow-2xl border border-slate-200 overflow-hidden">
            <header className="bg-primario px-6 py-5 border-b-4 border-acento">
              <h2
                id="titulo-modal-producto"
                className="text-2xl font-extrabold text-white"
              >
                {modalFormulario.tipo === "CREAR"
                  ? "Agregar producto"
                  : "Editar producto"}
              </h2>
            </header>

            <form
              onSubmit={manejarGuardarProducto}
              className="p-5 sm:p-6 space-y-5"
            >
              {errorForm && (
                <div
                  role="alert"
                  className="rounded-2xl bg-red-50 border-2 border-peligro p-4 text-peligro font-bold text-base"
                >
                  {errorForm}
                </div>
              )}

              {/* Campo 1: Nombre del producto */}
              <div className="space-y-1.5">
                <label
                  htmlFor="campo-nombre-producto"
                  className="block text-base font-extrabold text-slate-800"
                >
                  Nombre del producto
                </label>
                <input
                  id="campo-nombre-producto"
                  type="text"
                  value={nombreForm}
                  onChange={(e) => setNombreForm(e.target.value)}
                  placeholder="Ej. Azúcar 1 lb"
                  maxLength={150}
                  required
                  autoFocus
                  disabled={guardandoForm}
                  className="w-full min-h-[54px] rounded-2xl border-2 border-slate-300 focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 px-4 py-3 text-lg font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal"
                />
              </div>

              {/* Campo 2: Precio de Costo (L) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="campo-costo-producto"
                  className="block text-base font-extrabold text-slate-800"
                >
                  Precio de Costo (L)
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-4 text-lg font-extrabold text-slate-500">
                    L
                  </span>
                  <input
                    id="campo-costo-producto"
                    type="text"
                    inputMode="decimal"
                    value={costoForm}
                    onChange={(e) =>
                      setCostoForm(limpiarEntradaDecimal(e.target.value))
                    }
                    placeholder="0.00"
                    required
                    disabled={guardandoForm}
                    className="w-full min-h-[54px] rounded-2xl border-2 border-slate-300 focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 pl-10 pr-4 py-3 text-xl font-bold text-slate-900 placeholder:text-slate-400 placeholder:font-normal"
                  />
                </div>
              </div>

              {/* Campo 3: Precio de Venta (L) */}
              <div className="space-y-1.5">
                <label
                  htmlFor="campo-venta-producto"
                  className="block text-base font-extrabold text-primario"
                >
                  Precio de Venta (L)
                </label>
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-4 text-xl font-black text-primario">
                    L
                  </span>
                  <input
                    id="campo-venta-producto"
                    type="text"
                    inputMode="decimal"
                    value={precioVentaForm}
                    onChange={(e) =>
                      setPrecioVentaForm(limpiarEntradaDecimal(e.target.value))
                    }
                    placeholder="0.00"
                    required
                    disabled={guardandoForm}
                    className="w-full min-h-[58px] rounded-2xl border-2 border-primario/50 focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 pl-10 pr-4 py-3 text-2xl font-black text-primario placeholder:text-slate-300 placeholder:font-normal"
                  />
                </div>
              </div>

              {/* Aviso preventivo suave si venta < costo (no bloquea el guardado) */}
              {mostrarAvisoVentaMenorCosto && (
                <div
                  role="status"
                  className="rounded-2xl bg-amber-50 border-2 border-acento px-4 py-3 text-amber-950 font-bold text-base"
                >
                  Ojo: el precio de venta es menor al costo
                </div>
              )}

              {/* Botones grandes Guardar / Cancelar */}
              <div className="pt-2 flex flex-col gap-2.5">
                <button
                  type="submit"
                  disabled={guardandoForm}
                  className="w-full min-h-[56px] rounded-2xl bg-primario hover:opacity-95 active:scale-[0.99] disabled:opacity-60 text-white font-extrabold text-lg px-5 py-3.5 shadow-md transition"
                >
                  {guardandoForm ? "Guardando..." : "Guardar"}
                </button>
                <button
                  type="button"
                  onClick={cerrarModalFormulario}
                  disabled={guardandoForm}
                  className="w-full min-h-[52px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-base px-5 py-3 transition"
                >
                  Cancelar
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal de Confirmación para Eliminar */}
      {productoAEliminar && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-eliminar"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-tarjeta shadow-2xl border border-slate-200 overflow-hidden">
            <header className="bg-peligro px-6 py-5">
              <h2
                id="titulo-modal-eliminar"
                className="text-2xl font-extrabold text-white"
              >
                Confirmar eliminación
              </h2>
            </header>

            <div className="p-6 space-y-5">
              {errorEliminar && (
                <div
                  role="alert"
                  className="rounded-2xl bg-red-50 border-2 border-peligro p-4 text-peligro font-bold text-base"
                >
                  {errorEliminar}
                </div>
              )}

              <p className="text-lg text-slate-800 leading-relaxed">
                ¿Seguro que quieres eliminar{" "}
                <strong className="font-extrabold text-slate-950">
                  {productoAEliminar.nombre}
                </strong>
                ?
              </p>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={confirmarEliminacionProducto}
                  disabled={eliminando}
                  className="w-full min-h-[56px] rounded-2xl bg-peligro hover:opacity-95 active:scale-[0.99] disabled:opacity-60 text-white font-extrabold text-lg px-5 py-3.5 shadow-md transition"
                >
                  {eliminando ? "Eliminando..." : "Sí, eliminar"}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (!eliminando) {
                      setProductoAEliminar(null);
                      setErrorEliminar(null);
                    }
                  }}
                  disabled={eliminando}
                  className="w-full min-h-[52px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-base px-5 py-3 transition"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Gestión de Usuarios / Dispositivos */}
      <ModalGestionUsuarios
        abierto={modalUsuariosAbierto}
        alCerrar={() => setModalUsuariosAbierto(false)}
      />
    </div>
  );
}
