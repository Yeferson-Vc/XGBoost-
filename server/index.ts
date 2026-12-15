// Bun server: serves the landing (public/), the predictive API (XGBoost from xgboost.pkl) and the admin dashboard (SQLite).
import { FEATURES, N_TREES, predictQ, type Inputs } from './model';
import { borrar, borrarTodo, cambiarClave, guardarPrediccion, listar, login, logout, resumen, sesion } from './db';

const PUBLIC = new URL('../public/', import.meta.url);
const PORT = Number(process.env.PORT ?? 3000);

const REQUIRED = ['q', 'q_lag1', 'q_lag2', 'q_lag3', 'q_lag12', 'pr', 'pr_acum3', 'pr_acum6', 'mes_sig'] as const;
type Semaforo = 'rojo' | 'naranja' | 'amarillo' | 'verde';

// Same cut points as the notebook (Etapa 9): pred / P20
function semaforo(razon: number): Semaforo {
  if (razon < 0.8) return 'rojo';
  if (razon < 1.0) return 'naranja';
  if (razon < 1.2) return 'amarillo';
  return 'verde';
}

function validar(body: Record<string, unknown>): { ok: true; inputs: Inputs; p20: number | null } | { ok: false; error: string } {
  const out: Record<string, number> = {};
  for (const k of REQUIRED) {
    const v = Number(body[k]);
    if (body[k] === '' || body[k] == null || !Number.isFinite(v)) return { ok: false, error: `Falta o no es válido: ${k}` };
    if (v < 0) return { ok: false, error: `No puede ser negativo: ${k}` };
    out[k] = v;
  }
  if (!Number.isInteger(out.mes_sig) || out.mes_sig < 1 || out.mes_sig > 12) return { ok: false, error: 'mes_sig debe ser 1–12' };
  const p20 = body.p20 === '' || body.p20 == null ? null : Number(body.p20);
  if (p20 !== null && (!Number.isFinite(p20) || p20 <= 0)) return { ok: false, error: 'El umbral P20 debe ser mayor que 0' };
  return { ok: true, inputs: { ...(out as unknown as Inputs), pr_acum1: out.pr }, p20 };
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
    '/api/modelo': () => json({ tipo: 'XGBoost (regresión)', arboles: N_TREES, variables: FEATURES, objetivo: 'log(1 + caudal del mes siguiente)' }),
    '/api/predecir': {
      POST: admin(async (req) => {
        let body: Record<string, unknown>;
        try { body = await req.json(); } catch { return json({ error: 'JSON inválido' }, 400); }
        const v = validar(body);
        if (!v.ok) return json({ error: v.error }, 400);
        const q_pred = predictQ(v.inputs);
        const razon = v.p20 ? q_pred / v.p20 : null;
        const out = {
          q_pred: Number(q_pred.toFixed(3)),
          cambio_pct: v.inputs.q > 0 ? Number((100 * (q_pred / v.inputs.q - 1)).toFixed(1)) : null,
          razon: razon === null ? null : Number(razon.toFixed(3)),
          semaforo: razon === null ? null : semaforo(razon),
        };
        guardarPrediccion({ ...v.inputs, p20: v.p20, q_pred: out.q_pred, razon: out.razon, semaforo: out.semaforo });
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
