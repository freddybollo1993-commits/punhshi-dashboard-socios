// Servidor: exige sesión para TODO el sitio y aplica los roles (ADMIN carga, SOCIO consulta y valida)

interface Sentencia {
  bind(...valores: unknown[]): Sentencia;
  run(): Promise<unknown>;
  first<T>(): Promise<T | null>;
  all<T>(): Promise<{ results: T[] }>;
}
interface Env {
  DB: { prepare(sql: string): Sentencia; batch(s: Sentencia[]): Promise<unknown> };
  ASSETS: { fetch(req: Request): Promise<Response> };
}
interface Usuario {
  usuario: string;
  nombre: string;
  rol: 'ADMIN' | 'SOCIO';
}

const DIAS_SESION = 30;
const TROZO = 400_000;
const MAX_DATOS = 8_000_000;
const MAX_FOTO = 1_800_000;
const CLAVE_VALIDA = /^punhshi_[a-z0-9_]{1,60}$/;

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
const sha256 = async (t: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));

async function derivar(clave: string, sal: string): Promise<string> {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(sal), iterations: 10_000 }, base, 256));
}

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

const redirigir = (a: string, cookie?: string) => {
  const headers = new Headers({ location: a });
  if (cookie !== undefined) headers.set('set-cookie', cookie);
  return new Response(null, { status: 303, headers });
};

const cookieSesion = (valor: string, segundos: number) =>
  `sesion=${valor}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${segundos}`;

const tokenDe = (req: Request) => /(?:^|;\s*)sesion=([a-f0-9]{64})/.exec(req.headers.get('cookie') ?? '')?.[1];

async function usuarioDe(req: Request, env: Env): Promise<Usuario | null> {
  const token = tokenDe(req);
  if (!token) return null;
  return env.DB.prepare(
    'SELECT u.usuario, u.nombre, u.rol FROM sesiones s JOIN usuarios u ON u.usuario = s.usuario WHERE s.token_hash = ? AND s.expira > ?'
  ).bind(await sha256(token), Date.now()).first<Usuario>();
}

function paginaLogin(error: boolean): Response {
  return new Response(`<!doctype html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Ingresar</title><style>
body{margin:0;min-height:100vh;display:grid;place-items:center;background:#020617;color:#e2e8f0;font-family:system-ui,sans-serif}
form{width:min(320px,90vw);background:#0f172a;border:1px solid #1e293b;border-radius:16px;padding:24px;display:grid;gap:12px}
h1{font-size:18px;margin:0}label{font-size:13px;color:#94a3b8;display:grid;gap:4px}
input{background:#020617;border:1px solid #334155;border-radius:8px;color:#fff;padding:10px;font-size:16px}
button{background:#f59e0b;border:0;border-radius:8px;padding:11px;font-weight:700;font-size:15px;cursor:pointer}
p{margin:0;color:#fb7185;font-size:13px}</style></head><body>
<form method="post" action="/api/login"><h1>Ingresar al sistema</h1>
${error ? '<p role="alert">Usuario o contraseña incorrectos.</p>' : ''}
<label>Usuario<input name="usuario" autocomplete="username" autocapitalize="none" required></label>
<label>Contraseña<input name="clave" type="password" autocomplete="current-password" required></label>
<button>Entrar</button></form></body></html>`, {
    status: error ? 401 : 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function ingresar(req: Request, env: Env): Promise<Response> {
  const form = await req.formData();
  const usuario = String(form.get('usuario') ?? '').trim().toLowerCase();
  const clave = String(form.get('clave') ?? '').slice(0, 200);
  const fila = await env.DB.prepare('SELECT sal, hash FROM usuarios WHERE usuario = ?')
    .bind(usuario).first<{ sal: string; hash: string }>();
  const hash = await derivar(clave, fila?.sal ?? 'sin-usuario');
  if (!fila || hash !== fila.hash) {
    await new Promise(r => setTimeout(r, 600));
    return paginaLogin(true);
  }
  const token = hex(crypto.getRandomValues(new Uint8Array(32)).buffer);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM sesiones WHERE expira <= ?').bind(Date.now()),
    env.DB.prepare('INSERT INTO sesiones (token_hash, usuario, expira) VALUES (?, ?, ?)')
      .bind(await sha256(token), usuario, Date.now() + DIAS_SESION * 86_400_000),
  ]);
  return redirigir('/', cookieSesion(token, DIAS_SESION * 86_400));
}

async function estado(env: Env, u: Usuario): Promise<Response> {
  const trozos = await env.DB.prepare('SELECT clave, texto FROM app_trozos ORDER BY clave, n')
    .all<{ clave: string; texto: string }>();
  const datos: Record<string, string> = {};
  for (const t of trozos.results) datos[t.clave] = (datos[t.clave] ?? '') + t.texto;

  const filas = await env.DB.prepare('SELECT clave, version FROM app_versiones').all<{ clave: string; version: number }>();
  const versiones = Object.fromEntries(filas.results.map(f => [f.clave, f.version]));

  const validaciones = await env.DB.prepare(
    'SELECT v.registro, v.usuario, u.nombre, v.estado, v.comentario, v.huella, v.actualizado FROM validaciones v JOIN usuarios u ON u.usuario = v.usuario'
  ).all();
  const socios = await env.DB.prepare("SELECT usuario, nombre FROM usuarios WHERE rol = 'SOCIO' ORDER BY nombre").all();

  return json({ sesion: u, datos, versiones, validaciones: validaciones.results, socios: socios.results });
}

// Guarda una lista completa. Rechaza si otra sesión la cambió desde que se leyó.
async function guardarDatos(req: Request, env: Env, clave: string): Promise<Response> {
  const texto = await req.text();
  if (texto.length > MAX_DATOS) return json({ error: 'Demasiados datos' }, 413);
  if (texto) {
    try { JSON.parse(texto); } catch { return json({ error: 'Formato no válido' }, 400); }
  }
  const fila = await env.DB.prepare('SELECT version FROM app_versiones WHERE clave = ?').bind(clave).first<{ version: number }>();
  const actual = fila?.version ?? 0;
  if (Number(req.headers.get('x-version') ?? -1) !== actual) return json({ error: 'conflicto', version: actual }, 409);

  const sentencias = [env.DB.prepare('DELETE FROM app_trozos WHERE clave = ?').bind(clave)];
  for (let i = 0, n = 0; i < texto.length; i += TROZO, n++) {
    sentencias.push(env.DB.prepare('INSERT INTO app_trozos (clave, n, texto) VALUES (?, ?, ?)')
      .bind(clave, n, texto.slice(i, i + TROZO)));
  }
  sentencias.push(env.DB.prepare(
    'INSERT INTO app_versiones (clave, version) VALUES (?, ?) ON CONFLICT (clave) DO UPDATE SET version = excluded.version'
  ).bind(clave, actual + 1));
  await env.DB.batch(sentencias);
  return json({ version: actual + 1 });
}

async function api(req: Request, env: Env, ruta: string, u: Usuario): Promise<Response> {
  const metodo = req.method;
  const soloAdmin = () => json({ error: 'Solo el administrador puede hacer esto' }, 403);

  if (ruta === '/api/estado' && metodo === 'GET') return estado(env, u);

  const datos = /^\/api\/datos\/([^/]+)$/.exec(ruta);
  if (datos && metodo === 'PUT') {
    if (u.rol !== 'ADMIN') return soloAdmin();
    if (!CLAVE_VALIDA.test(datos[1])) return json({ error: 'Clave no válida' }, 400);
    return guardarDatos(req, env, datos[1]);
  }

  if (ruta === '/api/fotos' && metodo === 'DELETE') {
    if (u.rol !== 'ADMIN') return soloAdmin();
    await env.DB.prepare('DELETE FROM app_fotos').run();
    return json({ ok: true });
  }

  const foto = /^\/api\/fotos\/([^/]+)$/.exec(ruta);
  if (foto) {
    const id = decodeURIComponent(foto[1]);
    if (metodo === 'GET') {
      const fila = await env.DB.prepare('SELECT datos FROM app_fotos WHERE id = ?').bind(id).first<{ datos: string }>();
      return fila ? json(fila) : json({ error: 'No existe' }, 404);
    }
    if (u.rol !== 'ADMIN') return soloAdmin();
    if (metodo === 'DELETE') {
      await env.DB.prepare('DELETE FROM app_fotos WHERE id = ?').bind(id).run();
      return json({ ok: true });
    }
    if (metodo === 'PUT') {
      const contenido = await req.text();
      if (!contenido.startsWith('data:image/') || contenido.length > MAX_FOTO) return json({ error: 'Foto no válida' }, 400);
      await env.DB.prepare('INSERT INTO app_fotos (id, datos) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET datos = excluded.datos')
        .bind(id, contenido).run();
      return json({ ok: true });
    }
  }

  const validacion = /^\/api\/validaciones\/([^/]+)$/.exec(ruta);
  if (validacion && metodo === 'PUT') {
    if (u.rol !== 'SOCIO') return json({ error: 'Solo los socios validan' }, 403);
    const cuerpo = await req.json().catch(() => null) as { estado?: string; comentario?: string; huella?: string } | null;
    if (!cuerpo || (cuerpo.estado !== 'CONFORME' && cuerpo.estado !== 'OBSERVADO') || typeof cuerpo.huella !== 'string') {
      return json({ error: 'Datos no válidos' }, 400);
    }
    const fila = {
      registro: decodeURIComponent(validacion[1]).slice(0, 120),
      usuario: u.usuario,
      nombre: u.nombre,
      estado: cuerpo.estado,
      comentario: String(cuerpo.comentario ?? '').slice(0, 500),
      huella: cuerpo.huella.slice(0, 300),
      actualizado: new Date().toISOString(),
    };
    await env.DB.prepare(
      'INSERT INTO validaciones (registro, usuario, estado, comentario, huella, actualizado) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (registro, usuario) DO UPDATE SET estado = excluded.estado, comentario = excluded.comentario, huella = excluded.huella, actualizado = excluded.actualizado'
    ).bind(fila.registro, fila.usuario, fila.estado, fila.comentario, fila.huella, fila.actualizado).run();
    return json(fila);
  }

  return json({ error: 'No encontrado' }, 404);
}

const worker = {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const ruta = url.pathname;

    // Un sitio ajeno no puede enviar cambios en nombre de quien tiene la sesión abierta
    const origen = req.headers.get('origin');
    if (req.method !== 'GET' && req.method !== 'HEAD' && origen && origen !== url.origin) {
      return json({ error: 'Origen no permitido' }, 403);
    }

    if (ruta === '/api/login' && req.method === 'POST') return ingresar(req, env);
    if (ruta === '/login') return paginaLogin(false);

    if (ruta === '/api/logout' && req.method === 'POST') {
      const token = tokenDe(req);
      if (token) await env.DB.prepare('DELETE FROM sesiones WHERE token_hash = ?').bind(await sha256(token)).run();
      return redirigir('/login', cookieSesion('', 0));
    }

    const u = await usuarioDe(req, env);
    if (!u) return ruta.startsWith('/api/') ? json({ error: 'Sin sesión' }, 401) : redirigir('/login');
    if (ruta.startsWith('/api/')) return api(req, env, ruta, u);
    return env.ASSETS.fetch(req);
  },
};

export default worker;
