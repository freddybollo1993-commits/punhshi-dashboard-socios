import React, { useState } from 'react';
import { CheckCircle2, AlertTriangle, Image as ImageIcon } from 'lucide-react';
import { MovimientoCajaChica, FacturaProveedor, GastoEstructural } from '@/types';
import { montoEnPeriodo } from '@/lib/calculos';
import { enviarValidacion, EstadoNube, Validacion } from '@/lib/nube';

interface Props {
  nube: EstadoNube;
  periodo: string;
  cajaChica: MovimientoCajaChica[];
  proveedores: FacturaProveedor[];
  gastosFijos: GastoEstructural[];
  onValidada: (v: Validacion) => void;
  onVerFoto: (ref: string) => void;
}

interface Item {
  registro: string;
  tipo: string;
  fecha: string;
  titulo: string;
  detalle: string;
  monto: number;
  foto?: string;
  huella: string; // si el gasto cambia después de validarlo, la validación deja de valer
}

const huella = (...partes: (string | number | undefined)[]) => partes.map(p => p ?? '').join('|').slice(0, 300);

export default function ValidacionView({ nube, periodo, cajaChica, proveedores, gastosFijos, onValidada, onVerFoto }: Props) {
  const [observando, setObservando] = useState<string | null>(null);
  const [comentario, setComentario] = useState('');
  const [enviando, setEnviando] = useState(false);
  const esSocio = nube.sesion.rol === 'SOCIO';

  const items: Item[] = [
    ...cajaChica.filter(c => c.fecha.startsWith(periodo)).map(c => ({
      registro: c.id, tipo: 'Caja chica', fecha: c.fecha, titulo: c.proveedor || c.tipoComprobante,
      detalle: [c.tipoComprobante, c.numeroComprobante, c.detalleGasto].filter(Boolean).join(' • '),
      monto: Number(c.importePagado), foto: c.fotoUrl,
      huella: huella(c.fecha, Number(c.importePagado).toFixed(2), c.numeroComprobante, c.proveedor),
    })),
    ...proveedores.filter(p => p.fecha.startsWith(periodo)).map(p => ({
      registro: p.id, tipo: 'Proveedor', fecha: p.fecha, titulo: p.razonSocial,
      detalle: [p.tipoDocumento, p.numeroDocumento, p.conceptoGasto].filter(Boolean).join(' • '),
      monto: Number(p.total), foto: p.fotoUrl,
      huella: huella(p.fecha, Number(p.total).toFixed(2), p.numeroDocumento, p.razonSocial),
    })),
    ...gastosFijos.filter(g => g.activo && montoEnPeriodo(g, periodo) > 0).map(g => ({
      registro: `${g.id}:${periodo}`, tipo: g.tipo === 'FIJO' ? 'Gasto fijo' : 'Gasto variable', fecha: periodo,
      titulo: g.nombre, detalle: [g.frecuencia, g.observaciones].filter(Boolean).join(' • '),
      monto: montoEnPeriodo(g, periodo),
      huella: huella(montoEnPeriodo(g, periodo).toFixed(2), g.nombre),
    })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));

  const vigentes = (i: Item) => nube.validaciones.filter(v => v.registro === i.registro && v.huella === i.huella);
  const mia = (i: Item) => vigentes(i).find(v => v.usuario === nube.sesion.usuario);
  const pendientes = items.filter(i => (esSocio ? !mia(i) : vigentes(i).length < nube.socios.length)).length;
  const observados = items.filter(i => vigentes(i).some(v => v.estado === 'OBSERVADO')).length;

  const validar = async (i: Item, estado: Validacion['estado'], texto = '') => {
    setEnviando(true);
    try {
      onValidada(await enviarValidacion(i.registro, estado, texto, i.huella));
      setObservando(null);
      setComentario('');
    } catch {
      alert('No se pudo guardar la validación. Revisa tu conexión e inténtalo de nuevo.');
    } finally {
      setEnviando(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-slate-900/80 p-4 rounded-2xl border border-slate-800">
        <h2 className="text-base font-bold text-white">Validación de gastos</h2>
        <p className="text-xs text-slate-400">
          {items.length} gastos en el período • {pendientes} {esSocio ? 'por revisar' : 'sin la revisión de todos'} • {observados} observados
        </p>
      </div>

      {items.length === 0 && (
        <p className="text-center text-sm text-slate-400 py-10">No hay gastos registrados en este período.</p>
      )}

      {items.map(i => {
        const propia = mia(i);
        const cambiado = esSocio && !propia && nube.validaciones.some(v => v.registro === i.registro && v.usuario === nube.sesion.usuario);
        return (
          <div key={i.registro} className="bg-slate-900/80 border border-slate-800 rounded-xl p-4 text-xs space-y-2.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-bold text-slate-100 text-sm">{i.titulo}</div>
                <div className="text-slate-400">{i.tipo} • {i.fecha}</div>
                <div className="text-slate-400 break-words">{i.detalle}</div>
              </div>
              <div className="text-right shrink-0">
                <div className="font-extrabold text-amber-300 text-sm">S/ {i.monto.toFixed(2)}</div>
                {i.foto?.startsWith('idb:') && (
                  <button type="button" onClick={() => onVerFoto(i.foto!)} className="mt-1 inline-flex items-center gap-1 text-emerald-400 hover:underline">
                    <ImageIcon className="w-3.5 h-3.5" /> Ver foto
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {nube.socios.map(s => {
                const v = vigentes(i).find(x => x.usuario === s.usuario);
                return (
                  <span key={s.usuario} className={`px-2 py-0.5 rounded-full font-semibold ${
                    !v ? 'bg-slate-800 text-slate-500'
                      : v.estado === 'CONFORME' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                  }`}>
                    {s.nombre}: {!v ? 'pendiente' : v.estado === 'CONFORME' ? 'conforme' : 'observado'}
                  </span>
                );
              })}
            </div>

            {vigentes(i).filter(v => v.estado === 'OBSERVADO').map(v => (
              <p key={v.usuario} className="text-rose-300 break-words"><strong>{v.nombre}:</strong> {v.comentario}</p>
            ))}
            {cambiado && <p className="text-amber-300">Este gasto cambió después de tu revisión. Revísalo otra vez.</p>}

            {esSocio && (observando === i.registro ? (
              <form
                className="flex flex-wrap gap-2"
                onSubmit={e => { e.preventDefault(); if (comentario.trim()) validar(i, 'OBSERVADO', comentario.trim()); }}
              >
                <input
                  autoFocus
                  required
                  maxLength={500}
                  value={comentario}
                  onChange={e => setComentario(e.target.value)}
                  placeholder="¿Qué observas?"
                  className="flex-1 min-w-[180px] bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white"
                />
                <button disabled={enviando} className="px-3 py-2 rounded-lg bg-rose-500 text-white font-bold">Guardar</button>
                <button type="button" onClick={() => setObservando(null)} className="px-3 py-2 rounded-lg bg-slate-800 text-slate-300">Cancelar</button>
              </form>
            ) : (
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={enviando || propia?.estado === 'CONFORME'}
                  onClick={() => validar(i, 'CONFORME')}
                  className="px-3 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                >
                  <CheckCircle2 className="w-4 h-4" /> Conforme
                </button>
                <button
                  type="button"
                  disabled={enviando}
                  onClick={() => { setObservando(i.registro); setComentario(propia?.comentario ?? ''); }}
                  className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-rose-300 font-bold inline-flex items-center gap-1.5 border border-slate-700"
                >
                  <AlertTriangle className="w-4 h-4" /> Observar
                </button>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}
