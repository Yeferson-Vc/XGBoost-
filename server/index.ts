// Bun server: serves the landing (public/), the predictive API (XGBoost from xgboost.pkl) and the admin dashboard (SQLite).
import { FEATURES, N_TREES, predictQ, type Inputs } from './model';
import { basename } from 'node:path';
import { borrar, borrarTodo, cambiarClave, estadoUmbrales, guardarPrediccion, importarUmbrales,
  listar, listarSubcuencas, login, logout, obtenerUmbral, resumen, sesion } from './db';
import { clasificarP20, FUENTE_P20, leerCatalogo, validarUmbrales } from './p20';

const PUBLIC = new URL('../public/', import.meta.url);
const PORT = Number(process.env.PORT ?? 3000);

const REQUIRED = ['q', 'q_lag1', 'q_lag2', 'q_lag3', 'q_lag12', 'pr', 'pr_acum3', 'pr_acum6', 'mes_sig'] as const;
const MODELO_PORTAL = 'XGBoost portal · 500 árboles';

interface SolicitudValida { inputs: Inputs; comid: number | null; anioReferencia: number | null; tipo: 'normal' | 'simulacion'; p20Manual: number | null }
function validar(body: Record<string, unknown>): { ok: true; valor: SolicitudValida } | { ok: false; error: string } {
  const out: Record<string, number> = {};
  for (const k of REQUIRED) {
    const v = Number(body[k]);
    if (body[k] === '' || body[k] == null || !Number.isFinite(v)) return { ok: false, error: `Falta o no es válido: ${k}` };
    if (v < 0) return { ok: false, error: `No puede ser negativo: ${k}` };
    out[k] = v;
  }
  if (!Number.isInteger(out.mes_sig) || out.mes_sig < 1 || out.mes_sig > 12) return { ok: false, error: 'mes_sig debe ser 1–12' };
  const tipo = body.tipo_prediccion === 'simulacion' ? 'simulacion' : 'normal';
  const comidRaw = body.comid === '' || body.comid == null ? null : Number(body.comid);
  if (comidRaw !== null && (!Number.isSafeInteger(comidRaw) || comidRaw <= 0)) return { ok: false, error: 'COMID no válido' };
  if (tipo === 'normal' && comidRaw === null) return { ok: false, error: 'Seleccione una subcuenca para recuperar su P20' };
  const anioRaw = body.anio_referencia === '' || body.anio_referencia == null ? null : Number(body.anio_referencia);
  if (anioRaw !== null && (!Number.isInteger(anioRaw) || anioRaw < 1981 || anioRaw > 2100)) return { ok: false, error: 'Año de referencia no válido' };
  const p20 = body.p20 === '' || body.p20 == null ? null : Number(body.p20);
  if (tipo === 'simulacion' && p20 !== null && (!Number.isFinite(p20) || p20 < 0)) return { ok: false, error: 'El P20 experimental debe ser cero o mayor' };
  return { ok: true, valor: { inputs: { ...(out as unknown as Inputs), pr_acum1: out.pr }, comid: comidRaw,
    anioReferencia: anioRaw, tipo, p20Manual: tipo === 'simulacion' ? p20 : null } };
}

async function sha256(texto: string) {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto));
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const json = (data: unknown, status = 200, headers?: HeadersInit) => Response.json(data, { status, headers });

const COOKIE = 'ay_sesion';
const tokenDe = (req: Request) => req.headers.get('cookie')?.match(new RegExp(`(?:^|; )${COOKIE}=([^;]+)`))?.[1];
type Usuario = { id: number; usuario: string };
// Wraps an admin handler: 401 when there is no valid session
const admin = (h: (req: Request & { params: Record<string, string> }, u: Usuario) => Response | Promise<Response>) =>
  (req: Request & { params: Record<string, string> }) => {
    const u = sesion(tokenDe(req));
    return u ? h(req, u) : json({ error: 'Sesión no válida' }, 401);
  };
const leer = async (req: Request) => { try { return (await req.json()) as Record<string, unknown>; } catch { return null; } };

// If the port is busy (another copy running), try the next ones instead of crashing
function start(port: number, intentos = 10): ReturnType<typeof Bun.serve> {
  try {
    return serve(port);
  } catch (e) {
    if ((e as { code?: string }).code === 'EADDRINUSE' && intentos > 0) {
      console.warn(`Puerto ${port} ocupado, probando ${port + 1}…`);
      return start(port + 1, intentos - 1);
    }
    throw e;
  }
}

const serve = (port: number) => Bun.serve({
  port,
  routes: {
    '/api/modelo': () => json({ tipo: 'XGBoost (regresión)', nombre: MODELO_PORTAL, arboles: N_TREES, variables: FEATURES, objetivo: 'log(1 + caudal del mes siguiente)' }),
    '/api/umbrales/subcuencas': admin(() => json({ subcuencas: listarSubcuencas(), estado: estadoUmbrales() })),
    '/api/umbrales/:comid/:mes': admin((req) => {
      const comid = Number(req.params.comid), mes = Number(req.params.mes);
      if (!Number.isSafeInteger(comid) || comid <= 0 || !Number.isInteger(mes) || mes < 1 || mes > 12) return json({ error: 'COMID o mes no válido' }, 400);
      const umbral = obtenerUmbral(comid, mes);
      return umbral ? json(umbral) : json({ error: 'No existe P20 para la subcuenca y mes indicados' }, 404);
    }),
    '/api/predecir': {
      POST: admin(async (req, u) => {
        let body: Record<string, unknown>;
        try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
        const v = validar(body);
        if (!v.ok) return json({ error: v.error }, 400);
        const { inputs, comid, anioReferencia, tipo, p20Manual } = v.valor;
        const catalogo = tipo === 'normal' ? obtenerUmbral(comid!, inputs.mes_sig) as Record<string, unknown> | null : null;
        if (tipo === 'normal' && !catalogo) return json({ error: 'No existe un P20 histórico para ese COMID y mes. No se generó la predicción.' }, 422);
        const p20 = tipo === 'normal' ? Number(catalogo!.p20) : p20Manual;
        const procedencia = tipo === 'normal' ? String(catalogo!.fuente) : (p20 === null ? null : 'manual:simulacion');
        const q_pred = predictQ(inputs);
        const clasificacion = p20 === null ? null : clasificarP20(q_pred, p20);
        const out = {
          q_pred: Number(q_pred.toFixed(3)),
          cambio_pct: inputs.q > 0 ? Number((100 * (q_pred / inputs.q - 1)).toFixed(1)) : null,
          p20, razon: clasificacion?.razon == null ? null : Number(clasificacion.razon.toFixed(3)),
          semaforo: clasificacion?.semaforo ?? null,
          estado_umbral: p20 === null ? 'sin_referencia' : clasificacion!.estado,
          procedencia_umbral: procedencia,
          modelo: MODELO_PORTAL,
          periodo_umbral: catalogo ? { inicio: catalogo.periodo_inicio, fin: catalogo.periodo_fin, observaciones: catalogo.numero_observaciones } : null,
        };
        guardarPrediccion({ ...inputs, p20, q_pred: out.q_pred, razon: out.razon, semaforo: out.semaforo,
          comid, mes_referencia: inputs.mes_sig === 1 ? 12 : inputs.mes_sig - 1, anio_referencia: anioReferencia,
          modelo: MODELO_PORTAL, procedencia_umbral: procedencia, tipo_prediccion: tipo,
          usuario_id: u.id, usuario_responsable: u.usuario });
        return json(out);
      }),
    },

    /* ----- Admin ----- */
    '/admin': () => new Response(Bun.file(new URL('./admin.html', PUBLIC))),
    '/api/auth/login': {
      POST: async (req) => {
        const b = await leer(req);
        const token = b && (await login(String(b.usuario ?? ''), String(b.clave ?? '')));
        if (!token) return json({ error: 'Usuario o contraseña incorrectos' }, 401);
        return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800` });
      },
    },
    '/api/auth/logout': {
      POST: (req) => {
        const t = tokenDe(req); if (t) logout(t);
        return json({ ok: true }, 200, { 'Set-Cookie': `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` });
      },
    },
    '/api/auth/yo': admin((_req, u) => json({ usuario: u.usuario })),
    '/api/admin/resumen': admin(() => json(resumen())),
    '/api/admin/umbrales/estado': admin(() => json(estadoUmbrales())),
    '/api/admin/umbrales/importar': {
      POST: admin(async (req, u) => {
        const b = await leer(req);
        if (!b) return json({ error: 'JSON inválido' }, 400);
        const archivo = basename(String(b.archivo ?? 'umbrales_p20_1981_2015.json'));
        let filas, contenido: string;
        try {
          if (Array.isArray(b.registros)) {
            filas = validarUmbrales(b.registros); contenido = JSON.stringify(b.registros);
          } else {
            contenido = String(b.contenido ?? '');
            if (contenido.length > 20_000_000) return json({ error: 'El catálogo supera el límite de 20 MB' }, 413);
            const formato = b.formato === 'csv' || archivo.toLowerCase().endsWith('.csv') ? 'csv' : 'json';
            filas = leerCatalogo(contenido, formato);
          }
          const resultado = importarUmbrales(filas, { archivo, hash: await sha256(contenido), fuente: FUENTE_P20, usuarioId: u.id });
          return json({ ok: true, ...resultado, estado: estadoUmbrales() });
        } catch (e) { return json({ error: e instanceof Error ? e.message : 'No se pudo importar el catálogo' }, 400); }
      }),
    },
    '/api/admin/predicciones': {
      GET: admin((req) => {
        const q = new URL(req.url).searchParams;
        return json(listar(Number(q.get('limite') ?? 200), q.get('semaforo') || undefined));
      }),
      DELETE: admin(() => json({ borradas: borrarTodo() })),
    },
    '/api/admin/predicciones/:id': {
      DELETE: admin((req) => borrar(Number(req.params.id)) ? json({ ok: true }) : json({ error: 'No existe' }, 404)),
    },
    '/api/admin/clave': {
      POST: admin(async (req, u) => {
        const b = await leer(req);
        const nueva = String(b?.nueva ?? '');
        if (nueva.length < 6) return json({ error: 'La nueva contraseña debe tener al menos 6 caracteres' }, 400);
        return (await cambiarClave(u.id, String(b?.actual ?? ''), nueva)) ? json({ ok: true }) : json({ error: 'La contraseña actual no es correcta' }, 400);
      }),
    },
  },
  async fetch(req) {
    const path = decodeURIComponent(new URL(req.url).pathname);
    if (path.includes('..')) return new Response('No encontrado', { status: 404 });
    const file = Bun.file(new URL('.' + (path === '/' ? '/index.html' : path), PUBLIC));
    return (await file.exists()) ? new Response(file) : new Response('No encontrado', { status: 404 });
  },
});

const server = start(PORT);
console.log(`Sistema de sequías Ayacucho → http://localhost:${server.port}`);
console.log(`Panel de administración  → http://localhost:${server.port}/admin  (admin / admin)`);
