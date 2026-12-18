// Fotos de comprobantes en IndexedDB (localStorage solo admite unos 5 MB)
import { descargarFoto, marcarPendiente, registrarLectorFotos } from './nube';

const DB = 'punhshi_fotos';
const STORE = 'fotos';
const PREFIJO = 'idb:';

function abrir(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function operar<T>(
  modo: IDBTransactionMode,
  accion: (store: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const db = await abrir();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(STORE, modo);
    const req = accion(tx.objectStore(STORE));
    tx.oncomplete = () => { db.close(); resolve(req.result); };
    tx.onerror = tx.onabort = () => { db.close(); reject(tx.error); };
  });
}

export async function guardarFoto(dataUrl: string, ref?: string): Promise<string> {
  const id = ref ?? `${PREFIJO}${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await operar('readwrite', s => s.put(dataUrl, id));
  marcarPendiente('foto', id);
  return id;
}

const leerLocal = (ref: string) => operar<string | undefined>('readonly', s => s.get(ref));
registrarLectorFotos(leerLocal);

export async function leerFoto(ref: string): Promise<string | undefined> {
  if (!ref.startsWith(PREFIJO)) return undefined;
  return (await leerLocal(ref)) ?? descargarFoto(ref);
}

export async function borrarFoto(ref?: string): Promise<void> {
  if (!ref?.startsWith(PREFIJO)) return;
  await operar('readwrite', s => s.delete(ref));
  marcarPendiente('foto', ref);
}

// Borra la copia local; con `tambienEnServidor` borra además las compartidas
export async function borrarTodasLasFotos(tambienEnServidor = true): Promise<void> {
  await operar('readwrite', s => s.clear());
  if (tambienEnServidor) marcarPendiente('fotos', 'todas');
}

// Reduce la foto a un JPEG liviano antes de guardarla
export function comprimirImagen(file: Blob, maxLado = 1400, calidad = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const escala = Math.min(1, maxLado / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * escala);
      canvas.height = Math.round(img.height * escala);
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Sin canvas'));
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', calidad));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('No se pudo leer la imagen'));
    };
    img.src = url;
  });
}
