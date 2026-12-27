import { NextResponse } from "next/server";
import { requerirDispositivoAutorizado } from "@/lib/device-auth";

export const dynamic = "force-dynamic";

const TIMEOUT_TOTAL_MS = 4000;
const MAX_IMAGENES = 4;
const MAX_LONGITUD_URL = 500;

const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function esUrlHttpsLimpia(candidata: unknown): candidata is string {
  if (typeof candidata !== "string") return false;
  const limpia = candidata.trim();
  if (limpia.length === 0 || limpia.length > MAX_LONGITUD_URL) return false;
  try {
    const u = new URL(limpia);
    return u.protocol === "https:";
  } catch {
    return false;
  }
}

async function buscarEnOpenFoodFacts(
  consulta: string,
  signal: AbortSignal
): Promise<string[]> {
  try {
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
      consulta
    )}&search_simple=1&action=process&json=1&page_size=6&fields=image_front_small_url,image_front_url,product_name`;

    const res = await fetch(url, {
      signal,
      headers: {
        "User-Agent": "PulperiaLiliWeb/1.0 (catalogo-precios)",
        Accept: "application/json",
      },
      cache: "no-store",
    });

    if (!res.ok) return [];

    const data = (await res.json()) as {
      products?: Array<{
        image_front_small_url?: string;
        image_front_url?: string;
      }>;
    };

    if (!Array.isArray(data.products)) return [];

    const urls: string[] = [];
    for (const item of data.products) {
      const preferida = item.image_front_small_url || item.image_front_url;
      if (esUrlHttpsLimpia(preferida) && !urls.includes(preferida.trim())) {
        urls.push(preferida.trim());
      }
      if (urls.length >= MAX_IMAGENES) break;
    }

    return urls;
  } catch {
    return [];
  }
}

async function buscarEnDuckDuckGo(
  consulta: string,
  signal: AbortSignal
): Promise<string[]> {
  try {
    const queryConFondo = `${consulta} producto fondo blanco png`;
    const landingUrl = `https://duckduckgo.com/?q=${encodeURIComponent(
      queryConFondo
    )}&iax=images&ia=images`;

    const landingRes = await fetch(landingUrl, {
      signal,
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "text/html,application/xhtml+xml",
      },
      cache: "no-store",
    });

    if (!landingRes.ok) return [];

    const html = await landingRes.text();
    const matchVqd =
      html.match(/vqd=['"]([\d-]+)['"]/) || html.match(/vqd=([\d-]+)&/);
    if (!matchVqd?.[1]) return [];

    const vqd = matchVqd[1];
    const apiImgUrl = `https://duckduckgo.com/i.js?l=wt-wt&o=json&q=${encodeURIComponent(
      queryConFondo
    )}&vqd=${encodeURIComponent(vqd)}&f=,,,,,&p=1`;

    const imgRes = await fetch(apiImgUrl, {
      signal,
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "application/json",
        Referer: "https://duckduckgo.com/",
      },
      cache: "no-store",
    });

    if (!imgRes.ok) return [];

    const imgData = (await imgRes.json()) as {
      results?: Array<{ thumbnail?: string; image?: string }>;
    };

    if (!Array.isArray(imgData.results)) return [];

    const urls: string[] = [];
    for (const r of imgData.results) {
      // Priorizar thumbnail HTTPS (rápido y sin bloqueo por hotlink) o image HTTPS
      const candidata = esUrlHttpsLimpia(r.thumbnail)
        ? r.thumbnail.trim()
        : esUrlHttpsLimpia(r.image)
        ? r.image.trim()
        : null;

      if (candidata && !urls.includes(candidata)) {
        urls.push(candidata);
      }
      if (urls.length >= MAX_IMAGENES) break;
    }

    return urls;
  } catch {
    return [];
  }
}

async function buscarEnBingMiniaturas(
  consulta: string,
  signal: AbortSignal
): Promise<string[]> {
  try {
    const queryConFondo = `${consulta} producto fondo blanco`;
    const url = `https://www.bing.com/images/search?q=${encodeURIComponent(
      queryConFondo
    )}&form=HDRSC2&first=1`;

    const res = await fetch(url, {
      signal,
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "text/html",
      },
      cache: "no-store",
    });

    if (!res.ok) return [];

    const html = await res.text();
    // Extraer miniaturas HTTPS limpias de Bing CDN (turl)
    const coincidencias = html.matchAll(
      /turl&quot;:&quot;(https:\/\/tse[0-9]\.mm\.bing\.net\/th\?id=[^&"]+)/g
    );

    const urls: string[] = [];
    for (const m of coincidencias) {
      const decodificada = m[1]?.replace(/&amp;/g, "&").trim();
      if (esUrlHttpsLimpia(decodificada) && !urls.includes(decodificada)) {
        urls.push(decodificada);
      }
      if (urls.length >= MAX_IMAGENES) break;
    }

    return urls;
  } catch {
    return [];
  }
}

async function ejecutarBusquedaCombinada(
  consulta: string,
  signal: AbortSignal
): Promise<string[]> {
  // Consultar Open Food Facts y DuckDuckGo en paralelo para máxima velocidad
  const [offRes, ddgRes] = await Promise.all([
    buscarEnOpenFoodFacts(consulta, signal),
    buscarEnDuckDuckGo(consulta, signal),
  ]);

  const combinadas: string[] = [];
  for (const url of [...offRes, ...ddgRes]) {
    if (!combinadas.includes(url)) {
      combinadas.push(url);
    }
    if (combinadas.length >= MAX_IMAGENES) {
      return combinadas;
    }
  }

  // Respaldo adicional si aún hay menos de 3 resultados y queda tiempo dentro de los 4s
  if (combinadas.length < 3 && !signal.aborted) {
    const bingRes = await buscarEnBingMiniaturas(consulta, signal);
    for (const url of bingRes) {
      if (!combinadas.includes(url)) {
        combinadas.push(url);
      }
      if (combinadas.length >= MAX_IMAGENES) break;
    }
  }

  return combinadas.slice(0, MAX_IMAGENES);
}

export async function GET(request: Request) {
  const auth = await requerirDispositivoAutorizado();
  if (!auth.autorizado) {
    return auth.respuestaNoAutorizado;
  }

  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").trim().replace(/\s+/g, " ");

  if (q.length < 2) {
    return NextResponse.json({ imagenes: [] }, { status: 200 });
  }

  const controller = new AbortController();
  const abortTimer = setTimeout(() => controller.abort(), TIMEOUT_TOTAL_MS - 150);

  try {
    const imagenes = await Promise.race<string[]>([
      ejecutarBusquedaCombinada(q, controller.signal),
      new Promise<string[]>((resolve) =>
        setTimeout(() => resolve([]), TIMEOUT_TOTAL_MS)
      ),
    ]);

    return NextResponse.json({ imagenes }, { status: 200 });
  } catch {
    return NextResponse.json({ imagenes: [] }, { status: 200 });
  } finally {
    clearTimeout(abortTimer);
  }
}
