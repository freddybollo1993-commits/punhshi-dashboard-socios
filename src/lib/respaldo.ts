// Copia de seguridad completa (registros + fotos) en un archivo JSON
import { CLAVES } from './storage';
import { guardarFoto, leerFoto, borrarTodasLasFotos } from './fotos';
import { fechaLocalHoy } from './fechas';
import { marcarPendiente, sincronizar, hayPendientes } from './nube';

interface Respaldo {
  app: 'punhshi-dashboard';
  version: 1;
  fecha: string;
  datos: Record<string, unknown>;
  fotos: Record<string, string>;
}

export async function descargarRespaldo(): Promise<void> {
  const datos: Record<string, unknown> = {};
  const fotos: Record<string, string> = {};

  for (const clave of Object.values(CLAVES)) {
    const raw = localStorage.getItem(clave);
    if (!raw) continue;
    const valor = JSON.parse(raw);
    datos[clave] = valor;
    if (!Array.isArray(valor)) continue;
    for (const item of valor) {
      if (typeof item?.fotoUrl !== 'string') continue;
      const foto = await leerFoto(item.fotoUrl);
      if (foto) fotos[item.fotoUrl] = foto;
    }
  }

  const respaldo: Respaldo = { app: 'punhshi-dashboard', version: 1, fecha: new Date().toISOString(), datos, fotos };
  const url = URL.createObjectURL(new Blob([JSON.stringify(respaldo)], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `Respaldo_PUNHSHI_${fechaLocalHoy()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// Reemplaza todos los datos actuales por los del archivo. Valida antes de tocar nada.
export async function restaurarRespaldo(texto: string): Promise<void> {
  const respaldo = JSON.parse(texto) as Partial<Respaldo>;
  if (respaldo?.app !== 'punhshi-dashboard' || !respaldo.datos) {
    throw new Error('El archivo no es un respaldo de este sistema.');
  }
  const claves: string[] = Object.values(CLAVES);
  const entradas = Object.entries(respaldo.datos).filter(([k]) => claves.includes(k));
  for (const [clave, valor] of entradas) {
    const esperaLista = clave !== CLAVES.CONFIG;
    if (esperaLista !== Array.isArray(valor) || valor === null || typeof valor !== 'object') {
      throw new Error('El respaldo está dañado.');
    }
  }

  await borrarTodasLasFotos();
  for (const [ref, foto] of Object.entries(respaldo.fotos ?? {})) {
    await guardarFoto(foto, ref);
  }
  claves.forEach(clave => localStorage.removeItem(clave));
  entradas.forEach(([clave, valor]) => localStorage.setItem(clave, JSON.stringify(valor)));
  claves.forEach(clave => marcarPendiente('dato', clave));
  await sincronizar();
  if (hayPendientes()) throw new Error('Se restauró en este equipo, pero falta subirlo al servidor.');
}
