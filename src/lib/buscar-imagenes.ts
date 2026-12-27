const TIMEOUT_GLOBAL_MS = 7000;
const MAX_IMAGENES = 4;
const MAX_LONGITUD_URL = 500;

const CHROME_WINDOWS_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

function decodificarEntidadesHtml(texto: string): string {
  return texto
    .replace(/&amp;/gi, "&")
    .replace(/&#38;/g, "&")
    .replace(/&quot;/gi, '"');
}

function esUrlHttpsValida(candidata: unknown): candidata is string {
  if (typeof candidata !== "string") return false;
  const limpia = candidata.trim();
  if (limpia.length === 0 || limpia.length > MAX_LONGITUD_URL) return false;
  try {
    const parsed = new URL(limpia);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function obtenerClaveUnicaImagen(url: string): string {
  // Evitar duplicar la misma foto con distinto tamaño en el CDN de Bing (OIP.<id>)
  const matchOip = url.match(/OIP\.[A-Za-z0-9_-]+/);
  if (matchOip?.[0]) {
    return matchOip[0];
  }
  return url;
}

async function consultarBingImagesAsync(
  consulta: string,
  first: number,
  signal: AbortSignal
): Promise<string[]> {
  try {
    const queryFinal = `${consulta} producto`;
    const url = `https://www.bing.com/images/async?q=${encodeURIComponent(
      queryFinal
    )}&first=${first}&count=12&mmasync=1`;

    const res = await fetch(url, {
      signal,
      headers: {
        "User-Agent": CHROME_WINDOWS_UA,
        "Accept-Language": "es-HN,es;q=0.9",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return [];
    }

    const html = await res.text();
    const resultados: string[] = [];
    const clavesVistas = new Set<string>();

    const agregarCandidata = (raw: string) => {
      const limpia = decodificarEntidadesHtml(raw).trim();
      if (!esUrlHttpsValida(limpia)) return;
      // Excluir favicons diminutos (ODF. o w=12&h=12)
      if (/\/ODF\.|[?&]w=12(?:&|$)/i.test(limpia)) return;

      const clave = obtenerClaveUnicaImagen(limpia);
      if (clavesVistas.has(clave)) return;

      clavesVistas.add(clave);
      resultados.push(limpia);
    };

    // 1. Extraer prioritariamente `turl` del JSON embebido de Bing (https://ts*.mm.bing.net/th?id=OIP... o th.bing.com/th...)
    const regexTurl =
      /turl(?:&quot;|")\s*:\s*(?:&quot;|")(https:\/\/(?:tse?\d*\.mm\.bing\.net|th\.bing\.com)\/th[^"<>]*?)(?:&quot;|")/gi;
    for (const match of html.matchAll(regexTurl)) {
      if (match[1]) {
        agregarCandidata(match[1]);
      }
      if (resultados.length >= MAX_IMAGENES) {
        return resultados;
      }
    }

    // 2. Respaldo sobre atributos `src` / `data-src` del HTML de Bing que apunten a miniaturas OIP en su CDN
    const regexSrc =
      /(?:src|data-src)=["'](https:\/\/(?:tse?\d*\.mm\.bing\.net|th\.bing\.com)\/th[^"']+)["']/gi;
    for (const match of html.matchAll(regexSrc)) {
      if (match[1]) {
        agregarCandidata(match[1]);
      }
      if (resultados.length >= MAX_IMAGENES) {
        return resultados;
      }
    }

    return resultados;
  } catch {
    return [];
  }
}

async function consultarOpenFoodFacts(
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

    if (!res.ok) {
      return [];
    }

    const data = (await res.json()) as {
      products?: Array<{
        image_front_small_url?: string;
        image_front_url?: string;
      }>;
    };

    if (!Array.isArray(data.products)) {
      return [];
    }

    const urls: string[] = [];
    for (const prod of data.products) {
      const preferida = prod.image_front_small_url || prod.image_front_url;
      if (esUrlHttpsValida(preferida) && !urls.includes(preferida.trim())) {
        urls.push(preferida.trim());
      }
      if (urls.length >= MAX_IMAGENES) break;
    }

    return urls;
  } catch {
    return [];
  }
}

export async function buscarImagenesProductoWeb(
  consultaRaw: string,
  offset = 0
): Promise<string[]> {
  const consulta = consultaRaw.trim().replace(/\s+/g, " ");
  if (consulta.length < 2) {
    return [];
  }

  const firstSeguro =
    Number.isInteger(offset) && offset >= 0 && offset <= 48 ? offset : 0;

  const controller = new AbortController();
  const abortTimer = setTimeout(
    () => controller.abort(),
    TIMEOUT_GLOBAL_MS - 150
  );

  const tareaBusqueda = (async (): Promise<string[]> => {
    // 1. Fuente principal: Bing Images Async (miniaturas CDN públicas sin bloqueo hotlink)
    const resultadosBing = await consultarBingImagesAsync(
      consulta,
      firstSeguro,
      controller.signal
    );

    const combinados = [...resultadosBing];

    // 2. Fuente de respaldo: Open Food Facts si Bing devolvió menos de 2 imágenes
    if (combinados.length < 2 && !controller.signal.aborted) {
      const resultadosOff = await consultarOpenFoodFacts(
        consulta,
        controller.signal
      );
      for (const url of resultadosOff) {
        if (!combinados.includes(url)) {
          combinados.push(url);
        }
        if (combinados.length >= MAX_IMAGENES) break;
      }
    }

    return combinados.slice(0, MAX_IMAGENES);
  })();

  let raceTimer: ReturnType<typeof setTimeout> | undefined;

  try {
    return await Promise.race<string[]>([
      tareaBusqueda,
      new Promise<string[]>((resolve) => {
        raceTimer = setTimeout(() => resolve([]), TIMEOUT_GLOBAL_MS);
      }),
    ]);
  } catch {
    return [];
  } finally {
    clearTimeout(abortTimer);
    if (raceTimer !== undefined) {
      clearTimeout(raceTimer);
    }
  }
}
