// Sincroniza con el servidor. localStorage e IndexedDB quedan como copia local;
// lo que no se pudo subir queda anotado como pendiente y se reintenta.

export interface Sesion {
  usuario: string;
  nombre: string;
  rol: 'ADMIN' | 'SOCIO';
}

export interface Validacion {
  registro: string;
  usuario: string;
  nombre: string;
  estado: 'CONFORME' | 'OBSERVADO';
  comentario: string;
  huella: string;
  actualizado: string;
}

export interface EstadoNube {
  sesion: Sesion;
  datos: Record<string, string>;
  versiones: Record<string, number>;
  validaciones: Validacion[];
  socios: { usuario: string; nombre: string }[];
}

const PENDIENTES = 'punhshi_sync_pendientes';
const VERSIONES = 'punhshi_sync_versiones';

let activa = false;
let cola: Promise<void> = Promise.resolve();
let leerFotoLocal: (id: string) => Promise<string | undefined> = async () => undefined;
let avisarError: (mensaje: string | null) => void = () => {};

export const nubeActiva = () => activa;
export const alFallarSync = (fn: (mensaje: string | null) => void) => { avisarError = fn; };
export const registrarLectorFotos = (fn: typeof leerFotoLocal) => { leerFotoLocal = fn; };

const leerJson = <T,>(clave: string, porDefecto: T): T => {
  try { return JSON.parse(localStorage.getItem(clave) ?? '') as T; } catch { return porDefecto; }
};
export const hayPendientes = () => leerJson<string[]>(PENDIENTES, []).length > 0;

function irAlLogin(): never {
  window.location.href = '/login';
  throw new Error('Sesión vencida');
}

async function pedir(ruta: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(ruta, init);
  if (res.status === 401) irAlLogin();
  return res;
}

// Cada pendiente dice QUÉ sincronizar; el contenido se lee al momento de subirlo
async function subir(item: string): Promise<void> {
  const corte = item.indexOf(' ');
  const tipo = item.slice(0, corte);
  const id = item.slice(corte + 1);
  let res: Response;

  if (tipo === 'dato') {
    const versiones = leerJson<Record<string, number>>(VERSIONES, {});
    res = await pedir(`/api/datos/${id}`, {
      method: 'PUT',
      headers: { 'x-version': String(versiones[id] ?? 0) },
      body: localStorage.getItem(id) ?? '',
    });
    if (res.status === 409) {
      localStorage.removeItem(PENDIENTES);
      alert('Los datos se cambiaron desde otra sesión. Se recargará la página; vuelve a registrar tu último cambio.');
      window.location.reload();
      return;
    }
    if (res.ok) {
      const { version } = await res.json() as { version: number };
      localStorage.setItem(VERSIONES, JSON.stringify({ ...leerJson(VERSIONES, {}), [id]: version }));
    }
  } else if (tipo === 'fotos') {
    res = await pedir('/api/fotos', { method: 'DELETE' });
  } else {
    const foto = await leerFotoLocal(id);
    res = await pedir(`/api/fotos/${encodeURIComponent(id)}`, foto ? { method: 'PUT', body: foto } : { method: 'DELETE' });
  }
  if (!res.ok) throw new Error(`El servidor respondió ${res.status}`);
}

export function sincronizar(): Promise<void> {
  cola = cola.then(async () => {
    for (;;) {
      const [item] = leerJson<string[]>(PENDIENTES, []);
      if (!item) break;
      await subir(item);
      const resto = leerJson<string[]>(PENDIENTES, []);
      const i = resto.indexOf(item);
      if (i >= 0) resto.splice(i, 1);
      localStorage.setItem(PENDIENTES, JSON.stringify(resto));
    }
    avisarError(null);
  }).catch(err => {
    console.error('Sincronización fallida:', err);
    avisarError('Hay cambios sin guardar en el servidor. Revisa tu conexión.');
  });
  return cola;
}

export function marcarPendiente(tipo: 'dato' | 'foto' | 'fotos', id: string): void {
  if (!activa) return;
  const item = `${tipo} ${id}`;
  // Se quita y se vuelve a poner al final: si está subiéndose, se sube otra vez con lo nuevo
  const lista = leerJson<string[]>(PENDIENTES, []).filter((x, i) => x !== item || i === 0);
  lista.push(item);
  localStorage.setItem(PENDIENTES, JSON.stringify(lista));
  void sincronizar();
}

export async function descargarFoto(id: string): Promise<string | undefined> {
  if (!activa) return undefined;
  const res = await pedir(`/api/fotos/${encodeURIComponent(id)}`);
  return res.ok ? (await res.json() as { datos: string }).datos : undefined;
}

export async function enviarValidacion(
  registro: string, estado: Validacion['estado'], comentario: string, huella: string
): Promise<Validacion> {
  const res = await pedir(`/api/validaciones/${encodeURIComponent(registro)}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ estado, comentario, huella }),
  });
  if (!res.ok) throw new Error(`El servidor respondió ${res.status}`);
  return res.json() as Promise<Validacion>;
}

// Devuelve null cuando no hay servidor (`npm run dev` en este equipo): se trabaja solo en local
export async function conectar(claves: string[]): Promise<EstadoNube | null> {
  const res = await fetch('/api/estado', { cache: 'no-store' });
  if (res.status === 404 && ['localhost', '127.0.0.1'].includes(window.location.hostname)) return null;
  if (res.status === 401) irAlLogin();
  if (!res.ok) throw new Error(`El servidor respondió ${res.status}`);
  let estado = await res.json() as EstadoNube;
  activa = true;

  if (estado.sesion.rol === 'ADMIN' && hayPendientes()) {
    await sincronizar();
    if (hayPendientes()) throw new Error('Hay cambios pendientes de subir y no se pudieron guardar.');
    estado = await (await pedir('/api/estado', { cache: 'no-store' })).json() as EstadoNube;
  } else {
    localStorage.removeItem(PENDIENTES);
  }

  for (const clave of claves) {
    if (estado.datos[clave]) localStorage.setItem(clave, estado.datos[clave]);
    else localStorage.removeItem(clave);
  }
  localStorage.setItem(VERSIONES, JSON.stringify(estado.versiones));
  return estado;
}
