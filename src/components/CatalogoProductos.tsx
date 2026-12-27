/* eslint-disable @next/next/no-img-element */
"use client";

import {
  useState,
  useMemo,
  useRef,
  useEffect,
  FormEvent,
  ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import ModalGestionUsuarios from "@/components/ModalGestionUsuarios";
import type { ProductoDTO } from "@/lib/productos";

interface CatalogoProductosProps {
  productosIniciales: ProductoDTO[];
  nombreDispositivo: string;
  errorInicial?: boolean;
}

interface OpcionMenuOculto {
  id: string;
  etiqueta: string;
  icono: ReactNode;
  alSeleccionar: () => void;
}

type ModoFormulario =
  | { tipo: "CERRADO" }
  | { tipo: "CREAR" }
  | { tipo: "EDITAR"; producto: ProductoDTO };

const TIMEOUT_GUARDADO_MS = 15000;
const DEBOUNCE_BUSQUEDA_IMAGEN_MS = 700;
const BILLETES_RAPIDOS_LEMPIRAS = [20, 50, 100, 200, 500] as const;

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

function ordenarMasRecientesPrimero(lista: ProductoDTO[]): ProductoDTO[] {
  return [...lista].sort((a, b) => {
    const diffFecha =
      new Date(b.creadoEn).getTime() - new Date(a.creadoEn).getTime();
    if (diffFecha !== 0) {
      return diffFecha;
    }
    return b.id - a.id;
  });
}

function limpiarEntradaDecimal(valor: string): string {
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

async function leerJsonSeguro<T>(res: Response): Promise<T | null> {
  try {
    const texto = await res.text();
    if (!texto) return null;
    return JSON.parse(texto) as T;
  } catch {
    return null;
  }
}

function esErrorTimeout(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "name" in err &&
    (err as { name?: string }).name === "AbortError"
  );
}

/**
 * Ícono cuadrado limpio del producto con respaldo visual en #084C83 si no tiene foto o falla la carga.
 */
function IconoProducto({
  nombre,
  imagenUrl,
  tamano = "lista",
}: {
  nombre: string;
  imagenUrl: string | null;
  tamano?: "lista" | "modal";
}) {
  const [falloCarga, setFalloCarga] = useState(false);

  useEffect(() => {
    setFalloCarga(false);
  }, [imagenUrl]);

  const clasesTamano =
    tamano === "modal"
      ? "h-14 w-14 rounded-xl"
      : "h-12 w-12 sm:h-14 sm:w-14 rounded-xl";

  if (!imagenUrl || falloCarga) {
    return (
      <div
        aria-hidden="true"
        className={`${clasesTamano} shrink-0 border border-slate-200 bg-slate-50 flex items-center justify-center text-primario/75`}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={1.9}
          className="h-6 w-6"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M20 7.5 12 3 4 7.5m16 0v9L12 21m8-13.5L12 12m0 9-8-4.5v-9M12 21v-9M4 7.5 12 12m4-6.75-8 4.5"
          />
        </svg>
      </div>
    );
  }

  return (
    <div
      className={`${clasesTamano} shrink-0 border border-slate-200 bg-white p-1 flex items-center justify-center overflow-hidden`}
    >
      <img
        src={imagenUrl}
        alt={nombre}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFalloCarga(true)}
        className="h-full w-full object-contain"
      />
    </div>
  );
}

/**
 * Miniatura sugerida dentro del selector del modal (se oculta sola si la URL externa falla).
 */
function MiniaturaSugerida({
  url,
  seleccionada,
  alElegir,
}: {
  url: string;
  seleccionada: boolean;
  alElegir: () => void;
}) {
  const [ocultaPorError, setOcultaPorError] = useState(false);

  if (ocultaPorError) {
    return null;
  }

  return (
    <button
      type="button"
      onClick={alElegir}
      aria-label="Elegir esta imagen"
      className={`h-11 w-11 shrink-0 rounded-lg bg-white p-1 flex items-center justify-center overflow-hidden transition ${
        seleccionada
          ? "border-2 border-primario ring-2 ring-acento shadow-sm"
          : "border border-slate-300 hover:border-primario/60 opacity-85 hover:opacity-100"
      }`}
    >
      <img
        src={url}
        alt=""
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setOcultaPorError(true)}
        className="h-full w-full object-contain"
      />
    </button>
  );
}

export default function CatalogoProductos({
  productosIniciales,
  nombreDispositivo,
  errorInicial = false,
}: CatalogoProductosProps) {
  const router = useRouter();
  const inputBusquedaRef = useRef<HTMLInputElement>(null);

  const [nombreEquipoActual, setNombreEquipoActual] =
    useState(nombreDispositivo);

  useEffect(() => {
    setNombreEquipoActual(nombreDispositivo);
  }, [nombreDispositivo]);

  const [productos, setProductos] = useState<ProductoDTO[]>(() =>
    ordenarMasRecientesPrimero(productosIniciales)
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
  const [imagenSeleccionada, setImagenSeleccionada] = useState<string | null>(
    null
  );
  const [imagenesSugeridas, setImagenesSugeridas] = useState<string[]>([]);
  const [buscandoImagen, setBuscandoImagen] = useState(false);
  const [eligioSinImagenManual, setEligioSinImagenManual] = useState(false);
  const [bloquearAutoBusqueda, setBloquearAutoBusqueda] = useState(false);
  const [guardandoForm, setGuardandoForm] = useState(false);
  const [errorForm, setErrorForm] = useState<string | null>(null);

  const busquedaImgAbortRef = useRef<AbortController | null>(null);
  const ultimaConsultaImgRef = useRef<string>("");
  const offsetBusquedaRef = useRef<number>(0);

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

  // Calculadora / Punto de venta básico 100% en memoria del cliente
  const [cantidadesSeleccionadas, setCantidadesSeleccionadas] = useState<
    Record<number, number>
  >({});
  const [modalQuitarSeleccionAbierto, setModalQuitarSeleccionAbierto] =
    useState(false);
  const [modalCambioAbierto, setModalCambioAbierto] = useState(false);
  const [pagoCliente, setPagoCliente] = useState("");

  function incrementarCantidadProducto(productoId: number) {
    setCantidadesSeleccionadas((prev) => ({
      ...prev,
      [productoId]: (prev[productoId] ?? 0) + 1,
    }));
  }

  function decrementarCantidadProducto(productoId: number) {
    setCantidadesSeleccionadas((prev) => {
      const actual = prev[productoId] ?? 0;
      if (actual <= 1) {
        if (!(productoId in prev)) return prev;
        const copia = { ...prev };
        delete copia[productoId];
        return copia;
      }
      return {
        ...prev,
        [productoId]: actual - 1,
      };
    });
  }

  function limpiarTodaLaSeleccion() {
    setCantidadesSeleccionadas({});
    setPagoCliente("");
    setModalQuitarSeleccionAbierto(false);
    setModalCambioAbierto(false);
  }

  const resumenCuenta = useMemo(() => {
    const items: Array<{
      producto: ProductoDTO;
      cantidad: number;
      subtotal: number;
    }> = [];
    let totalArticulos = 0;
    let sumaCentavos = 0;

    for (const prod of productos) {
      const cantidad = cantidadesSeleccionadas[prod.id] ?? 0;
      if (cantidad > 0) {
        const subtotalCentavos = Math.round(prod.precioVenta * 100) * cantidad;
        items.push({
          producto: prod,
          cantidad,
          subtotal: subtotalCentavos / 100,
        });
        totalArticulos += cantidad;
        sumaCentavos += subtotalCentavos;
      }
    }

    return {
      items,
      totalArticulos,
      totalCobrar: sumaCentavos / 100,
    };
  }, [productos, cantidadesSeleccionadas]);

  const montoPagoNumero = useMemo(
    () => parsearMontoInput(pagoCliente),
    [pagoCliente]
  );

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

  async function buscarImagenesProducto(
    consultaRaw: string,
    offset = 0,
    ignorarModoSinImagen = false
  ) {
    const consulta = consultaRaw.trim().replace(/\s+/g, " ");
    if (consulta.length < 2) return;

    busquedaImgAbortRef.current?.abort();
    const controller = new AbortController();
    busquedaImgAbortRef.current = controller;

    ultimaConsultaImgRef.current = consulta.toLowerCase();
    setBuscandoImagen(true);

    try {
      const res = await fetch(
        `/api/productos/buscar-imagen?q=${encodeURIComponent(
          consulta
        )}&offset=${offset}`,
        {
          signal: controller.signal,
          cache: "no-store",
        }
      );

      if (res.status === 401) {
        router.refresh();
        return;
      }

      const datos = await leerJsonSeguro<{ imagenes?: string[] }>(res);
      if (controller.signal.aborted) return;

      const lista = Array.isArray(datos?.imagenes) ? datos.imagenes : [];
      setImagenesSugeridas(lista);

      // Seleccionar automáticamente la primera imagen si el usuario no eligió "Sin imagen" manualmente
      if (lista.length > 0) {
        if (ignorarModoSinImagen || !eligioSinImagenManual) {
          setImagenSeleccionada(lista[0]);
        }
      } else if (ignorarModoSinImagen || !eligioSinImagenManual) {
        setImagenSeleccionada(null);
      }
    } catch {
      // Silencioso: nunca interrumpir ni bloquear la experiencia de guardado
    } finally {
      if (busquedaImgAbortRef.current === controller) {
        setBuscandoImagen(false);
      }
    }
  }

  // Búsqueda automática con debounce (~700ms) al escribir el nombre
  useEffect(() => {
    if (
      modalFormulario.tipo === "CERRADO" ||
      bloquearAutoBusqueda ||
      eligioSinImagenManual
    ) {
      return;
    }

    const limpio = nombreForm.trim().replace(/\s+/g, " ");
    if (limpio.length < 2) {
      setImagenesSugeridas([]);
      setImagenSeleccionada(null);
      ultimaConsultaImgRef.current = "";
      offsetBusquedaRef.current = 0;
      return;
    }

    if (limpio.toLowerCase() === ultimaConsultaImgRef.current) {
      return;
    }

    const timer = window.setTimeout(() => {
      offsetBusquedaRef.current = 0;
      void buscarImagenesProducto(limpio, 0, false);
    }, DEBOUNCE_BUSQUEDA_IMAGEN_MS);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    nombreForm,
    modalFormulario.tipo,
    bloquearAutoBusqueda,
    eligioSinImagenManual,
  ]);

  function manejarBlurNombre() {
    if (
      modalFormulario.tipo === "CERRADO" ||
      bloquearAutoBusqueda ||
      eligioSinImagenManual
    ) {
      return;
    }
    const limpio = nombreForm.trim().replace(/\s+/g, " ");
    if (
      limpio.length >= 2 &&
      limpio.toLowerCase() !== ultimaConsultaImgRef.current &&
      !buscandoImagen
    ) {
      offsetBusquedaRef.current = 0;
      void buscarImagenesProducto(limpio, 0, false);
    }
  }

  function manejarBuscarOtraImagen() {
    const limpio = nombreForm.trim().replace(/\s+/g, " ");
    if (limpio.length < 2) return;

    // Si estaba en "Sin imagen" o cambió el texto respecto a la última búsqueda, empezar desde offset 0;
    // si ya buscó este mismo texto, avanzar el offset para traer 4 fotos nuevas reales.
    const mismoTexto = limpio.toLowerCase() === ultimaConsultaImgRef.current;
    const siguienteOffset =
      eligioSinImagenManual || !mismoTexto || imagenesSugeridas.length === 0
        ? 0
        : (offsetBusquedaRef.current + 4) % 16;

    offsetBusquedaRef.current = siguienteOffset;
    setEligioSinImagenManual(false);
    setBloquearAutoBusqueda(false);
    void buscarImagenesProducto(limpio, siguienteOffset, true);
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
    busquedaImgAbortRef.current?.abort();
    ultimaConsultaImgRef.current = "";
    offsetBusquedaRef.current = 0;
    setNombreForm("");
    setCostoForm("");
    setPrecioVentaForm("");
    setImagenSeleccionada(null);
    setImagenesSugeridas([]);
    setBuscandoImagen(false);
    setEligioSinImagenManual(false);
    setBloquearAutoBusqueda(false);
    setErrorForm(null);
    setModalFormulario({ tipo: "CREAR" });
  }

  function abrirModalEditar(producto: ProductoDTO) {
    busquedaImgAbortRef.current?.abort();
    ultimaConsultaImgRef.current = producto.imagenUrl
      ? producto.nombre.trim().toLowerCase()
      : "";
    offsetBusquedaRef.current = 0;
    setNombreForm(producto.nombre.toUpperCase());
    setCostoForm(producto.costo.toFixed(2));
    setPrecioVentaForm(producto.precioVenta.toFixed(2));
    setImagenSeleccionada(producto.imagenUrl);
    setImagenesSugeridas(producto.imagenUrl ? [producto.imagenUrl] : []);
    setBuscandoImagen(false);
    setEligioSinImagenManual(false);
    setBloquearAutoBusqueda(Boolean(producto.imagenUrl));
    setErrorForm(null);
    setModalFormulario({ tipo: "EDITAR", producto });
  }

  function cerrarModalFormulario() {
    if (guardandoForm) return;
    busquedaImgAbortRef.current?.abort();
    setBuscandoImagen(false);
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
      const datos = await leerJsonSeguro<{
        ok?: boolean;
        productos?: ProductoDTO[];
      }>(res);
      if (res.ok && datos?.ok && datos.productos) {
        setProductos(ordenarMasRecientesPrimero(datos.productos));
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
    if (modalFormulario.tipo === "CERRADO" || guardandoForm) return;
    setErrorForm(null);

    const nombreLimpio = nombreForm.trim().replace(/\s+/g, " ").toUpperCase();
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

    // No bloquear por búsqueda de imagen en curso: cancelarla y guardar de inmediato
    busquedaImgAbortRef.current?.abort();
    setBuscandoImagen(false);

    setGuardandoForm(true);
    const esEdicion = modalFormulario.tipo === "EDITAR";
    const url = esEdicion
      ? `/api/productos/${modalFormulario.producto.id}`
      : "/api/productos";
    const metodo = esEdicion ? "PATCH" : "POST";

    const controller = new AbortController();
    const timeoutId = window.setTimeout(
      () => controller.abort(),
      TIMEOUT_GUARDADO_MS
    );

    try {
      const res = await fetch(url, {
        method: metodo,
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          nombre: nombreLimpio,
          costo: costoNum,
          precioVenta: ventaNum,
          imagenUrl: imagenSeleccionada,
        }),
      });

      if (res.status === 401) {
        router.refresh();
        return;
      }

      const datos = await leerJsonSeguro<{
        ok?: boolean;
        producto?: ProductoDTO;
        mensaje?: string;
      }>(res);

      if (!res.ok || !datos?.ok || !datos.producto) {
        setErrorForm(
          datos?.mensaje ??
            "No se pudo guardar el producto en el servidor. Intenta de nuevo."
        );
        return;
      }

      const productoGuardado = datos.producto;

      setProductos((prev) => {
        const nuevaLista = esEdicion
          ? prev.map((p) =>
              p.id === productoGuardado.id ? productoGuardado : p
            )
          : [productoGuardado, ...prev];
        return ordenarMasRecientesPrimero(nuevaLista);
      });

      setModalFormulario({ tipo: "CERRADO" });
      mostrarAvisoTemporal(
        esEdicion ? "Producto actualizado" : "Producto agregado"
      );
    } catch (err) {
      if (esErrorTimeout(err)) {
        setErrorForm(
          "El servidor tardó demasiado en responder (más de 15 segundos). Verifica tu internet e intenta guardar de nuevo."
        );
      } else {
        setErrorForm(
          "Sin conexión con el servidor. Revisa tu señal e intenta guardar otra vez."
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
      setGuardandoForm(false);
    }
  }

  async function confirmarEliminacionProducto() {
    if (!productoAEliminar || eliminando) return;
    setErrorEliminar(null);
    setEliminando(true);

    const controller = new AbortController();
    const timeoutId = window.setTimeout(
      () => controller.abort(),
      TIMEOUT_GUARDADO_MS
    );

    try {
      const res = await fetch(`/api/productos/${productoAEliminar.id}`, {
        method: "DELETE",
        signal: controller.signal,
      });

      if (res.status === 401) {
        router.refresh();
        return;
      }

      const datos = await leerJsonSeguro<{ ok?: boolean; mensaje?: string }>(
        res
      );

      if (!res.ok && res.status !== 404) {
        setErrorEliminar(
          datos?.mensaje ?? "No se pudo eliminar el producto. Intenta otra vez."
        );
        return;
      }

      const idEliminado = productoAEliminar.id;
      setProductos((prev) => prev.filter((p) => p.id !== idEliminado));
      setCantidadesSeleccionadas((prev) => {
        if (!(idEliminado in prev)) return prev;
        const copia = { ...prev };
        delete copia[idEliminado];
        return copia;
      });
      setProductoAEliminar(null);
      mostrarAvisoTemporal("Producto eliminado");
    } catch (err) {
      if (esErrorTimeout(err)) {
        setErrorEliminar(
          "El servidor tardó demasiado en responder. Intenta nuevamente."
        );
      } else {
        setErrorEliminar(
          "Sin conexión a internet. Revisa tu señal e intenta otra vez."
        );
      }
    } finally {
      window.clearTimeout(timeoutId);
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
                <p className="text-xs sm:text-sm text-slate-200 font-medium leading-tight">
                  {textoTotalProductos}
                </p>
                <p className="text-xs text-white/90 truncate mt-0.5">
                  Bienvenido {nombreEquipoActual}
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

      {/* Contenido principal (con espacio inferior dinámico si la barra de cobro está activa) */}
      <main
        className={`mx-auto w-full max-w-3xl flex-1 px-3 pt-4 sm:px-4 sm:pt-6 space-y-4 ${
          resumenCuenta.totalArticulos > 0 ? "pb-40 sm:pb-32" : "pb-6"
        }`}
      >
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
            {productosFiltrados.map((producto) => {
              const cantidadSeleccionada =
                cantidadesSeleccionadas[producto.id] ?? 0;
              const estaSeleccionado = cantidadSeleccionada > 0;

              return (
                <article
                  key={producto.id}
                  className={`rounded-2xl bg-tarjeta p-4 sm:p-5 transition ${
                    estaSeleccionado
                      ? "border-2 border-[#084C83] ring-2 ring-[#084C83]/30 shadow-md"
                      : "border border-slate-200 shadow-sm"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3 sm:gap-4">
                    {/* Ícono cuadrado limpio a la izquierda + Nombre y costo */}
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <IconoProducto
                        nombre={producto.nombre}
                        imagenUrl={producto.imagenUrl}
                        tamano="lista"
                      />
                      <div className="min-w-0 flex-1">
                        <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug break-words">
                          {producto.nombre}
                        </h2>
                        <p className="mt-1 text-sm font-medium text-slate-500">
                          Costo: {formatearLempiras(producto.costo)}
                        </p>
                      </div>
                    </div>

                    {/* Precio de Venta: elemento MÁS grande y destacado */}
                    <div className="shrink-0 text-right">
                      <span className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Precio
                      </span>
                      <p className="text-3xl sm:text-4xl font-black text-primario tracking-tight leading-none mt-0.5">
                        {formatearLempiras(producto.precioVenta)}
                      </p>
                      {cantidadSeleccionada > 1 && (
                        <p className="mt-1 text-xs font-extrabold text-primario">
                          {cantidadSeleccionada} &times; ={" "}
                          {formatearLempiras(
                            (Math.round(producto.precioVenta * 100) *
                              cantidadSeleccionada) /
                              100
                          )}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Fila inferior: Contador [ - ] 0 [ + ] a la izquierda y Editar / Eliminar a la derecha */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                    {/* Contador táctil de cantidad */}
                    <div
                      className={`inline-flex items-center rounded-xl p-1 gap-1 transition ${
                        estaSeleccionado
                          ? "bg-[#084C83] text-white shadow-sm"
                          : "bg-slate-100 border border-slate-200 text-slate-600"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => decrementarCantidadProducto(producto.id)}
                        disabled={!estaSeleccionado}
                        aria-label={`Restar uno de ${producto.nombre}`}
                        className={`h-9 w-9 rounded-lg font-black text-xl leading-none flex items-center justify-center select-none transition ${
                          estaSeleccionado
                            ? "bg-white/20 hover:bg-white/30 active:scale-95 text-white"
                            : "text-slate-400 cursor-not-allowed"
                        }`}
                      >
                        &minus;
                      </button>

                      <span
                        aria-live="polite"
                        className={`min-w-[32px] px-1 text-center font-black select-none ${
                          estaSeleccionado
                            ? "text-lg text-white"
                            : "text-base text-slate-500"
                        }`}
                      >
                        {cantidadSeleccionada}
                      </span>

                      <button
                        type="button"
                        onClick={() => incrementarCantidadProducto(producto.id)}
                        aria-label={`Sumar uno de ${producto.nombre}`}
                        className={`h-9 w-9 rounded-lg font-black text-xl leading-none flex items-center justify-center select-none transition active:scale-95 ${
                          estaSeleccionado
                            ? "bg-white/20 hover:bg-white/30 text-white"
                            : "bg-white hover:bg-slate-50 border border-slate-200 text-[#084C83] shadow-sm"
                        }`}
                      >
                        +
                      </button>
                    </div>

                    {/* Botones claros con ícono + texto */}
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => abrirModalEditar(producto)}
                        className="min-h-[44px] rounded-xl bg-slate-100 hover:bg-slate-200 active:scale-[0.98] text-primario font-bold text-sm sm:text-base px-3.5 sm:px-4 py-2 inline-flex items-center gap-1.5 transition"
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
                        className="min-h-[44px] rounded-xl bg-red-50 hover:bg-red-100 active:scale-[0.98] text-peligro border border-peligro/25 font-bold text-sm sm:text-base px-3.5 sm:px-4 py-2 inline-flex items-center gap-1.5 transition"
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
                  </div>
                </article>
              );
            })}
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
                  onChange={(e) => {
                    const valorMayusculas = e.target.value.toUpperCase();
                    setNombreForm(valorMayusculas);
                    if (
                      modalFormulario.tipo === "EDITAR" &&
                      valorMayusculas.trim().toLowerCase() !==
                        modalFormulario.producto.nombre.trim().toLowerCase()
                    ) {
                      setBloquearAutoBusqueda(false);
                    }
                  }}
                  onBlur={manejarBlurNombre}
                  placeholder="Ej. COCA COLA 3L"
                  maxLength={150}
                  required
                  autoFocus
                  disabled={guardandoForm}
                  className="w-full min-h-[54px] rounded-2xl border-2 border-slate-300 focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 px-4 py-3 text-lg font-bold uppercase text-slate-900 placeholder:normal-case placeholder:text-slate-400 placeholder:font-normal"
                />

                {/* Fila limpia de imagen sugerida debajo del campo Nombre */}
                {nombreForm.trim().length >= 2 && (
                  <div className="mt-2.5 rounded-2xl bg-fondo border border-slate-200 p-3 space-y-2.5">
                    <div className="flex items-center gap-3">
                      {/* Vista previa de la imagen seleccionada */}
                      {buscandoImagen && !imagenSeleccionada ? (
                        <div className="h-14 w-14 shrink-0 rounded-xl border border-slate-200 bg-white flex items-center justify-center">
                          <span className="h-5 w-5 rounded-full border-2 border-primario border-t-transparent animate-spin" />
                        </div>
                      ) : (
                        <IconoProducto
                          nombre={nombreForm.trim() || "Vista previa"}
                          imagenUrl={imagenSeleccionada}
                          tamano="modal"
                        />
                      )}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        {buscandoImagen ? (
                          <div className="flex items-center gap-2 text-xs font-extrabold text-primario">
                            <span
                              aria-hidden="true"
                              className="inline-block h-3.5 w-3.5 rounded-full border-2 border-primario border-t-transparent animate-spin shrink-0"
                            />
                            <span>Buscando imagen...</span>
                          </div>
                        ) : (
                          <p className="text-xs font-bold text-slate-600">
                            {imagenSeleccionada
                              ? "Foto seleccionada (toca otra si prefieres):"
                              : "Sin foto seleccionada"}
                          </p>
                        )}

                        {/* Miniaturas sugeridas */}
                        {imagenesSugeridas.length > 0 && (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {imagenesSugeridas.map((url) => (
                              <MiniaturaSugerida
                                key={url}
                                url={url}
                                seleccionada={imagenSeleccionada === url}
                                alElegir={() => {
                                  setImagenSeleccionada(url);
                                  setEligioSinImagenManual(false);
                                  setBloquearAutoBusqueda(true);
                                }}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Botones discretos: Buscar otra / Sin imagen */}
                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-200/80">
                      <button
                        type="button"
                        onClick={manejarBuscarOtraImagen}
                        disabled={buscandoImagen || guardandoForm}
                        className="rounded-lg bg-white hover:bg-slate-100 border border-slate-300 text-primario font-bold text-xs px-3 py-1.5 transition disabled:opacity-50"
                      >
                        {buscandoImagen ? "Buscando..." : "Buscar otra"}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          busquedaImgAbortRef.current?.abort();
                          setBuscandoImagen(false);
                          setImagenSeleccionada(null);
                          setEligioSinImagenManual(true);
                        }}
                        disabled={guardandoForm}
                        className={`rounded-lg font-bold text-xs px-3 py-1.5 border transition ${
                          imagenSeleccionada === null && !buscandoImagen
                            ? "bg-slate-700 text-white border-slate-700"
                            : "bg-white hover:bg-slate-100 text-slate-600 border-slate-300"
                        }`}
                      >
                        Sin imagen
                      </button>
                    </div>
                  </div>
                )}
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

      {/* Barra inferior flotante de "Total a cobrar" */}
      {resumenCuenta.totalArticulos > 0 && (
        <div
          role="region"
          aria-label="Total a cobrar"
          className="fixed inset-x-0 bottom-0 z-40 bg-[#084C83] border-t-4 border-[#F5A623] shadow-[0_-8px_24px_rgba(8,76,131,0.28)]"
        >
          <div className="mx-auto max-w-3xl px-3.5 py-3 sm:px-4 sm:py-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <div className="flex items-baseline justify-between sm:block">
              <p className="text-xs sm:text-sm font-bold text-slate-200">
                Total a cobrar &bull;{" "}
                <span className="text-[#F5A623]">
                  {resumenCuenta.totalArticulos === 1
                    ? "1 artículo"
                    : `${resumenCuenta.totalArticulos} artículos`}
                </span>
              </p>
              <p className="text-2xl sm:text-3xl font-black text-white tracking-tight leading-tight">
                {formatearLempiras(resumenCuenta.totalCobrar)}
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setModalQuitarSeleccionAbierto(true)}
                className="min-h-[46px] rounded-xl bg-red-50 hover:bg-red-100 active:scale-[0.98] text-[#BA2D33] border border-[#BA2D33]/30 font-extrabold text-sm sm:text-base px-3.5 py-2.5 transition"
              >
                Quitar selección
              </button>

              <button
                type="button"
                onClick={() => setModalCambioAbierto(true)}
                className="flex-1 sm:flex-initial min-h-[46px] rounded-xl bg-[#F5A623] hover:brightness-95 active:scale-[0.98] text-slate-950 font-extrabold text-base sm:text-lg px-5 py-2.5 shadow-md transition"
              >
                Calcular cambio
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de confirmación: "¿Quitar selección?" */}
      {modalQuitarSeleccionAbierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-quitar-seleccion"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4"
        >
          <div className="w-full max-w-md rounded-3xl bg-tarjeta shadow-2xl border border-slate-200 overflow-hidden">
            <header className="bg-[#BA2D33] px-6 py-5">
              <h2
                id="titulo-modal-quitar-seleccion"
                className="text-2xl font-extrabold text-white"
              >
                ¿Quitar selección?
              </h2>
            </header>

            <div className="p-6 space-y-5">
              <p className="text-lg text-slate-800 leading-relaxed">
                ¿Estás seguro de cancelar esta selección y poner todos los
                productos en 0?
              </p>

              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={limpiarTodaLaSeleccion}
                  className="w-full min-h-[56px] rounded-2xl bg-[#BA2D33] hover:opacity-95 active:scale-[0.99] text-white font-extrabold text-lg px-5 py-3.5 shadow-md transition"
                >
                  Sí, quitar todo
                </button>

                <button
                  type="button"
                  onClick={() => setModalQuitarSeleccionAbierto(false)}
                  className="w-full min-h-[52px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-base px-5 py-3 transition"
                >
                  Cancelar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal "Calcular cambio" */}
      {modalCambioAbierto && resumenCuenta.totalArticulos > 0 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-modal-calcular-cambio"
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-900/65 p-3 sm:p-4 overflow-y-auto"
        >
          <div className="my-3 w-full max-w-md rounded-3xl bg-tarjeta shadow-2xl border border-slate-200 overflow-hidden">
            <header className="bg-[#084C83] px-6 py-5 border-b-4 border-[#F5A623] flex items-center justify-between gap-3">
              <div>
                <h2
                  id="titulo-modal-calcular-cambio"
                  className="text-2xl font-extrabold text-white"
                >
                  Calcular cambio
                </h2>
                <p className="text-xs sm:text-sm text-slate-200">
                  {resumenCuenta.totalArticulos === 1
                    ? "1 artículo seleccionado"
                    : `${resumenCuenta.totalArticulos} artículos seleccionados`}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setModalCambioAbierto(false)}
                aria-label="Cerrar calculadora de cambio"
                className="min-h-[40px] min-w-[40px] rounded-xl bg-white/15 hover:bg-white/25 text-white font-black text-lg flex items-center justify-center transition"
              >
                X
              </button>
            </header>

            <div className="p-5 sm:p-6 space-y-5">
              {/* 1. Mini-resumen de la cuenta */}
              <div className="space-y-1.5">
                <p className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  Resumen de la cuenta
                </p>
                <ul className="max-h-40 overflow-y-auto rounded-2xl bg-fondo border border-slate-200 divide-y divide-slate-200/80 px-3.5 py-1">
                  {resumenCuenta.items.map(({ producto, cantidad, subtotal }) => (
                    <li
                      key={producto.id}
                      className="py-2 flex items-baseline justify-between gap-3 text-sm sm:text-base"
                    >
                      <span className="font-bold text-slate-800 break-words min-w-0">
                        <strong className="text-[#084C83] font-black">
                          {cantidad} &times;
                        </strong>{" "}
                        {producto.nombre}
                      </span>
                      <span className="shrink-0 font-extrabold text-slate-900">
                        = {formatearLempiras(subtotal)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 2. Total a cobrar en grande */}
              <div className="rounded-2xl bg-slate-50 border-2 border-[#084C83]/20 px-4 py-3.5 flex items-center justify-between gap-3">
                <span className="text-base font-extrabold text-slate-700">
                  Total a cobrar:
                </span>
                <span className="text-3xl sm:text-4xl font-black text-[#084C83] tracking-tight">
                  {formatearLempiras(resumenCuenta.totalCobrar)}
                </span>
              </div>

              {/* 3. ¿Con cuánto paga el cliente? */}
              <div className="space-y-2.5">
                <label
                  htmlFor="campo-pago-cliente"
                  className="block text-base font-extrabold text-slate-800"
                >
                  ¿Con cuánto paga el cliente?
                </label>

                {/* Botones rápidos de billetes en Lempiras */}
                <div className="grid grid-cols-5 gap-1.5">
                  {BILLETES_RAPIDOS_LEMPIRAS.map((billete) => {
                    const activo = montoPagoNumero === billete;
                    return (
                      <button
                        key={billete}
                        type="button"
                        onClick={() => setPagoCliente(String(billete))}
                        className={`min-h-[44px] rounded-xl font-extrabold text-sm transition active:scale-95 ${
                          activo
                            ? "bg-[#084C83] text-white border-2 border-[#F5A623] shadow-sm"
                            : "bg-slate-100 hover:bg-slate-200 text-[#084C83] border border-slate-300"
                        }`}
                      >
                        L {billete}
                      </button>
                    );
                  })}
                </div>

                {/* Campo numérico grande para otra cantidad exacta */}
                <div className="relative flex items-center">
                  <span className="pointer-events-none absolute left-4 text-xl font-black text-[#084C83]">
                    L
                  </span>
                  <input
                    id="campo-pago-cliente"
                    type="text"
                    inputMode="decimal"
                    value={pagoCliente}
                    onChange={(e) =>
                      setPagoCliente(limpiarEntradaDecimal(e.target.value))
                    }
                    placeholder="Otra cantidad (ej. 150)"
                    autoComplete="off"
                    className="w-full min-h-[56px] rounded-2xl border-2 border-slate-300 focus:border-[#084C83] focus:outline-none focus:ring-4 focus:ring-[#084C83]/15 pl-10 pr-12 py-3 text-2xl font-black text-[#084C83] placeholder:text-slate-400 placeholder:text-base placeholder:font-normal"
                  />
                  {pagoCliente.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setPagoCliente("")}
                      aria-label="Limpiar monto pagado"
                      className="absolute right-2 min-h-[40px] min-w-[40px] rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-black text-base flex items-center justify-center transition"
                    >
                      X
                    </button>
                  )}
                </div>
              </div>

              {/* 4. Resultado inmediato */}
              {montoPagoNumero !== null && montoPagoNumero > 0 && (
                <>
                  {montoPagoNumero >= resumenCuenta.totalCobrar ? (
                    <div
                      role="status"
                      className="rounded-2xl bg-emerald-50 border-2 border-emerald-500 p-4 text-center space-y-0.5"
                    >
                      <p className="text-sm font-extrabold uppercase tracking-wide text-emerald-800">
                        Cambio a entregar:
                      </p>
                      <p className="text-3xl sm:text-4xl font-black text-emerald-700 tracking-tight">
                        {formatearLempiras(
                          Math.round(
                            (montoPagoNumero - resumenCuenta.totalCobrar) * 100
                          ) / 100
                        )}
                      </p>
                    </div>
                  ) : (
                    <div
                      role="status"
                      className="rounded-2xl bg-amber-50 border-2 border-[#BA2D33] p-4 text-center space-y-0.5"
                    >
                      <p className="text-sm font-extrabold uppercase tracking-wide text-[#BA2D33]">
                        Faltan:
                      </p>
                      <p className="text-2xl sm:text-3xl font-black text-[#BA2D33] tracking-tight">
                        {formatearLempiras(
                          Math.round(
                            (resumenCuenta.totalCobrar - montoPagoNumero) * 100
                          ) / 100
                        )}
                      </p>
                    </div>
                  )}
                </>
              )}

              {/* 5. Botones al pie */}
              <div className="pt-1 flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={limpiarTodaLaSeleccion}
                  className="w-full min-h-[56px] rounded-2xl bg-[#084C83] hover:opacity-95 active:scale-[0.99] text-white font-extrabold text-lg px-5 py-3.5 shadow-md border-b-4 border-[#F5A623] transition"
                >
                  Listo (nueva cuenta)
                </button>

                <button
                  type="button"
                  onClick={() => setModalCambioAbierto(false)}
                  className="w-full min-h-[50px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-base px-5 py-3 transition"
                >
                  Seguir sumando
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
        alActualizarNombreActual={(nuevoNombre) =>
          setNombreEquipoActual(nuevoNombre)
        }
      />
    </div>
  );
}
