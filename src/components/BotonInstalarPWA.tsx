"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
}

interface NavigatorConStandalone extends Navigator {
  standalone?: boolean;
}

export default function BotonInstalarPWA() {
  const [yaInstalada, setYaInstalada] = useState(true); // Oculto inicialmente para evitar parpadeo en SSR
  const [esIOS, setEsIOS] = useState(false);
  const [eventoInstalacion, setEventoInstalacion] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [instalando, setInstalando] = useState(false);
  const [mostrarGuiaIOS, setMostrarGuiaIOS] = useState(false);

  useEffect(() => {
    const mediaStandalone = window.matchMedia("(display-mode: standalone)");
    const nav = window.navigator as NavigatorConStandalone;

    const comprobarStandalone = () =>
      mediaStandalone.matches || nav.standalone === true;

    if (comprobarStandalone()) {
      setYaInstalada(true);
      return;
    }

    setYaInstalada(false);

    const ua = window.navigator.userAgent || "";
    const detectarIOS =
      /iphone|ipad|ipod/i.test(ua) ||
      (/macintosh/i.test(ua) && window.navigator.maxTouchPoints > 1);
    setEsIOS(detectarIOS);

    const manejarBeforeInstallPrompt = (evento: Event) => {
      evento.preventDefault();
      setEventoInstalacion(evento as BeforeInstallPromptEvent);
    };

    const manejarAppInstalada = () => {
      setEventoInstalacion(null);
      setYaInstalada(true);
    };

    const manejarCambioDisplayMode = (e: MediaQueryListEvent) => {
      if (e.matches) {
        setYaInstalada(true);
      }
    };

    window.addEventListener("beforeinstallprompt", manejarBeforeInstallPrompt);
    window.addEventListener("appinstalled", manejarAppInstalada);
    mediaStandalone.addEventListener("change", manejarCambioDisplayMode);

    return () => {
      window.removeEventListener(
        "beforeinstallprompt",
        manejarBeforeInstallPrompt
      );
      window.removeEventListener("appinstalled", manejarAppInstalada);
      mediaStandalone.removeEventListener("change", manejarCambioDisplayMode);
    };
  }, []);

  // Si ya corre como app instalada, o el navegador no soporta prompt ni es iOS, no renderizar nada
  if (yaInstalada || (!eventoInstalacion && !esIOS)) {
    return null;
  }

  async function manejarClickInstalar() {
    if (eventoInstalacion) {
      setInstalando(true);
      try {
        await eventoInstalacion.prompt();
        const eleccion = await eventoInstalacion.userChoice;
        if (eleccion.outcome === "accepted") {
          setEventoInstalacion(null);
          setYaInstalada(true);
        }
      } finally {
        setInstalando(false);
      }
      return;
    }

    if (esIOS) {
      setMostrarGuiaIOS(true);
    }
  }

  return (
    <>
      <div className="rounded-2xl bg-amber-50/80 border-2 border-acento p-4 space-y-3">
        <p className="text-sm sm:text-base font-semibold text-slate-800 leading-snug text-center">
          ¿Primera vez aquí? Instala la app primero para no perder tu acceso.
        </p>

        <button
          type="button"
          onClick={manejarClickInstalar}
          disabled={instalando}
          className="w-full min-h-[52px] rounded-xl bg-white hover:bg-slate-50 active:scale-[0.99] disabled:opacity-60 border-2 border-primario text-primario font-extrabold text-base px-4 py-3 shadow-sm inline-flex items-center justify-center gap-2.5 transition"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={2.3}
            className="h-5 w-5 shrink-0 text-primario"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
            />
          </svg>
          <span>
            {instalando ? "Abriendo instalador..." : "Instalar App en este celular"}
          </span>
        </button>
      </div>

      {/* Modal visual de instrucciones para iPhone / iPad (iOS Safari) */}
      {mostrarGuiaIOS && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="titulo-guia-ios"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 p-4 overflow-y-auto"
        >
          <div className="my-4 w-full max-w-md rounded-3xl bg-tarjeta shadow-2xl border border-slate-200 overflow-hidden">
            <header className="bg-primario px-6 py-5 border-b-4 border-acento text-center">
              <h2
                id="titulo-guia-ios"
                className="text-2xl font-extrabold text-white"
              >
                Instalar en iPhone o iPad
              </h2>
              <p className="mt-1 text-sm text-slate-200">
                Sigue estos pasos rápidos en Safari
              </p>
            </header>

            <div className="p-6 space-y-4">
              {/* Paso 1 */}
              <div className="flex items-start gap-3.5 rounded-2xl bg-fondo border border-slate-200 p-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primario text-white font-extrabold text-base">
                  1
                </span>
                <div className="text-base text-slate-800 leading-snug">
                  Toca el botón <strong>Compartir</strong>{" "}
                  <span
                    aria-hidden="true"
                    className="inline-flex items-center justify-center align-middle mx-0.5 h-7 w-7 rounded-lg bg-white border border-slate-300 text-primario shadow-sm"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.2}
                      className="h-4 w-4"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M12 3v11m0-11-3.5 3.5M12 3l3.5 3.5M6 11H5a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2h-1"
                      />
                    </svg>
                  </span>{" "}
                  (el cuadrado con la flecha hacia arriba) en la barra de Safari.
                </div>
              </div>

              {/* Paso 2 */}
              <div className="flex items-start gap-3.5 rounded-2xl bg-fondo border border-slate-200 p-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primario text-white font-extrabold text-base">
                  2
                </span>
                <div className="text-base text-slate-800 leading-snug">
                  Desliza hacia abajo y toca{" "}
                  <strong>&ldquo;Agregar a inicio&rdquo;</strong> (o{" "}
                  <em>&ldquo;Agregar a pantalla de inicio&rdquo;</em>).
                </div>
              </div>

              {/* Paso 3 */}
              <div className="flex items-start gap-3.5 rounded-2xl bg-amber-50 border-2 border-acento p-4">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-acento text-slate-950 font-extrabold text-base">
                  3
                </span>
                <div className="text-base text-slate-900 leading-snug font-medium">
                  Abre <strong>Pulpería Lili</strong> desde el nuevo ícono en tu
                  celular y ahí pide el código.
                </div>
              </div>

              <button
                type="button"
                onClick={() => setMostrarGuiaIOS(false)}
                className="w-full min-h-[54px] rounded-2xl bg-primario hover:opacity-95 active:scale-[0.99] text-white font-extrabold text-lg px-5 py-3.5 shadow-md transition mt-2"
              >
                Entendido
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
