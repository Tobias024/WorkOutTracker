// SPDX-License-Identifier: AGPL-3.0-only
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/types";
import { safeNext } from "@/lib/safe-next";

// Rutas accesibles sin sesión. /oauth/authorize y /oauth/authorize/approve
// quedan deliberadamente FUERA: son páginas normales protegidas (requieren
// sesión, como cualquier otra ruta) — /oauth/token, /oauth/register,
// /.well-known y /mcp en cambio son server-to-server (sin cookie de sesión),
// cada uno valida su propio bearer/no necesita nada acá.
//
// "/.well-known" (no sólo "/api/well-known"): el middleware corre ANTES que
// los rewrites de next.config.ts, así que ve la ruta original. Sin esto el
// descubrimiento OAuth devolvía un 307 a /login y los clientes MCP abortaban
// con "Couldn't start, try signing in".
const PUBLIC_PATHS = [
  "/login",
  "/auth",
  "/invite",
  "/r",
  // Entreno compartido: se ve sin cuenta (el destinatario puede no tener la app).
  "/w",
  "/oauth/token",
  "/oauth/register",
  "/api/well-known",
  // El middleware corre ANTES de los rewrites de next.config.ts: ve el path
  // original "/.well-known/..." y no "/api/well-known/...". Sin esta entrada,
  // el discovery de OAuth redirigía a /login y ningún cliente MCP podía
  // descubrir cómo autenticarse.
  "/.well-known",
  "/mcp",
];

// Archivos que el navegador pide sin sesión (manifest/SW) para validar la
// instalación de la PWA: si se redirigen a /login, Brave/Chrome descartan
// el manifest o el service worker y ya no ofrecen "Instalar app".
const PUBLIC_FILES = ["/manifest.webmanifest", "/sw.js"];

function isPublic(pathname: string) {
  return PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(p + "/"),
  );
}

// Placeholders sólo para que el middleware no crashee el sitio entero si
// faltan las env vars (mismo criterio que client.ts/server.ts).
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "https://placeholder.supabase.co";
const ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "placeholder-anon-key";

/**
 * Un link de mail de Supabase (recuperar contraseña, magic link, confirmar
 * cuenta) que cae en una página cualquiera con `?code=` / `?token_hash=` en
 * vez de en /auth/callback. Pasa cuando Supabase no acepta el redirectTo
 * (no está en la allow list de Redirect URLs) y usa la Site URL: el usuario
 * llegaba a "/?code=…", sin sesión, y se lo mandaba al login con el código
 * sin canjear — "olvidé mi contraseña" nunca llegaba a pedir la nueva.
 * Se reenvía al callback, conservando la página destino como `next`.
 */
function strayAuthCallback(request: NextRequest): NextResponse | null {
  const { pathname, searchParams } = request.nextUrl;
  if (pathname.startsWith("/auth/") || pathname.startsWith("/oauth") || pathname.startsWith("/api"))
    return null;
  const code = searchParams.get("code");
  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  if (!code && !(tokenHash && type)) return null;

  const rest = new URLSearchParams(searchParams);
  for (const k of ["code", "token_hash", "type"]) rest.delete(k);
  const leftover = rest.toString();
  const dest = request.nextUrl.clone();
  dest.pathname = "/auth/callback";
  dest.search = "";
  if (code) dest.searchParams.set("code", code);
  if (tokenHash && type) {
    dest.searchParams.set("token_hash", tokenHash);
    dest.searchParams.set("type", type);
  }
  // "/" y "/login" no son destinos útiles: el callback cae a su default
  // (o a /auth/reset-password si la sesión es de recuperación).
  if (pathname !== "/" && pathname !== "/login")
    dest.searchParams.set("next", pathname + (leftover ? `?${leftover}` : ""));
  return NextResponse.redirect(dest);
}

/** Refresca la sesión y protege rutas privadas. */
export async function updateSession(request: NextRequest) {
  const stray = strayAuthCallback(request);
  if (stray) return stray;

  // El layout de (app) es un server component y no conoce el pathname: se lo
  // pasamos en un header de request para que mande a onboarding con ?next=
  // (si no, un usuario nuevo que llegó por un link pierde el destino).
  // Todas las respuestas de acá usan NextResponse.next({ request }), así que
  // el header viaja upstream.
  try {
    request.headers.set(
      "x-pathname",
      request.nextUrl.pathname + request.nextUrl.search,
    );
  } catch {
    // headers inmutables en algún runtime: sin next, onboarding va a /rutinas.
  }
  // Los prefetch de Next.js (Link precargando otras tabs en segundo plano)
  // no deben disparar un refresh de sesión: si el access token está por
  // vencer, varias requests de prefetch en simultáneo pueden refrescarlo
  // a la vez y Supabase invalida el refresh token para todas menos la
  // primera, cortando la sesión sin motivo aparente. La navegación real
  // (sin estos headers) sí hace el refresh normalmente.
  if (
    request.headers.get("next-router-prefetch") ||
    request.headers.get("next-router-segment-prefetch") ||
    PUBLIC_FILES.includes(request.nextUrl.pathname)
  ) {
    return NextResponse.next({ request });
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(URL, ANON_KEY, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value),
        );
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options),
        );
      },
    },
  });

  // Un error acá (config inválida, red, etc.) no debe tirar abajo todo el
  // sitio con un 500 — se trata como "sin sesión" y se deja que el guard
  // de rutas privadas redirija a /login normalmente.
  // getClaims() verifica el JWT localmente (JWKS) y sólo refresca/consulta
  // a Auth si hace falta (token vencido o clave simétrica).
  let user = false;
  try {
    const { data } = await supabase.auth.getClaims();
    user = !!data?.claims?.sub;
  } catch (err) {
    console.error("middleware: fallo al obtener la sesión", err);
  }

  const { pathname } = request.nextUrl;

  if (!user && !isPublic(pathname)) {
    // .clone() + reset de "search" (no new URL(): la constante URL de arriba
    // tapa el constructor global en este módulo). Antes, pisar sólo
    // "pathname" dejaba los query params originales pegados sueltos en la
    // URL de /login, y "next" se guardaba sin su propio query string —
    // rompía cualquier flujo que dependa de params a través del login
    // intermedio (p. ej. /oauth/authorize?client_id=...&code_challenge=...).
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", pathname + request.nextUrl.search);
    return NextResponse.redirect(loginUrl);
  }

  // Con sesión, /login no tiene nada que mostrar: se va al destino pedido.
  // Las cookies refrescadas viajan en la redirección.
  if (user && pathname === "/login") {
    const target = safeNext(request.nextUrl.searchParams.get("next"));
    // `URL` en este archivo es la URL de Supabase (pisa al global): se usa
    // globalThis.URL. safeNext garantiza un destino interno (path + query +
    // hash); parsearlo evita que un #fragmento termine codificado en el path.
    const parsed = new globalThis.URL(target, request.nextUrl.origin);
    const dest = request.nextUrl.clone();
    dest.pathname = parsed.pathname;
    dest.search = parsed.search;
    dest.hash = parsed.hash;
    const redirect = NextResponse.redirect(dest);
    response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
    return redirect;
  }

  return response;
}
