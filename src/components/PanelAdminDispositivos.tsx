"use client";

import { useState, FormEvent } from "react";

export interface DispositivoAdminItem {
  id: number;
  nombre: string;
  activo: boolean;
  creadoEn: string;
  ultimoAcceso: string;
}

interface PanelAdminDispositivosProps {
  autenticadoInicial: boolean;
  dispositivosIniciales: DispositivoAdminItem[];
}

function formatearFecha(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-HN", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function PanelAdminDispositivos({
  autenticadoInicial,
  dispositivosIniciales,
}: PanelAdminDispositivosProps) {
  const [autenticado, setAutenticado] = useState(autenticadoInicial);
  const [pin, setPin] = useState("");
  const [dispositivos, setDispositivos] = useState<DispositivoAdminItem[]>(
    dispositivosIniciales
  );
  const [cargando, setCargando] = useState(false);
  const [idProcesando, setIdProcesando] = useState<number | null>(null);
  const [idConfirmarEliminar, setIdConfirmarEliminar] = useState<number | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  async function cargarDispositivos() {
    setCargando(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/dispositivos", {
        cache: "no-store",
      });

      if (res.status === 401) {
        setAutenticado(false);
        setDispositivos([]);
        setError("Tu sesión de administrador venció. Ingresa el PIN nuevamente.");
        return;
      }

      const datos = (await res.json()) as {
        ok?: boolean;
        dispositivos?: DispositivoAdminItem[];
        mensaje?: string;
      };

      if (!res.ok || !datos.ok || !datos.dispositivos) {
        setError(datos.mensaje ?? "No se pudo cargar la lista de dispositivos.");
        return;
      }

      setDispositivos(datos.dispositivos);
    } catch {
      setError("Error de red al consultar los dispositivos.");
    } finally {
      setCargando(false);
    }
  }

  async function manejarLogin(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!pin.trim()) {
      setError("Ingresa el PIN de administrador.");
      return;
    }

    setCargando(true);
    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin }),
      });

      const datos = (await res.json()) as { ok?: boolean; mensaje?: string };

      if (!res.ok || !datos.ok) {
        setError(datos.mensaje ?? "PIN incorrecto.");
        return;
      }

      setPin("");
      setAutenticado(true);
      await cargarDispositivos();
    } catch {
      setError("No se pudo conectar con el servidor.");
    } finally {
      setCargando(false);
    }
  }

  async function cerrarSesionAdmin() {
    setCargando(true);
    try {
      await fetch("/api/admin/logout", { method: "POST" });
    } finally {
      setAutenticado(false);
      setDispositivos([]);
      setCargando(false);
    }
  }

  async function alternarEstadoDispositivo(id: number) {
    setError(null);
    setIdConfirmarEliminar(null);
    setIdProcesando(id);
    try {
      const res = await fetch(`/api/admin/dispositivos/${id}`, {
        method: "PATCH",
      });

      if (res.status === 401) {
        setAutenticado(false);
        setError("La sesión expiró. Ingresa el PIN nuevamente.");
        return;
      }

      const datos = (await res.json()) as {
        ok?: boolean;
        dispositivo?: DispositivoAdminItem;
        mensaje?: string;
      };

      if (!res.ok || !datos.ok || !datos.dispositivo) {
        setError(datos.mensaje ?? "No se pudo cambiar el estado del dispositivo.");
        return;
      }

      setDispositivos((prev) =>
        prev.map((d) => (d.id === id ? datos.dispositivo! : d))
      );
    } catch {
      setError("Error de conexión al actualizar el dispositivo.");
    } finally {
      setIdProcesando(null);
    }
  }

  async function eliminarDispositivo(id: number) {
    setError(null);
    setIdProcesando(id);
    try {
      const res = await fetch(`/api/admin/dispositivos/${id}`, {
        method: "DELETE",
      });

      if (res.status === 401) {
        setAutenticado(false);
        setError("La sesión expiró. Ingresa el PIN nuevamente.");
        return;
      }

      const datos = (await res.json()) as { ok?: boolean; mensaje?: string };

      if (!res.ok || !datos.ok) {
        setError(datos.mensaje ?? "No se pudo eliminar el dispositivo.");
        return;
      }

      setDispositivos((prev) => prev.filter((d) => d.id !== id));
      setIdConfirmarEliminar(null);
    } catch {
      setError("Error de conexión al eliminar el dispositivo.");
    } finally {
      setIdProcesando(null);
    }
  }

  if (!autenticado) {
    return (
      <main className="min-h-screen bg-fondo flex items-center justify-center p-4 sm:p-6">
        <section className="w-full max-w-md bg-tarjeta rounded-3xl shadow-lg border border-slate-200 overflow-hidden">
          <header className="bg-primario px-6 py-7 text-center border-b-4 border-acento">
            <h1 className="text-2xl font-extrabold text-white">
              Administración de Dispositivos
            </h1>
            <p className="mt-1 text-sm text-slate-200">
              Pulpería Lili &bull; Control de acceso
            </p>
          </header>

          <form onSubmit={manejarLogin} className="p-6 sm:p-7 space-y-6">
            {error && (
              <div
                role="alert"
                className="rounded-2xl bg-red-50 border-2 border-peligro p-4 text-peligro font-semibold text-base"
              >
                {error}
              </div>
            )}

            <div className="space-y-2">
              <label
                htmlFor="adminPin"
                className="block text-lg font-extrabold text-primario"
              >
                PIN de Administrador
              </label>
              <input
                id="adminPin"
                type="password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Ingresa tu PIN"
                autoComplete="current-password"
                required
                disabled={cargando}
                className="w-full rounded-2xl border-2 border-slate-300 focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 px-4 py-4 text-xl font-bold text-slate-900 tracking-widest"
              />
            </div>

            <button
              type="submit"
              disabled={cargando}
              className="w-full min-h-[56px] rounded-2xl bg-primario hover:opacity-95 active:scale-[0.99] disabled:opacity-60 text-white font-extrabold text-lg px-5 py-3.5 shadow-md border-b-4 border-acento transition"
            >
              {cargando ? "Verificando PIN..." : "Entrar al panel"}
            </button>
          </form>
        </section>
      </main>
    );
  }

  const totalActivos = dispositivos.filter((d) => d.activo).length;

  return (
    <main className="min-h-screen bg-fondo pb-12">
      <header className="bg-primario border-b-4 border-acento shadow-sm">
        <div className="mx-auto max-w-4xl px-4 py-5 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-extrabold text-white">
              Control de Dispositivos
            </h1>
            <p className="text-sm text-slate-200">
              Pulpería Lili &bull; {totalActivos} activos de{" "}
              {dispositivos.length} registrados
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={cargarDispositivos}
              disabled={cargando}
              className="rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-sm px-4 py-2.5 transition disabled:opacity-60"
            >
              {cargando ? "Actualizando..." : "Actualizar"}
            </button>
            <button
              type="button"
              onClick={cerrarSesionAdmin}
              disabled={cargando}
              className="rounded-xl bg-acento hover:brightness-95 text-slate-950 font-extrabold text-sm px-4 py-2.5 transition"
            >
              Salir
            </button>
          </div>
        </div>
      </header>

      <section className="mx-auto max-w-4xl p-4 sm:p-6 space-y-5">
        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-red-50 border-2 border-peligro p-4 text-peligro font-semibold text-base"
          >
            {error}
          </div>
        )}

        {dispositivos.length === 0 ? (
          <div className="rounded-3xl bg-tarjeta border border-slate-200 p-8 text-center shadow-sm">
            <p className="text-lg font-bold text-slate-700">
              Todavía no hay celulares vinculados.
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Cuando alguien active su celular con un código OTP, aparecerá aquí.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {dispositivos.map((dispositivo) => {
              const procesando = idProcesando === dispositivo.id;
              const confirmandoEliminar =
                idConfirmarEliminar === dispositivo.id;

              return (
                <article
                  key={dispositivo.id}
                  className={`rounded-2xl bg-tarjeta border-2 p-5 shadow-sm transition ${
                    dispositivo.activo
                      ? "border-slate-200"
                      : "border-peligro/40 bg-red-50/30"
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h2 className="text-xl font-extrabold text-primario">
                          {dispositivo.nombre}
                        </h2>
                        <span
                          className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-extrabold uppercase tracking-wide ${
                            dispositivo.activo
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-peligro text-white"
                          }`}
                        >
                          {dispositivo.activo ? "Activo" : "Bloqueado"}
                        </span>
                      </div>

                      <div className="mt-2 space-y-0.5 text-sm text-slate-600">
                        <p>
                          <strong className="text-slate-700">
                            Último acceso:
                          </strong>{" "}
                          {formatearFecha(dispositivo.ultimoAcceso)}
                        </p>
                        <p>
                          <strong className="text-slate-700">
                            Vinculado el:
                          </strong>{" "}
                          {formatearFecha(dispositivo.creadoEn)}
                        </p>
                      </div>
                    </div>

                    {/* Botones grandes de acción */}
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-2 sm:pt-0">
                      <button
                        type="button"
                        disabled={procesando}
                        onClick={() => alternarEstadoDispositivo(dispositivo.id)}
                        className={`min-h-[48px] rounded-xl px-5 py-3 font-extrabold text-base shadow-sm transition disabled:opacity-60 ${
                          dispositivo.activo
                            ? "bg-acento hover:brightness-95 text-slate-950"
                            : "bg-primario hover:opacity-95 text-white"
                        }`}
                      >
                        {procesando
                          ? "Guardando..."
                          : dispositivo.activo
                          ? "Bloquear"
                          : "Reactivar"}
                      </button>

                      {!confirmandoEliminar ? (
                        <button
                          type="button"
                          disabled={procesando}
                          onClick={() => setIdConfirmarEliminar(dispositivo.id)}
                          className="min-h-[48px] rounded-xl bg-peligro hover:opacity-95 text-white font-extrabold text-base px-5 py-3 shadow-sm transition disabled:opacity-60"
                        >
                          Eliminar
                        </button>
                      ) : (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={procesando}
                            onClick={() => eliminarDispositivo(dispositivo.id)}
                            className="min-h-[48px] rounded-xl bg-peligro hover:opacity-95 text-white font-extrabold text-sm px-4 py-3 shadow-sm transition disabled:opacity-60"
                          >
                            Confirmar eliminar
                          </button>
                          <button
                            type="button"
                            disabled={procesando}
                            onClick={() => setIdConfirmarEliminar(null)}
                            className="min-h-[48px] rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-800 font-bold text-sm px-3.5 py-3 transition"
                          >
                            Cancelar
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}
