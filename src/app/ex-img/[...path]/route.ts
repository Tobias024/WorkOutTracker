// SPDX-License-Identifier: AGPL-3.0-only

/**
 * Imágenes del catálogo (free-exercise-db) servidas desde el dominio propio.
 *
 * Pedidas directo a raw.githubusercontent.com desde el teléfono, con 20-30 a
 * la vez en /ejercicios quedaban colgadas (límite por IP de GitHub, IPs de
 * datos móviles compartidas, bloqueos de terceros del navegador). Desde acá
 * se pide una vez y queda en el CDN de Vercel y en el navegador: el dataset
 * no cambia. Un rewrite no alcanzaba: GitHub manda max-age=300 y pisaba el
 * Cache-Control propio.
 *
 * Sólo "<Carpeta>/<n>.jpg" con caracteres de nombre de archivo: no es un
 * proxy abierto. El middleware ya excluye las rutas .jpg (sin chequeo de sesión).
 */
const UPSTREAM =
  "https://raw.githubusercontent.com/yuhonas/free-exercise-db/main/exercises/";
const VALID = /^[A-Za-z0-9_,.()'-]+\/\d+\.jpg$/;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const rel = (await params).path.join("/");
  if (!VALID.test(rel)) return new Response("Not found", { status: 404 });

  const upstream = await fetch(UPSTREAM + rel, { cache: "no-store" });
  if (!upstream.ok || !upstream.body) {
    return new Response("Not found", {
      status: upstream.status === 404 ? 404 : 502,
      // Un fallo no se cachea largo: GitHub puede estar limitando un rato.
      headers: { "Cache-Control": "public, max-age=60" },
    });
  }
  return new Response(upstream.body, {
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "image/jpeg",
      "Cache-Control": "public, max-age=604800, immutable",
      "CDN-Cache-Control": "public, max-age=31536000",
    },
  });
}
