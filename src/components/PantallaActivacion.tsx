"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";

type PasoActivacion = "SOLICITAR" | "VERIFICAR";

export default function PantallaActivacion() {
  const router = useRouter();
  const [paso, setPaso] = useState<PasoActivacion>("SOLICITAR");
  const [nombreDispositivo, setNombreDispositivo] = useState("");
  const [codigo, setCodigo] = useState("");
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mensajeExito, setMensajeExito] = useState<string | null>(null);

  async function manejarSolicitarCodigo(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setMensajeExito(null);

    const nombreLimpio = nombreDispositivo.trim().replace(/\s+/g, " ");
    if (nombreLimpio.length < 3) {
      setError("Por favor escribe de quién es este celular (mínimo 3 letras).");
      return;
    }

    setCargando(true);
    try {
      const res = await fetch("/api/auth/solicitar-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nombreDispositivo: nombreLimpio }),
      });

      const datos = (await res.json()) as { ok?: boolean; mensaje?: string };

      if (!res.ok || !datos.ok) {
        setError(
          datos.mensaje ??
            "No se pudo solicitar el código. Revisa tu conexión a internet."
        );
        return;
      }

      setNombreDispositivo(nombreLimpio);
      setCodigo("");
      setPaso("VERIFICAR");
      setMensajeExito(
        "¡Listo! Se envió un código de 6 números al correo del administrador."
      );
    } catch {
      setError(
        "No hubo conexión con el servidor. Verifica tu internet e intenta otra vez."
      );
    } finally {
      setCargando(false);
    }
  }

  async function manejarVerificarCodigo(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const codigoLimpio = codigo.trim();
    if (!/^\d{6}$/.test(codigoLimpio)) {
      setError("Escribe los 6 números del código de permiso.");
      return;
    }

    setCargando(true);
    try {
      const res = await fetch("/api/auth/verificar-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codigo: codigoLimpio,
          nombreDispositivo,
        }),
      });

      const datos = (await res.json()) as { ok?: boolean; mensaje?: string };

      if (!res.ok || !datos.ok) {
        setError(
          datos.mensaje ??
            "El código es incorrecto o ya venció. Pide un código nuevo si es necesario."
        );
        setCargando(false);
        return;
      }

      setMensajeExito("¡Celular activado correctamente! Entrando...");
      router.refresh();
    } catch {
      setError(
        "No hubo conexión con el servidor. Verifica tu internet e intenta otra vez."
      );
      setCargando(false);
    }
  }

  function volverAPedirCodigo() {
    setError(null);
    setMensajeExito(null);
    setCodigo("");
    setPaso("SOLICITAR");
  }

  return (
    <main className="min-h-screen bg-fondo flex items-center justify-center p-4 sm:p-6">
      <section className="w-full max-w-md bg-tarjeta rounded-3xl shadow-lg border border-slate-200 overflow-hidden">
        {/* Encabezado corporativo */}
        <header className="bg-primario px-6 py-7 text-center border-b-4 border-acento">
          <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 border-2 border-acento">
            <span className="text-2xl font-extrabold tracking-wide text-white">
              P<span className="text-acento">L</span>
            </span>
          </div>
          <h1 className="text-3xl font-extrabold text-white tracking-tight">
            Pulpería Lili
          </h1>
          <p className="mt-1.5 text-base text-slate-100 font-medium">
             Dispositivo pendiente de permiso
          </p>
        </header>

        <div className="p-6 sm:p-7 space-y-6">
          {/* Mensaje de error claro y grande */}
          {error && (
            <div
              role="alert"
              className="rounded-2xl bg-red-50 border-2 border-peligro p-4 text-peligro font-semibold text-base leading-snug"
            >
              {error}
            </div>
          )}

          {/* Mensaje informativo / éxito */}
          {mensajeExito && !error && (
            <div
              role="status"
              className="rounded-2xl bg-amber-50 border-2 border-acento p-4 text-slate-900 font-semibold text-base leading-snug"
            >
              {mensajeExito}
            </div>
          )}

          {paso === "SOLICITAR" ? (
            <form onSubmit={manejarSolicitarCodigo} className="space-y-6">
              <div className="space-y-2.5">
                <label
                  htmlFor="nombreDispositivo"
                  className="block text-xl font-extrabold text-primario"
                >
                  ¿De quién es este celular?
                </label>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Esto solo se hace <strong>una vez</strong> para autorizar este
                  celular.
                </p>
                <input
                  id="nombreDispositivo"
                  type="text"
                  value={nombreDispositivo}
                  onChange={(e) => setNombreDispositivo(e.target.value)}
                  placeholder="Ej. Celular de Mamá"
                  maxLength={100}
                  autoComplete="off"
                  required
                  disabled={cargando}
                  className="w-full rounded-2xl border-2 border-slate-300 focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 px-4 py-4 text-lg font-semibold text-slate-900 placeholder:text-slate-400 placeholder:font-normal transition"
                />
              </div>

              <button
                type="submit"
                disabled={cargando}
                className="w-full min-h-[60px] rounded-2xl bg-primario hover:opacity-95 active:scale-[0.99] disabled:opacity-60 text-white font-extrabold text-lg px-5 py-4 shadow-md border-b-4 border-acento transition"
              >
                {cargando
                  ? "Enviando solicitud..."
                  : "Solicitar código de permiso"}
              </button>
            </form>
          ) : (
            <form onSubmit={manejarVerificarCodigo} className="space-y-6">
              <div className="rounded-2xl bg-slate-50 border border-slate-200 px-4 py-3 text-center">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500 block">
                  Activando para
                </span>
                <strong className="text-lg font-extrabold text-primario">
                  {nombreDispositivo}
                </strong>
              </div>

              <div className="space-y-2.5">
                <label
                  htmlFor="codigoOtp"
                  className="block text-xl font-extrabold text-primario text-center"
                >
                  Escribe el código de 6 números
                </label>
                <p className="text-sm text-slate-600 text-center">
                  Pídeselo al administrador (dura 10 minutos).
                </p>
                <input
                  id="codigoOtp"
                  type="text"
                  inputMode="numeric"
                  pattern="[0-9]*"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={codigo}
                  onChange={(e) =>
                    setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                  placeholder="000000"
                  required
                  disabled={cargando}
                  className="w-full rounded-2xl border-2 border-slate-300 focus:border-primario focus:outline-none focus:ring-4 focus:ring-primario/15 px-4 py-4 text-center text-3xl font-extrabold tracking-[0.35em] text-primario placeholder:text-slate-300 transition"
                />
              </div>

              <div className="space-y-3">
                <button
                  type="submit"
                  disabled={cargando || codigo.length !== 6}
                  className="w-full min-h-[60px] rounded-2xl bg-acento hover:brightness-95 active:scale-[0.99] disabled:opacity-50 text-slate-950 font-extrabold text-lg px-5 py-4 shadow-md transition"
                >
                  {cargando ? "Activando celular..." : "Activar este celular"}
                </button>

                <button
                  type="button"
                  onClick={volverAPedirCodigo}
                  disabled={cargando}
                  className="w-full min-h-[52px] rounded-2xl bg-white hover:bg-slate-100 border-2 border-slate-300 text-slate-700 font-bold text-base px-4 py-3 transition"
                >
                  Volver a pedir código
                </button>
              </div>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
