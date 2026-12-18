'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { noNegativo } from '@/lib/calculos';

export interface CampoEdicion {
  clave: string;
  etiqueta: string;
  tipo: 'texto' | 'numero' | 'fecha' | 'lista' | 'casilla';
  opciones?: (string | number)[];
  requerido?: boolean;
}

interface Props {
  titulo: string;
  campos: CampoEdicion[];
  inicial: object;
  onClose: () => void;
  /** Devuelve un mensaje si no se pudo guardar */
  onGuardar: (cambios: Record<string, unknown>) => string | void;
}

const CAJA = 'w-full bg-slate-800 border border-slate-700 rounded-lg p-2.5 text-white outline-none focus:border-amber-500';

export default function EditarRegistroModal({ titulo, campos, inicial, onClose, onGuardar }: Props) {
  const [valores, setValores] = useState<Record<string, string | boolean>>(() => {
    const origen = inicial as Record<string, unknown>;
    return Object.fromEntries(campos.map(c => [
      c.clave,
      c.tipo === 'casilla' ? Boolean(origen[c.clave]) : String(origen[c.clave] ?? '')
    ]));
  });

  const cambiar = (clave: string, valor: string | boolean) =>
    setValores(v => ({ ...v, [clave]: valor }));

  const enviar = (e: React.FormEvent) => {
    e.preventDefault();
    const origen = inicial as Record<string, unknown>;
    const cambios: Record<string, unknown> = {};
    campos.forEach(c => {
      const v = valores[c.clave];
      if (c.tipo === 'numero') cambios[c.clave] = noNegativo(v);
      else if (c.tipo === 'casilla') cambios[c.clave] = v;
      else if (c.tipo === 'lista') {
        // Lo que no se eligió se deja como estaba
        if (v === '') return;
        cambios[c.clave] = typeof c.opciones?.[0] === 'number' ? Number(v) : v;
      } else cambios[c.clave] = v;
      if (origen[c.clave] === undefined && cambios[c.clave] === '') delete cambios[c.clave];
    });
    const error = onGuardar(cambios);
    if (error) alert(error);
    else onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm overflow-y-auto">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-xl rounded-2xl shadow-2xl text-slate-100 max-h-[95vh] flex flex-col">
        <div className="p-5 border-b border-slate-800 flex items-center justify-between">
          <h2 className="text-base font-bold text-white">{titulo}</h2>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={enviar} className="p-5 overflow-y-auto text-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
          {campos.map(c => (
            <label key={c.clave} className="block">
              <span className="block text-slate-300 font-semibold mb-1">{c.etiqueta}</span>
              {c.tipo === 'lista' ? (
                <select value={String(valores[c.clave])} onChange={e => cambiar(c.clave, e.target.value)} className={CAJA}>
                  {valores[c.clave] === '' && <option value="">—</option>}
                  {/* conserva un valor antiguo que ya no esté en la lista */}
                  {valores[c.clave] !== '' && !c.opciones?.map(String).includes(String(valores[c.clave])) && (
                    <option value={String(valores[c.clave])}>{String(valores[c.clave])}</option>
                  )}
                  {c.opciones?.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              ) : c.tipo === 'casilla' ? (
                <input type="checkbox" checked={Boolean(valores[c.clave])} onChange={e => cambiar(c.clave, e.target.checked)} className="w-4 h-4" />
              ) : (
                <input
                  type={c.tipo === 'numero' ? 'number' : c.tipo === 'fecha' ? 'date' : 'text'}
                  min={c.tipo === 'numero' ? 0 : undefined}
                  step={c.tipo === 'numero' ? '0.01' : undefined}
                  required={c.requerido}
                  value={String(valores[c.clave])}
                  onChange={e => cambiar(c.clave, e.target.value)}
                  className={CAJA}
                />
              )}
            </label>
          ))}

          <div className="sm:col-span-2 pt-3 border-t border-slate-800 flex justify-end gap-2.5">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl border border-slate-700 text-slate-300 hover:bg-slate-800 font-semibold">
              Cancelar
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold">
              Guardar cambios
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
