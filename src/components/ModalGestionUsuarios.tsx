"use client";

import { useEffect, useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  DESTINATARIOS_OTP_AUTORIZADOS,
  type CorreoOtpAutorizado,
} from "@/lib/otp-destinatarios";

export interface DispositivoGestionItem {
  id: number;
  nombre: string;
  activo: boolean;
  creadoEn: string;
  ultimoAcceso: string;
  esActual: boolean;
}

interface ModalGestionUsuariosProps {
  abierto: boolean;
  alCerrar: () => void;
  alActualizarNombreActual?: (nuevoNombre: string) => void;
}

type AccionSeleccionada = {
  tipo: "EDITAR" | "ELIMINAR";
  dispositivo: DispositivoGestionItem;
};

function formatearFechaAcceso(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-HN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function ModalGestionUsuarios({
  abierto,
  alCerrar,
  alActualizarNombreActual,
}: ModalGestionUsuariosProps) {
  const router = useRouter();

  const [dispositivos, setDispositivos] = useState<DispositivoGestionItem[]>(
    []
  );
  const [cargandoLista, setCargandoLista] = useState(false);
  const [errorLista, setErrorLista] = useState<string | null>(null);
  const [avisoExito, setAvisoExito] = useState<string | null>(null);

  // Estado del flujo OTP de edición / eliminación
  const [accionActiva, setAccionActiva] = useState<AccionSeleccionada | null>(
    null
  );
  const [nuevoNombre, setNuevoNombre] = useState("");
  const [correoDestino, setCorreoDestino] = useState<CorreoOtpAutorizado>(
    DESTINATARIOS_OTP_AUTORIZADOS[0].correo
  );
  const [otpEnviado, setOtpEnviado] = useState(false);
  const [codigoOtp, setCodigoOtp] = useState("");
  const [procesandoAccion, setProcesandoAccion] = useState(false);
  const [errorAccion, setErrorAccion] = useState<string | null>(null);

  const destinatarioSeleccionado =
    DESTINATARIOS_OTP_AUTORIZADOS.find((d) => d.correo === correoDestino) ??
    DESTINATARIOS_OTP_AUTORIZADOS[0];

  async function cargarDispositivos() {
    setCargandoLista(true);
    setErrorLista(null);
    try {
      const res = await fetch("/api/dispositivos", { cache: "no-store" });
      if (res.status === 401) {
        alCerrar();
        router.refresh();
        return;
      }

      const datos = (await res.json()) as {
        ok?: boolean;
        dispositivos?: DispositivoGestionItem[];
        mensaje?: string;
      };

      if (!res.ok || !datos.ok || !datos.dispositivos) {
        setErrorLista(
          datos.mensaje ?? "No se pudo cargar la lista de dispositivos."
        );
        return;
      }

      setDispositivos(datos.dispositivos);
    } catch {
      setErrorLista("Sin conexión al servidor. Intenta nuevamente.");
    } finally {
      setCargandoLista(false);
    }
  }

  useEffect(() => {
    if (abierto) {
      setAccionActiva(null);
      setOtpEnviado(false);
      setCodigoOtp("");
      setErrorAccion(null);
      setAvisoExito(null);
      void cargarDispositivos();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto]);

  if (!abierto) {
    return null;
  }

  function iniciarEditar(dispositivo: DispositivoGestionItem) {
    setAvisoExito(null);
    setErrorAccion(null);
    setNuevoNombre(dispositivo.nombre);
    setOtpEnviado(false);
    setCodigoOtp("");
    setAccionActiva({ tipo: "EDITAR", dispositivo });
  }

  function iniciarEliminar(dispositivo: DispositivoGestionItem) {
    setAvisoExito(null);
    setErrorAccion(null);
    setNuevoNombre("");
    setOtpEnviado(false);
    setCodigoOtp("");
    setAccionActiva({ tipo: "ELIMINAR", dispositivo });
  }

  function volverALista() {
    if (procesandoAccion) return;
    setAccionActiva(null);
    setOtpEnviado(false);
    setCodigoOtp("");
    setErrorAccion(null);
  }

  async function manejarSolicitarOtpAccion(e: FormEvent) {
    e.preventDefault();
    if (!accionActiva) return;
    setErrorAccion(null);

    const nombreLimpio = nuevoNombre.trim().replace(/\s+/g, " ");
    if (accionActiva.tipo === "EDITAR") {
      if (nombreLimpio.length < 3 || nombreLimpio.length > 100) {
        setErrorAccion(
          "Escribe un nuevo nombre válido (entre 3 y 100 caracteres)."
        );
        return;
      }
      if (/^GESTION:/i.test(nombreLimpio)) {
        setErrorAccion("Ese formato de nombre no está permitido.");
        return;
      }
    }

    setProcesandoAccion(true);
    try {
      const res = await fetch("/api/dispositivos/solicitar-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          accion: accionActiva.tipo,
          dispositivoId: accionActiva.dispositivo.id,
          correoDestino,
          nuevoNombre:
            accionActiva.tipo === "EDITAR" ? nombreLimpio : undefined,
        }),
      });

      if (res.status === 401) {
        alCerrar();
        router.refresh();
        return;
      }

      const datos = (await res.json()) as { ok?: boolean; mensaje?: string };
      if (!res.ok || !datos.ok) {
        setErrorAccion(
          datos.mensaje ?? "No se pudo enviar el código OTP. Intenta otra vez."
        );
        return;
      }

      if (accionActiva.tipo === "EDITAR") {
        setNuevoNombre(nombreLimpio);
      }
      setCodigoOtp("");
      setOtpEnviado(true);
    } catch {
      setErrorAccion("Sin conexión a internet. Verifica tu señal.");
    } finally {
      setProcesandoAccion(false);
    }
  }

  async function manejarConfirmarOtpAccion(e: FormEvent) {
    e.preventDefault();
    if (!accionActiva) return;
    setErrorAccion(null);

    const codigoLimpio = codigoOtp.trim();
    if (!/^\d{6}$/.test(codigoLimpio)) {
      setErrorAccion("Escribe los 6 números del código OTP.");
      return;
    }

    setProcesandoAccion(true);
    try {
      if (accionActiva.tipo === "EDITAR") {
        const res = await fetch(
          `/api/dispositivos/${accionActiva.dispositivo.id}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              nuevoNombre: nuevoNombre.trim().replace(/\s+/g, " "),
              codigo: codigoLimpio,
            }),
          }
        );

        if (res.status === 401) {
          alCerrar();
          router.refresh();
          return;
        }

        const datos = (await res.json()) as {
          ok?: boolean;
          dispositivo?: DispositivoGestionItem;
          mensaje?: string;
        };

        if (!res.ok || !datos.ok || !datos.dispositivo) {
          setErrorAccion(
            datos.mensaje ??
              "Código OTP incorrecto o vencido. Intenta de nuevo."
          );
          return;
        }

        const actualizado = datos.dispositivo;
        setDispositivos((prev) =>
          prev.map((d) => (d.id === actualizado.id ? actualizado : d))
        );
        if (actualizado.esActual) {
          alActualizarNombreActual?.(actualizado.nombre);
          router.refresh();
        }
        setAccionActiva(null);
        setOtpEnviado(false);
        setCodigoOtp("");
        setAvisoExito("Nombre del dispositivo actualizado.");
      } else {
        const eraActual = accionActiva.dispositivo.esActual;
        const res = await fetch(
          `/api/dispositivos/${accionActiva.dispositivo.id}`,
          {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ codigo: codigoLimpio }),
          }
        );

        if (res.status === 401) {
          alCerrar();
          router.refresh();
          return;
        }

        const datos = (await res.json()) as {
          ok?: boolean;
          eliminoActual?: boolean;
          mensaje?: string;
        };

        if (!res.ok || !datos.ok) {
          setErrorAccion(
            datos.mensaje ??
              "Código OTP incorrecto o vencido. Intenta de nuevo."
          );
          return;
        }

        if (eraActual || datos.eliminoActual) {
          alCerrar();
          router.refresh();
          return;
        }

        const idEliminado = accionActiva.dispositivo.id;
        setDispositivos((prev) => prev.filter((d) => d.id !== idEliminado));
        setAccionActiva(null);
        setOtpEnviado(false);
        setCodigoOtp("");
        setAvisoExito("Dispositivo eliminado permanentemente.");
      }
    } catch {
      setErrorAccion("Sin conexión a internet. Verifica tu señal.");
    } finally {
      setProcesandoAccion(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-modal-usuarios"
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-slate-900/65 p-3 sm:p-4 overflow-y-auto"
    >
      <div className="my-4 w-full max-w-lg rounded-3xl bg-tarjeta shadow-2xl border border-slate-200 overflow-hidden">
        {/* Encabezado */}
        <header className="bg-primario px-5 py-4 sm:px-6 sm:py-5 border-b-4 border-acento flex items-center justify-between gap-3">
          <div>
            <h2
              id="titulo-modal-usuarios"
              className="text-xl sm:text-2xl font-extrabold text-white"
            >
              Gestión de usuarios
            </h2>
            <p className="text-xs sm:text-sm text-slate-200">
              Dispositivos con acceso al catálogo
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              if (!procesandoAccion) {
                alCerrar();
              }
            }}
            aria-label="Cerrar gestión de usuarios"
            className="min-h-[42px] min-w-[42px] rounded-xl bg-white/15 hover:bg-white/25 text-white font-black text-lg flex items-center justify-center transition"
          >
            X
          </button>
        </header>

        <div className="p-5 sm:p-6 space-y-5 max-h-[78vh] overflow-y-auto">
          {avisoExito && !accionActiva && (
            <div
              role="status"
              className="rounded-2xl bg-emerald-50 border-2 border-emerald-400 px-4 py-3 text-emerald-950 font-bold text-base text-center"
            >
              {avisoExito}
            </div>
          )}

          {/* VISTA 1: LISTA DE DISPOSITIVOS */}
          {!accionActiva ? (
            <>
              {cargandoLista ? (
                <div className="py-10 text-center text-slate-600 font-semibold text-base">
                  Cargando dispositivos registrados...
                </div>
              ) : errorLista ? (
                <div
                  role="alert"
                  className="rounded-2xl bg-red-50 border-2 border-peligro p-4 text-center space-y-3"
                >
                  <p className="text-base font-bold text-peligro">
                    {errorLista}
                  </p>
                  <button
                    type="button"
                    onClick={cargarDispositivos}
                    className="min-h-[46px] rounded-xl bg-primario text-white font-extrabold px-5 py-2.5 text-sm"
                  >
                    Reintentar
                  </button>
                </div>
              ) : dispositivos.length === 0 ? (
                <p className="py-8 text-center text-slate-600 font-semibold">
                  No hay dispositivos registrados.
                </p>
              ) : (
                <div className="space-y-3.5">
                  {dispositivos.map((dispositivo) => (
                    <article
                      key={dispositivo.id}
                      className="rounded-2xl border-2 border-slate-200 bg-fondo/60 p-4 space-y-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-lg sm:text-xl font-extrabold text-primario break-words">
                            {dispositivo.nombre}
                          </h3>
                          {dispositivo.esActual && (
                            <span className="inline-flex items-center rounded-full bg-primario/10 border border-primario/25 px-2.5 py-0.5 text-xs font-extrabold text-primario">
                              Este equipo
                            </span>
                          )}
                          {!dispositivo.activo && (
                            <span className="inline-flex items-center rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-extrabold text-peligro">
                              Bloqueado
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-slate-600">
                          <strong className="text-slate-700">
                            Último acceso:
                          </strong>{" "}
                          {formatearFechaAcceso(dispositivo.ultimoAcceso)}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => iniciarEditar(dispositivo)}
                          className="min-h-[42px] rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-primario font-bold text-sm px-3.5 py-2 inline-flex items-center gap-1.5 transition"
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
                          <span>Editar nombre</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => iniciarEliminar(dispositivo)}
                          className="min-h-[42px] rounded-xl bg-red-50 hover:bg-red-100 border border-peligro/30 text-peligro font-bold text-sm px-3.5 py-2 inline-flex items-center gap-1.5 transition"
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

              <button
                type="button"
                onClick={alCerrar}
                className="w-full min-h-[50px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-base px-5 py-3 transition"
              >
                Cerrar
              </button>
            </>
          ) : (
            /* VISTA 2: FLUJO DE EDICIÓN O ELIMINACIÓN CON OTP */
            <div className="space-y-5">
              <button
                type="button"
                onClick={volverALista}
                disabled={procesandoAccion}
                className="text-sm font-extrabold text-primario hover:underline inline-flex items-center gap-1"
              >
                &larr; Volver a la lista de dispositivos
              </button>

              <div
                className={`rounded-2xl border-2 p-4 ${
                  accionActiva.tipo === "ELIMINAR"
                    ? "bg-red-50/70 border-peligro/40"
                    : "bg-fondo border-slate-200"
                }`}
              >
                <span className="block text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  {accionActiva.tipo === "EDITAR"
                    ? "Editar nombre de dispositivo"
                    : "Eliminar dispositivo"}
                </span>
                <p className="mt-0.5 text-lg font-extrabold text-slate-900">
                  {accionActiva.dispositivo.nombre}
                </p>
                {accionActiva.tipo === "ELIMINAR" &&
                  accionActiva.dispositivo.esActual && (
                    <p className="mt-2 text-sm font-bold text-peligro">
                      Atención: este es el equipo actual. Al eliminarlo se
                      cerrará el acceso inmediatamente.
                    </p>
                  )}
              </div>

              {errorAccion && (
                <div
                  role="alert"
                  className="rounded-2xl bg-red-50 border-2 border-peligro p-4 text-peligro font-bold text-base"
                >
                  {errorAccion}
                </div>
              )}

              {!otpEnviado ? (
                <form
                  onSubmit={manejarSolicitarOtpAccion}
                  className="space-y-5"
                >
                  {accionActiva.tipo === "EDITAR" && (
                    <div className="space-y-1.5">
                      <label
                        htmlFor="nuevo-nombre-dispositivo"
                        className="block text-base font-extrabold text-slate-800"
                      >
                        Nuevo nombre
                      </label>
                      <input
                        id="nuevo-nombre-dispositivo"
                        type="text"
                        value={nuevoNombre}
                        onChange={(e) => setNuevoNombre(e.target.value)}
                        placeholder="Ej. Celular de Mamá"
                        maxLength={100}
                        required
                        autoFocus
                        disabled={procesandoAccion}
                        className="w-full min-h-[52px] rounded-2xl border-2 border-slate-300 focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 px-4 py-3 text-lg font-bold text-slate-900"
                      />
                    </div>
                  )}

                  {/* Selector de correo autorizado (Gabriela / Ever) */}
                  <div className="space-y-2.5">
                    <p
                      id="label-correo-gestion"
                      className="block text-base font-extrabold text-primario"
                    >
                      ¿A qué correo enviamos el código OTP de confirmación?
                    </p>
                    <div
                      role="radiogroup"
                      aria-labelledby="label-correo-gestion"
                      className="grid grid-cols-1 gap-2.5"
                    >
                      {DESTINATARIOS_OTP_AUTORIZADOS.map((opcion) => {
                        const seleccionado = correoDestino === opcion.correo;
                        return (
                          <button
                            key={opcion.correo}
                            type="button"
                            role="radio"
                            aria-checked={seleccionado}
                            disabled={procesandoAccion}
                            onClick={() => setCorreoDestino(opcion.correo)}
                            className={`w-full rounded-2xl p-3.5 text-left transition flex items-center gap-3 ${
                              seleccionado
                                ? "bg-primario text-white border-2 border-acento shadow-sm"
                                : "bg-white hover:bg-slate-50 text-slate-900 border-2 border-slate-300"
                            }`}
                          >
                            <span
                              aria-hidden="true"
                              className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                                seleccionado
                                  ? "bg-acento border-acento text-slate-950"
                                  : "border-slate-400 bg-white"
                              }`}
                            >
                              {seleccionado && (
                                <svg
                                  viewBox="0 0 20 20"
                                  fill="currentColor"
                                  className="h-3.5 w-3.5"
                                >
                                  <path
                                    fillRule="evenodd"
                                    d="M16.704 5.29a1 1 0 0 1 .006 1.414l-7.25 7.3a1 1 0 0 1-1.42 0l-3.75-3.775a1 1 0 1 1 1.42-1.41l3.04 3.06 6.54-6.585a1 1 0 0 1 1.414-.004Z"
                                    clipRule="evenodd"
                                  />
                                </svg>
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span
                                className={`block text-base font-extrabold leading-tight ${
                                  seleccionado ? "text-white" : "text-primario"
                                }`}
                              >
                                {opcion.etiqueta}
                              </span>
                              <span
                                className={`block text-xs mt-0.5 break-all ${
                                  seleccionado
                                    ? "text-slate-100"
                                    : "text-slate-600"
                                }`}
                              >
                                {opcion.correo}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5 pt-1">
                    <button
                      type="submit"
                      disabled={procesandoAccion}
                      className="w-full min-h-[54px] rounded-2xl bg-primario hover:opacity-95 active:scale-[0.99] disabled:opacity-60 text-white font-extrabold text-lg px-5 py-3.5 shadow-md border-b-4 border-acento transition"
                    >
                      {procesandoAccion
                        ? "Enviando código..."
                        : "Enviar código OTP"}
                    </button>
                    <button
                      type="button"
                      onClick={volverALista}
                      disabled={procesandoAccion}
                      className="w-full min-h-[48px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-base px-5 py-2.5 transition"
                    >
                      Cancelar
                    </button>
                  </div>
                </form>
              ) : (
                <form
                  onSubmit={manejarConfirmarOtpAccion}
                  className="space-y-5"
                >
                  <div
                    role="status"
                    className="rounded-2xl bg-amber-50 border-2 border-acento p-4 text-center space-y-1"
                  >
                    {accionActiva.tipo === "EDITAR" && (
                      <p className="text-sm text-slate-800">
                        Nuevo nombre:{" "}
                        <strong className="font-extrabold text-primario">
                          {nuevoNombre}
                        </strong>
                      </p>
                    )}
                    <p className="text-sm sm:text-base text-slate-900">
                      Código enviado a{" "}
                      <strong className="font-extrabold text-primario break-all block mt-0.5">
                        {destinatarioSeleccionado.correo}
                      </strong>
                      <span className="text-xs font-semibold text-slate-600">
                        ({destinatarioSeleccionado.etiqueta})
                      </span>
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="codigo-otp-gestion"
                      className="block text-lg font-extrabold text-primario text-center"
                    >
                      Ingresa el código de 6 dígitos
                    </label>
                    <input
                      id="codigo-otp-gestion"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      autoComplete="one-time-code"
                      maxLength={6}
                      value={codigoOtp}
                      onChange={(e) =>
                        setCodigoOtp(
                          e.target.value.replace(/\D/g, "").slice(0, 6)
                        )
                      }
                      placeholder="000000"
                      required
                      autoFocus
                      disabled={procesandoAccion}
                      className="w-full rounded-2xl border-2 border-slate-300 focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 px-4 py-3.5 text-center text-3xl font-extrabold tracking-[0.35em] text-primario placeholder:text-slate-300"
                    />
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <button
                      type="submit"
                      disabled={procesandoAccion || codigoOtp.length !== 6}
                      className={`w-full min-h-[56px] rounded-2xl active:scale-[0.99] disabled:opacity-50 text-white font-extrabold text-lg px-5 py-3.5 shadow-md transition ${
                        accionActiva.tipo === "ELIMINAR"
                          ? "bg-peligro hover:opacity-95"
                          : "bg-primario hover:opacity-95"
                      }`}
                    >
                      {procesandoAccion
                        ? "Confirmando..."
                        : accionActiva.tipo === "ELIMINAR"
                        ? "Confirmar eliminación"
                        : "Confirmar cambio"}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setErrorAccion(null);
                        setCodigoOtp("");
                        setOtpEnviado(false);
                      }}
                      disabled={procesandoAccion}
                      className="w-full min-h-[48px] rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-base px-5 py-2.5 transition"
                    >
                      Reenviar o cambiar correo
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
