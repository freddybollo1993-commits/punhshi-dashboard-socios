'use client';

import React, { useState, useEffect } from 'react';
import { 
  Building2, 
  TrendingUp, 
  Receipt, 
  DollarSign, 
  FileSpreadsheet, 
  Camera, 
  Clock, 
  Calendar, 
  Download, 
  ShieldCheck, 
  PieChart as PieIcon,
  RotateCcw,
  Plus,
  Wallet,
  Settings,
  AlertCircle,
  Pencil,
  Trash2,
  Image as ImageIcon,
  Upload,
  X
} from 'lucide-react';

import { 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';

import { 
  EMPRESA_PUNHSHI, 
  MovimientoCajaChica, 
  FacturaProveedor, 
  VentaDiaria,
  AsignacionFondoCaja,
  ConfiguracionFinanciera,
  GastoEstructural
} from '@/types';

import { 
  getCajaChica, 
  saveCajaChica, 
  addMovimientoCajaChica, 
  getFacturasProveedores, 
  saveFacturasProveedores, 
  addFacturaProveedor, 
  getVentasDiarias, 
  addOrUpdateVentaDiaria, 
  getAsignacionesFondo,
  addAsignacionFondo,
  calculateBalanceCajaChica,
  getConfiguracion,
  getGastosEstructurales,
  getCategoriasGastos,
  updateMovimientoCajaChica,
  updateFacturaProveedor,
  updateVentaDiaria,
  updateAsignacionFondo,
  updateGastoEstructural,
  deleteMovimientoCajaChica,
  deleteFacturaProveedor,
  deleteVentaDiaria,
  deleteAsignacionFondo,
  resetToSeedData,
  CLAVES
} from '@/lib/storage';
import { conectar, alFallarSync, sincronizar, hayPendientes, EstadoNube } from '@/lib/nube';
import ValidacionView from '@/components/ValidacionView';
import { borrarFoto, borrarTodasLasFotos, leerFoto } from '@/lib/fotos';
import { descargarRespaldo, restaurarRespaldo } from '@/lib/respaldo';
import { noBancarizado, esComprobanteConIGV } from '@/lib/calculos';
import EditarRegistroModal, { CampoEdicion } from '@/components/EditarRegistroModal';

import { calculateFiscalSummary } from '@/lib/taxEngine';
import { calculateSalesProjection } from '@/lib/projectionsEngine';
import { fechaLocalHoy, ultimoDiaDelMes, nombrePeriodo, listarPeriodos } from '@/lib/fechas';
import { exportarReporteCompletoExcel } from '@/lib/excelExport';

import OCRScannerModal from '@/components/OCRScannerModal';
import VentaDiariaModal from '@/components/VentaDiariaModal';
import AsignacionFondoModal from '@/components/AsignacionFondoModal';
import ConfiguracionView from '@/components/ConfiguracionView';

const COLORS = ['#f59e0b', '#10b981', '#6366f1', '#ec4899', '#8b5cf6', '#14b8a6', '#f97316', '#06b6d4'];

type TipoRegistro = 'caja' | 'proveedor' | 'venta' | 'fondo' | 'gasto';

const TIPOS_DOC = [
  'FACTURA', 'SERVICIOS PUBLICOS', 'BOLETA', 'RECIBO POR HONORARIOS', 'LIQUIDACION DE COMPRA',
  'FORMULARIO 1683', 'PLANILLA', 'NOTA DE VENTA', 'NOTA DE CREDITO', 'GUIA', 'RECIBO', 'OTRO'
];
const MEDIOS_PAGO = ['TRANSFERENCIA', 'TARJETA', 'YAPE_PLIN', 'CHEQUE', 'EFECTIVO'];

const campo = (
  clave: string,
  etiqueta: string,
  tipo: CampoEdicion['tipo'] = 'texto',
  opciones?: (string | number)[],
  requerido = tipo === 'fecha'
): CampoEdicion => ({ clave, etiqueta, tipo, opciones, requerido });

function camposDe(tipo: TipoRegistro): CampoEdicion[] {
  switch (tipo) {
    case 'caja': return [
      campo('fecha', 'Fecha', 'fecha'),
      campo('importePagado', 'Importe pagado (S/)', 'numero', undefined, true),
      campo('tipoComprobante', 'Tipo de comprobante', 'lista', TIPOS_DOC),
      campo('numeroComprobante', 'N° de comprobante'),
      campo('proveedor', 'Proveedor / Beneficiario'),
      campo('detalleGasto', 'Detalle del gasto'),
      campo('tipoGasto', 'Tipo de gasto', 'lista', getCategoriasGastos()),
      campo('medioPago', 'Medio de pago', 'lista', MEDIOS_PAGO),
      campo('tasaIGVAplicada', 'Tasa de IGV (%)', 'lista', [18, 10.5, 10, 0]),
      campo('cargosSinIGV', 'Cargos sin IGV (S/)', 'numero'),
      campo('esDeducibleIGV', 'Deduce IGV', 'casilla'),
      campo('observaciones', 'Observaciones')
    ];
    case 'proveedor': return [
      campo('fecha', 'Fecha', 'fecha'),
      campo('total', 'Total (S/)', 'numero', undefined, true),
      campo('tipoDocumento', 'Tipo de documento', 'lista', TIPOS_DOC),
      campo('numeroDocumento', 'N° de documento'),
      campo('ruc', 'RUC'),
      campo('razonSocial', 'Razón social'),
      campo('conceptoGasto', 'Concepto'),
      campo('tipoGastos', 'Tipo de gasto', 'lista', getCategoriasGastos()),
      campo('tasaIGVAplicada', 'Tasa de IGV (%)', 'lista', [18, 10.5, 10, 0]),
      campo('otros', 'Cargos sin IGV (S/)', 'numero'),
      campo('medioPago', 'Medio de pago', 'lista', MEDIOS_PAGO),
      campo('estatusPago', 'Estado de pago', 'lista', ['PENDIENTE', 'PAGADO', 'PARCIAL', 'ANULADO']),
      campo('banco', 'Banco'),
      campo('operacionPago', 'N° de operación')
    ];
    case 'venta': return [
      campo('fecha', 'Fecha', 'fecha'),
      campo('tarjeta', 'Tarjeta POS', 'numero'),
      campo('efectivo', 'Efectivo', 'numero'),
      campo('yapePlin', 'Yape / Plin', 'numero'),
      campo('rappi', 'Rappi', 'numero'),
      campo('pedidosYa', 'PedidosYa', 'numero'),
      campo('didi', 'DiDi Food', 'numero'),
      campo('ventaDeclaradaFactura', 'Declarado con factura', 'numero'),
      campo('ventaDeclaradaBoleta', 'Declarado con boleta', 'numero'),
      campo('observaciones', 'Observaciones')
    ];
    case 'fondo': return [
      campo('fecha', 'Fecha', 'fecha'),
      campo('tarjeta', 'Por tarjeta / transferencia', 'numero'),
      campo('efectivo', 'En efectivo', 'numero'),
      campo('motivo', 'Motivo'),
      campo('responsable', 'Responsable')
    ];
    case 'gasto': return [
      campo('nombre', 'Nombre / Concepto', 'texto', undefined, true),
      campo('monto', 'Monto (S/)', 'numero', undefined, true),
      campo('tipo', 'Naturaleza', 'lista', ['FIJO', 'VARIABLE']),
      campo('frecuencia', 'Frecuencia', 'lista', ['MENSUAL', 'QUINCENAL', 'ANUAL', 'UNICO']),
      campo('fecha', 'Fecha (para gasto único)', 'fecha', undefined, false),
      campo('diaVencimiento', 'Día de pago', 'numero'),
      campo('esDeducibleIGV', 'Tiene factura (deduce IGV)', 'casilla'),
      campo('observaciones', 'Observaciones')
    ];
  }
}

const TITULOS: Record<TipoRegistro, string> = {
  caja: 'Editar gasto de caja chica',
  proveedor: 'Editar factura de proveedor',
  venta: 'Editar venta del día',
  fondo: 'Editar asignación de fondo',
  gasto: 'Editar gasto fijo / variable'
};

function Acciones({ oculto, onEditar, onEliminar }: { oculto: boolean; onEditar: () => void; onEliminar: () => void }) {
  if (oculto) return null;
  return (
    <div className="flex justify-end gap-1">
      <button type="button" onClick={onEditar} title="Editar" aria-label="Editar" className="p-1 text-slate-500 hover:text-amber-400">
        <Pencil className="w-3.5 h-3.5" />
      </button>
      <button type="button" onClick={onEliminar} title="Eliminar" aria-label="Eliminar" className="p-1 text-slate-500 hover:text-rose-400">
        <Trash2 className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}

type TabType = 'DASHBOARD' | 'VALIDACION' | 'CAJA_CHICA' | 'PROVEEDORES' | 'VENTAS' | 'REPORTES' | 'CONFIGURACION';

export default function DashboardSociosPage() {
  const [mounted, setMounted] = useState(false);
  const [nube, setNube] = useState<EstadoNube | null>(null);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [errorSync, setErrorSync] = useState<string | null>(null);
  const [cajaChica, setCajaChica] = useState<MovimientoCajaChica[]>([]);
  const [proveedores, setProveedores] = useState<FacturaProveedor[]>([]);
  const [ventas, setVentas] = useState<VentaDiaria[]>([]);
  const [fondosCaja, setFondosCaja] = useState<AsignacionFondoCaja[]>([]);
  const [config, setConfig] = useState<ConfiguracionFinanciera>(getConfiguracion());
  const [gastosEstructurales, setGastosEstructurales] = useState<GastoEstructural[]>([]);
  
  // Tab activo
  const [activeTab, setActiveTab] = useState<TabType>('DASHBOARD');
  
  // Modales
  const [isOCRModalOpen, setIsOCRModalOpen] = useState(false);
  const [isVentaModalOpen, setIsVentaModalOpen] = useState(false);
  const [isFondoModalOpen, setIsFondoModalOpen] = useState(false);
  
  const [editando, setEditando] = useState<{ tipo: TipoRegistro; registro: { id: string } } | null>(null);
  const [fotoVisible, setFotoVisible] = useState<string | null>(null);

  // Filtros
  const [periodoSeleccionado, setPeriodoSeleccionado] = useState(() => fechaLocalHoy().slice(0, 7));
  const [fechaInicioReporte, setFechaInicioReporte] = useState(() => `${fechaLocalHoy().slice(0, 7)}-01`);
  const [fechaFinReporte, setFechaFinReporte] = useState(() => ultimoDiaDelMes(fechaLocalHoy().slice(0, 7)));
  const [filtroCategoriaCaja, setFiltroCategoriaCaja] = useState('TODAS');
  const [filtroTipoDocCaja, setFiltroTipoDocCaja] = useState('TODOS');
  const [busquedaCaja, setBusquedaCaja] = useState('');

  // Carga inicial: primero los datos compartidos, luego la copia local
  useEffect(() => {
    alFallarSync(setErrorSync);
    conectar(Object.values(CLAVES)).then(estado => {
      setNube(estado);
      setCajaChica(getCajaChica());
      setProveedores(getFacturasProveedores());
      setVentas(getVentasDiarias());
      setFondosCaja(getAsignacionesFondo());
      setConfig(getConfiguracion());
      setGastosEstructurales(getGastosEstructurales());
      setMounted(true);
    }).catch(err => setErrorCarga(err instanceof Error ? err.message : 'Error de conexión'));

    const antesDeSalir = (e: BeforeUnloadEvent) => { if (hayPendientes()) e.preventDefault(); };
    window.addEventListener('beforeunload', antesDeSalir);
    return () => window.removeEventListener('beforeunload', antesDeSalir);
  }, []);

  if (!mounted) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm">
        <p>{errorCarga ? `No se pudieron cargar los datos. ${errorCarga}` : 'Cargando datos…'}</p>
        {errorCarga && (
          <button type="button" onClick={() => window.location.reload()} className="px-4 py-2 bg-amber-500 text-slate-950 font-bold rounded-lg">
            Reintentar
          </button>
        )}
      </div>
    );
  }

  // Sin servidor (npm run dev) se trabaja en local como administrador
  const esAdmin = !nube || nube.sesion.rol === 'ADMIN';

  const salir = async () => {
    if (hayPendientes() && !confirm('Hay cambios sin subir al servidor y se perderán. ¿Salir de todos modos?')) return;
    Object.keys(localStorage).filter(k => k.startsWith('punhshi_')).forEach(k => localStorage.removeItem(k));
    await borrarTodasLasFotos(false).catch(() => {});
    await fetch('/api/logout', { method: 'POST', redirect: 'manual' }).catch(() => {});
    window.location.href = '/login';
  };

  // Cálculos dinámicos con tasas configurables y gastos estructurales
  const resumenFiscal = calculateFiscalSummary(
    cajaChica, 
    proveedores, 
    ventas, 
    periodoSeleccionado, 
    config, 
    gastosEstructurales
  );
  const proyeccion = calculateSalesProjection(ventas, periodoSeleccionado, 45000);
  const tasaRentaPct = config.tasaPagoCuentaRenta ?? 1.0;
  const balanceCaja = calculateBalanceCajaChica(cajaChica, fondosCaja, periodoSeleccionado);

  // Handlers para guardar nuevos registros
  const handleSaveCajaChica = (item: Omit<MovimientoCajaChica, 'id' | 'numero'>) => {
    addMovimientoCajaChica(item);
    setCajaChica(getCajaChica());
  };

  const handleSaveProveedor = (item: Omit<FacturaProveedor, 'id' | 'numero'>) => {
    addFacturaProveedor(item);
    setProveedores(getFacturasProveedores());
  };

  const handleSaveVenta = (item: Omit<VentaDiaria, 'id' | 'totalVenta'>) => {
    addOrUpdateVentaDiaria(item);
    setVentas(getVentasDiarias());
  };

  const handleSaveFondo = (item: Omit<AsignacionFondoCaja, 'id' | 'totalAsignado'>) => {
    addAsignacionFondo(item);
    setFondosCaja(getAsignacionesFondo());
  };

  const handleLimpiarTodo = () => {
    if (!confirm('Se borrarán TODOS los datos: ventas, caja chica, fondos, facturas, gastos fijos, fotos y configuración. No se puede deshacer (descarga antes un respaldo desde Exportación Excel). ¿Continuar?')) {
      return;
    }
    resetToSeedData();
    borrarTodasLasFotos().catch(err => console.error('No se pudieron borrar las fotos:', err));
    setConfig(getConfiguracion());
    setCajaChica([]);
    setProveedores([]);
    setVentas([]);
    setFondosCaja([]);
    setGastosEstructurales([]);
  };

  const recargar = () => {
    setCajaChica(getCajaChica());
    setProveedores(getFacturasProveedores());
    setVentas(getVentasDiarias());
    setFondosCaja(getAsignacionesFondo());
    setGastosEstructurales(getGastosEstructurales());
  };

  const eliminar = (descripcion: string, accion: () => void, fotoUrl?: string) => {
    if (!confirm(`¿Eliminar ${descripcion}? No se puede deshacer.`)) return;
    accion();
    borrarFoto(fotoUrl).catch(err => console.error('No se pudo borrar la foto:', err));
    recargar();
  };

  const guardarEdicion = (cambios: Record<string, unknown>): string | void => {
    if (!editando) return;
    const { id } = editando.registro;
    if (editando.tipo === 'caja') updateMovimientoCajaChica(id, cambios);
    else if (editando.tipo === 'proveedor') updateFacturaProveedor(id, cambios);
    else if (editando.tipo === 'fondo') updateAsignacionFondo(id, cambios);
    else if (editando.tipo === 'gasto') updateGastoEstructural(id, cambios);
    else if (!updateVentaDiaria(id, cambios)) return 'Ya hay otra venta registrada en esa fecha.';
    recargar();
  };

  const verFoto = async (ref: string) => {
    const foto = await leerFoto(ref).catch(() => undefined);
    if (foto) setFotoVisible(foto);
    else alert('La foto ya no está disponible.');
  };

  const handleRestaurar = async (archivo: File) => {
    if (!confirm('Los datos actuales se reemplazarán por los del respaldo. ¿Continuar?')) return;
    try {
      await restaurarRespaldo(await archivo.text());
      window.location.reload();
    } catch (err) {
      alert(`No se pudo restaurar: ${err instanceof Error ? err.message : 'archivo no válido'}`);
    }
  };

  const exportarExcel = (desde?: string, hasta?: string) => {
    const enRango = <T extends { fecha: string }>(lista: T[]) => lista.filter(r =>
      desde && hasta ? r.fecha >= desde && r.fecha <= hasta : r.fecha.startsWith(periodoSeleccionado));
    const caja = enRango(cajaChica);
    const prov = enRango(proveedores);
    const vts = enRango(ventas);
    const esRango = Boolean(desde && hasta);
    exportarReporteCompletoExcel(
      caja,
      prov,
      vts,
      esRango
        ? calculateFiscalSummary(caja, prov, vts, { desde: desde!, hasta: hasta! }, config, gastosEstructurales)
        : resumenFiscal,
      esRango ? null : proyeccion,
      config,
      gastosEstructurales,
      esRango ? `Reporte_PUNHSHI_SAC_${desde}_al_${hasta}.xlsx` : `Reporte_PUNHSHI_SAC_${periodoSeleccionado}.xlsx`,
      esRango ? `${desde} al ${hasta}` : nombrePeriodo(periodoSeleccionado)
    );
  };

  // Toggle estado envío en caja chica
  const handleToggleEnvioDoc = (id: string) => {
    const updated = cajaChica.map(c => {
      if (c.id === id) {
        return {
          ...c,
          envioDocumento: (c.envioDocumento === 'PENDIENTE' ? 'ENVIADO' : 'PENDIENTE') as 'PENDIENTE' | 'ENVIADO'
        };
      }
      return c;
    });
    saveCajaChica(updated);
    setCajaChica(updated);
  };

  // Toggle estado pago proveedor
  const handleTogglePagoProveedor = (id: string) => {
    const updated = proveedores.map(p => {
      if (p.id === id) {
        const nuevoEstado = p.estatusPago === 'PENDIENTE' ? 'PAGADO' : 'PENDIENTE';
        return {
          ...p,
          estatusPago: nuevoEstado as 'PENDIENTE' | 'PAGADO',
          fechaPago: nuevoEstado === 'PAGADO' ? fechaLocalHoy() : undefined
        };
      }
      return p;
    });
    saveFacturasProveedores(updated);
    setProveedores(updated);
  };

  // Datos para gráficos de ventas y proyección
  const chartVentasData = ventas
    .filter(v => v.fecha.startsWith(periodoSeleccionado))
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
    .map(v => ({
      dia: v.fecha.slice(8, 10),
      fecha: v.fecha,
      totalVenta: v.totalVenta,
      tarjeta: v.tarjeta,
      efectivo: v.efectivo,
      declarada: (v.ventaDeclaradaFactura || 0) + (v.ventaDeclaradaBoleta || 0)
    }));

  // Agrupar gastos por categoría
  const gastosPorCategoriaMap: Record<string, number> = {};
  cajaChica
    .filter(c => c.fecha.startsWith(periodoSeleccionado))
    .forEach(c => {
      const cat = c.tipoGasto || 'Otros';
      gastosPorCategoriaMap[cat] = (gastosPorCategoriaMap[cat] || 0) + Number(c.importePagado || 0);
    });

  const chartCategoriasData = Object.entries(gastosPorCategoriaMap)
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 6);

  // Filtrado de caja chica para tabla
  const cajaChicaFiltrada = cajaChica.filter(c => {
    const matchPeriodo = c.fecha.startsWith(periodoSeleccionado);
    const matchCat = filtroCategoriaCaja === 'TODAS' || c.tipoGasto === filtroCategoriaCaja;
    const matchTipo = filtroTipoDocCaja === 'TODOS' || c.tipoComprobante === filtroTipoDocCaja;
    const matchText = !busquedaCaja || 
      c.proveedor.toLowerCase().includes(busquedaCaja.toLowerCase()) || 
      c.detalleGasto.toLowerCase().includes(busquedaCaja.toLowerCase()) ||
      c.numeroComprobante.toLowerCase().includes(busquedaCaja.toLowerCase());
    return matchPeriodo && matchCat && matchTipo && matchText;
  });

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      
      {/* TOP EXECUTIVE BAR */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          
          {/* Logo & Company info */}
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-amber-500 to-amber-300 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-amber-500/20">
              <Building2 className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base font-extrabold text-white tracking-tight">
                  {EMPRESA_PUNHSHI.razonSocial}
                </h1>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-400 font-bold border border-amber-500/20">
                  RUC {EMPRESA_PUNHSHI.ruc}
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Dashboard Ejecutivo del Socio • SHIMAYA
              </p>
              {nube && (
                <p className="text-xs text-slate-300">
                  {nube.sesion.nombre} ({esAdmin ? 'Administrador' : 'Socio'}) •{' '}
                  <button type="button" onClick={salir} className="text-amber-400 hover:underline">Salir</button>
                </p>
              )}
            </div>
          </div>

          {/* Quick Period Selector & Primary Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1.5 bg-slate-800/80 px-2.5 py-1.5 rounded-xl border border-slate-700 text-xs">
              <Calendar className="w-3.5 h-3.5 text-amber-400" />
              <select
                value={periodoSeleccionado}
                onChange={(e) => setPeriodoSeleccionado(e.target.value)}
                className="bg-transparent text-slate-200 font-bold focus:outline-none cursor-pointer"
              >
                {listarPeriodos([...ventas, ...cajaChica, ...proveedores, ...fondosCaja].map(r => r.fecha)).map(p => (
                  <option key={p} value={p} className="bg-slate-900">{nombrePeriodo(p)}</option>
                ))}
              </select>
            </div>

            {esAdmin && (
            <button
              onClick={() => setIsFondoModalOpen(true)}
              className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold text-xs rounded-xl border border-amber-500/30 flex items-center gap-1.5 transition active:scale-95"
            >
              <Wallet className="w-4 h-4" />
              <span>Asignar Fondo Caja</span>
            </button>
            )}

            {esAdmin && (
            <button
              onClick={() => setIsOCRModalOpen(true)}
              className="px-3.5 py-2 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-bold text-xs rounded-xl shadow-lg shadow-amber-500/20 flex items-center gap-1.5 transition active:scale-95"
            >
              <Camera className="w-4 h-4" />
              <span>Foto Factura OCR / Manual</span>
            </button>
            )}

            {esAdmin && (
            <button
              onClick={() => setIsVentaModalOpen(true)}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl shadow-lg shadow-emerald-600/20 flex items-center gap-1.5 transition active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Registrar Venta Diaria</span>
            </button>
            )}

            <button
              onClick={() => exportarExcel()}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white rounded-xl border border-slate-700 transition"
              title="Descargar Excel del período seleccionado"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            </button>
          </div>

        </div>

        {/* Navigation Tabs */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex overflow-x-auto gap-2 border-t border-slate-800/60 pt-1 pb-1 scrollbar-none">
          {[
            { id: 'DASHBOARD', label: '📱 Dashboard del Socio', icon: TrendingUp },
            { id: 'VALIDACION', label: '✅ Validación', icon: ShieldCheck },
            { id: 'CAJA_CHICA', label: '💵 Control Caja Chica', icon: Receipt },
            { id: 'PROVEEDORES', label: '🏢 Proveedores (CxP)', icon: Building2 },
            { id: 'VENTAS', label: '📈 Ventas & Proyección', icon: DollarSign },
            { id: 'REPORTES', label: '📑 Exportación Excel', icon: FileSpreadsheet },
            { id: 'CONFIGURACION', label: '⚙️ Configuración & Gastos Fijos', icon: Settings }
          ].filter(tab => (tab.id !== 'CONFIGURACION' || esAdmin) && (tab.id !== 'VALIDACION' || nube)).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as TabType)}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center gap-2 whitespace-nowrap transition ${
                  active
                    ? 'bg-amber-500/10 text-amber-400 border border-amber-500/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-amber-400' : 'text-slate-400'}`} />
                {tab.label}
              </button>
            );
          })}
        </div>
      </header>

      {errorSync && (
        <div role="alert" className="bg-rose-950 border-b border-rose-800 text-rose-200 text-xs text-center py-2 px-4">
          {errorSync}{' '}
          <button type="button" onClick={() => sincronizar()} className="underline font-bold">Reintentar</button>
        </div>
      )}

      {/* MAIN CONTAINER */}
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 flex-1">
        
        {/* ======================================================== */}
        {/* TAB 1: EXECUTIVE SOCIO DASHBOARD                         */}
        {/* ======================================================== */}
        {activeTab === 'DASHBOARD' && (
          <div className="space-y-6">
            
            {/* Top 4 Primary KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              
              {/* Card 1: Ventas Líquidas Netas */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 relative overflow-hidden group hover:border-slate-700 transition shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Ventas Líquidas Netas
                  </span>
                  <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400">
                    <DollarSign className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-white tracking-tight">
                  S/ {resumenFiscal.totalVentasLiquidas.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className="mt-2 text-xs flex items-center justify-between text-slate-400">
                  <span>Bruta: S/ {resumenFiscal.totalVentasReales.toFixed(2)}</span>
                  <span className="text-rose-400 font-medium">Comis: -S/ {resumenFiscal.totalComisionesDescontadas.toFixed(2)}</span>
                </div>
              </div>

              {/* Card 2: Proyección Cierre de Mes */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 relative overflow-hidden group hover:border-slate-700 transition shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Proyección Cierre de Mes
                  </span>
                  <div className="p-2 rounded-xl bg-amber-500/10 text-amber-400">
                    <TrendingUp className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-amber-400 tracking-tight">
                  S/ {proyeccion.ventaProyectadaCierre.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className="mt-2 text-xs flex items-center justify-between text-slate-400">
                  <span>Ponderado Fin de Semana</span>
                  <span className="font-bold text-slate-200">
                    {(proyeccion.cumplimientoMetaPct ?? 0).toFixed(0)}% de Meta
                  </span>
                </div>
              </div>

              {/* Card 3: Utilidad Neta Real */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 relative overflow-hidden group hover:border-slate-700 transition shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Utilidad antes de Impuestos
                  </span>
                  <div className="p-2 rounded-xl bg-blue-500/10 text-blue-400">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                </div>
                <div className={`text-2xl font-black tracking-tight ${
                  resumenFiscal.utilidadNetaFinal >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}>
                  S/ {resumenFiscal.utilidadNetaFinal.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className="mt-2 text-xs flex items-center justify-between text-slate-400">
                  <span>Fijos/Var: S/ {resumenFiscal.totalGastosEstructurales.toFixed(2)}</span>
                  <span className="font-bold text-slate-200">
                    {resumenFiscal.margenOperativoReal.toFixed(1)}% margen
                  </span>
                </div>
              </div>

              {/* Card 4: Semáforo Fiscal SUNAT */}
              <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 relative overflow-hidden group hover:border-slate-700 transition shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                    Liquidación SUNAT (RMT)
                  </span>
                  <div className="p-2 rounded-xl bg-purple-500/10 text-purple-400">
                    <Receipt className="w-4 h-4" />
                  </div>
                </div>
                <div className="text-2xl font-black text-purple-300 tracking-tight">
                  S/ {resumenFiscal.totalImpuestosEstimados.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div className="mt-2 text-xs flex items-center justify-between text-slate-400">
                  <span>IGV ({resumenFiscal.tasaIGVVentasAplicada}%): <strong className="text-slate-200">S/ {resumenFiscal.igvEstimadoAPagar.toFixed(2)}</strong></span>
                  <span>Renta ({tasaRentaPct}%): <strong className="text-slate-200">S/ {resumenFiscal.pagoCuentaRentaEstimado.toFixed(2)}</strong></span>
                </div>
              </div>

            </div>

            {/* Conciliación & Doble Validación de Caja Chica */}
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-3">
                  <div className="p-2.5 rounded-xl bg-amber-500/10 text-amber-400 border border-amber-500/20">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      Doble Validación y Conciliación de Caja Chica (Gastos Menores)
                      <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                        balanceCaja.estaCuadrado 
                          ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                          : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                      }`}>
                        {balanceCaja.estaCuadrado ? '✓ Caja Cuadrada' : '⚠️ Exceso de Gastos'}
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400">
                      Comparativa entre dinero destinado a gastos menores vs comprobantes rendidos de PUNHSHI S.A.C.
                    </p>
                  </div>
                </div>

                {esAdmin && (
                <button
                  onClick={() => setIsFondoModalOpen(true)}
                  className="px-3 py-1.5 bg-slate-800 hover:bg-slate-700 text-amber-400 font-semibold rounded-lg text-xs flex items-center gap-1.5 border border-slate-700 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Registrar Nueva Asignación
                </button>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-slate-950/60 p-4 rounded-xl border border-slate-800 text-xs">
                <div>
                  <span className="text-slate-400 block mb-0.5">Total Fondos Destinados:</span>
                  <span className="text-lg font-black text-amber-300">
                    S/ {balanceCaja.totalFondosAsignados.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-slate-500 block mt-0.5">Saldo anterior: S/ {balanceCaja.saldoAnterior.toFixed(2)}</span>
                </div>

                <div>
                  <span className="text-slate-400 block mb-0.5">Total Gastos Rendidos (Comprobantes):</span>
                  <span className="text-lg font-black text-rose-400">
                    S/ {balanceCaja.totalGastosRendidos.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-slate-500 block mt-0.5">{cajaChica.filter(c => c.fecha.startsWith(periodoSeleccionado)).length} comprobantes registrados</span>
                </div>

                <div>
                  <span className="text-slate-400 block mb-0.5">Saldo Restante en Caja (Efectivo disponible):</span>
                  <span className={`text-lg font-black ${balanceCaja.estaCuadrado ? 'text-emerald-400' : 'text-rose-400'}`}>
                    S/ {balanceCaja.saldoDisponibleEnCaja.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-slate-500 block mt-0.5">
                    {balanceCaja.estaCuadrado ? 'Dinero físico que debe estar en caja' : 'Diferencia por justificar'}
                  </span>
                </div>
              </div>

              {/* Progress bar of Petty Cash Consumption */}
              <div className="mt-4 space-y-1.5">
                <div className="flex justify-between text-xs">
                  <span className="text-slate-400">Consumo del fondo de caja chica:</span>
                  <span className="font-bold text-slate-200">{balanceCaja.porcentajeConsumido.toFixed(1)}% rendido</span>
                </div>
                <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div 
                    className={`h-full rounded-full transition-all duration-500 ${
                      balanceCaja.porcentajeConsumido > 95 ? 'bg-rose-500' : 'bg-amber-500'
                    }`}
                    style={{ width: `${Math.min(100, balanceCaja.porcentajeConsumido)}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Middle Section: Chart & Fiscal Balance Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Sales Chart (8 Cols) */}
              <div className="lg:col-span-8 bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <TrendingUp className="w-4 h-4 text-amber-400" />
                      Evolución Diaria de Ventas y Medios de Pago
                    </h3>
                    <p className="text-xs text-slate-400">
                      Comparativa entre Tarjetas POS (Niubiz) y Efectivo en caja
                    </p>
                  </div>
                  <div className="text-xs text-slate-400 flex items-center gap-3">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-amber-500"></span> Tarjeta
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span> Efectivo
                    </span>
                  </div>
                </div>

                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartVentasData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="dia" stroke="#94a3b8" tick={{ fontSize: 11 }} />
                      <YAxis stroke="#94a3b8" tick={{ fontSize: 11 }} />
                      <Tooltip 
                        contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', borderRadius: '0.75rem', fontSize: '12px' }}
                        formatter={(val) => [`S/ ${Number(val || 0).toFixed(2)}`, '']}
                      />
                      <Bar dataKey="tarjeta" stackId="a" fill="#f59e0b" name="Tarjeta Niubiz" radius={[0, 0, 0, 0]} />
                      <Bar dataKey="efectivo" stackId="a" fill="#10b981" name="Efectivo" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Fiscal SUNAT Thermometer: Doble Escudo Fiscal (4 Cols) */}
              <div className="lg:col-span-4 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-emerald-400" />
                      Semáforo de Salud Fiscal SUNAT
                    </h3>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 font-mono border border-purple-500/20">
                      RMT (PUNHSHI S.A.C.)
                    </span>
                  </div>
                  <p className="text-xs text-slate-400 mb-4">
                    Auditoría del Doble Escudo: IGV Mensual vs Renta Anual
                  </p>

                  <div className="space-y-3 text-xs">
                    
                    {/* Bloque 1: Escudo Mensual de IGV */}
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5">
                      <div className="text-[11px] font-bold text-amber-400 uppercase tracking-wider flex justify-between">
                        <span>1. Liquidación Mensual de IGV</span>
                        <span>PDT 621</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-300">
                        <span>Débito Fiscal Ventas ({resumenFiscal.tasaIGVVentasAplicada}%):</span>
                        <span className="font-bold text-rose-400">
                          S/ {resumenFiscal.igvDebitoFiscal.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-slate-300">
                        <span>Crédito Fiscal Compras ({config.tasaIGVCompras ?? 18}%):</span>
                        <span className="font-bold text-emerald-400">
                          -S/ {resumenFiscal.totalCreditoFiscalIGV.toFixed(2)}
                        </span>
                      </div>
                      <div className="pt-1.5 border-t border-slate-800/80 flex justify-between items-center font-bold">
                        <span className="text-slate-200">
                          {resumenFiscal.igvEstimadoAPagar > 0 ? 'IGV a Pagar en Mes:' : 'Saldo a Favor Acumulado:'}
                        </span>
                        <span className={resumenFiscal.igvEstimadoAPagar > 0 ? 'text-rose-400' : 'text-emerald-400'}>
                          S/ {(resumenFiscal.igvEstimadoAPagar > 0 ? resumenFiscal.igvEstimadoAPagar : resumenFiscal.saldoAFavorIGV).toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {/* Bloque 2: Escudo Anual de Renta */}
                    <div className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 space-y-1.5">
                      <div className="text-[11px] font-bold text-purple-400 uppercase tracking-wider flex justify-between">
                        <span>2. Impuesto a la Renta (RMT)</span>
                        <span>{tasaRentaPct}% pago a cta.</span>
                      </div>
                      <div className="flex justify-between items-center text-slate-300">
                        <span>Pago a Cuenta Mensual ({tasaRentaPct}%):</span>
                        <span className="font-bold text-purple-300">
                          S/ {resumenFiscal.pagoCuentaRentaEstimado.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-slate-300">
                        <span>Boletas RUS Deducibles (tope 6%):</span>
                        <span className="font-bold text-slate-200">
                          S/ {resumenFiscal.boletasRUSDeduciblesRenta.toFixed(2)} <span className="text-[10px] text-slate-500 font-normal">/ max S/ {resumenFiscal.topeDeduccionBoletasRUS.toFixed(0)}</span>
                        </span>
                      </div>
                      <div className="flex justify-between items-center text-slate-300">
                        <span>Provisión Renta Anual Sugerida:</span>
                        <span className="font-bold text-amber-300">
                          S/ {resumenFiscal.provisionMensualRentaAnual.toFixed(2)} / mes
                        </span>
                      </div>
                    </div>

                    {/* Ratio Global de Escudo */}
                    <div className="p-2.5 rounded-xl bg-slate-950/40 border border-slate-800 flex justify-between items-center">
                      <span className="text-slate-400 font-medium">Cobertura de Facturas s/ Ventas:</span>
                      <span className={`font-bold ${
                        resumenFiscal.ratioEscudoFiscal >= 70 ? 'text-emerald-400' : 'text-amber-400'
                      }`}>
                        {resumenFiscal.ratioEscudoFiscal.toFixed(1)}%
                      </span>
                    </div>

                  </div>
                </div>

                {/* Alerta de Costo Oculto de la Informalidad & Bancarización */}
                <div className="mt-4 pt-3 border-t border-slate-800 space-y-2 text-[11px]">
                  {resumenFiscal.comprasNoBancarizadasAlerta > 0 && (
                    <div className="bg-rose-950/60 border border-rose-800 text-rose-200 p-2.5 rounded-lg flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 mt-0.5 shrink-0" />
                      <div>
                        <strong>Alerta Bancarización (Ley 28194):</strong> Compras por <strong>S/ {resumenFiscal.comprasNoBancarizadasAlerta.toFixed(2)}</strong> (&ge; S/ 2,000 en efectivo) arriesgan reparo tributario.
                      </div>
                    </div>
                  )}

                  {resumenFiscal.costoOcultoInformalidad > 0 ? (
                    <div className="bg-amber-950/40 border border-amber-800 text-amber-200 p-2.5 rounded-lg flex items-start gap-1.5">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                      <div>
                        <strong>Costo Oculto de Compras sin Factura:</strong> La informalidad de <strong>S/ {resumenFiscal.gastosNoDeduciblesReparos.toFixed(2)}</strong> le costará a PUNHSHI S.A.C. <strong>S/ {resumenFiscal.costoOcultoInformalidad.toFixed(2)}</strong> de sobrecosto en Impuesto a la Renta (29.5%).
                      </div>
                    </div>
                  ) : (
                    <div className="text-slate-400 bg-slate-950/30 p-2.5 rounded-lg">
                      💡 <strong>Tip Tributario Gastronómico:</strong> El 100% de tus compras cuentan con factura bancarizada o boleta bajo el límite del 6% del RUS, maximizando el escudo fiscal.
                    </div>
                  )}
                </div>
              </div>

            </div>

            {/* Bottom Row: Expense Breakdown & Pending Supplier Debts */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              
              {/* Expense by Category (6 cols) */}
              <div className="lg:col-span-6 bg-slate-900/80 border border-slate-800 rounded-2xl p-5">
                <h3 className="text-sm font-bold text-white flex items-center gap-2 mb-1">
                  <PieIcon className="w-4 h-4 text-amber-400" />
                  Distribución de Gastos Operativos
                </h3>
                <p className="text-xs text-slate-400 mb-4">
                  Principales rubros de gasto registrados en PUNHSHI S.A.C.
                </p>

                <div className="space-y-2.5">
                  {chartCategoriasData.map((item, idx) => {
                    const totalGastos = Object.values(gastosPorCategoriaMap).reduce((a, b) => a + b, 0);
                    const pct = totalGastos > 0 ? (item.value / totalGastos) * 100 : 0;
                    return (
                      <div key={idx} className="space-y-1 text-xs">
                        <div className="flex justify-between items-center">
                          <span className="text-slate-300 font-medium truncate max-w-[240px]">{item.name}</span>
                          <span className="text-slate-200 font-bold">
                            S/ {item.value.toFixed(2)} ({pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden">
                          <div 
                            className="h-full rounded-full transition-all duration-500" 
                            style={{ width: `${pct}%`, backgroundColor: COLORS[idx % COLORS.length] }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Pending Accounts Payable (6 cols) */}
              <div className="lg:col-span-6 bg-slate-900/80 border border-slate-800 rounded-2xl p-5 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="text-sm font-bold text-white flex items-center gap-2">
                      <Clock className="w-4 h-4 text-rose-400" />
                      Cuentas por Pagar a Proveedores
                    </h3>
                    <button
                      onClick={() => setActiveTab('PROVEEDORES')}
                      className="text-xs text-amber-400 hover:underline"
                    >
                      Ver todas →
                    </button>
                  </div>
                  <p className="text-xs text-slate-400 mb-4">
                    Facturas comerciales pendientes de cancelación
                  </p>

                  <div className="space-y-2.5 overflow-y-auto max-h-56">
                    {proveedores
                      .filter(p => p.estatusPago === 'PENDIENTE')
                      .slice(0, 4)
                      .map((p) => (
                        <div key={p.id} className="p-3 rounded-xl bg-slate-950/60 border border-slate-800 flex items-center justify-between text-xs">
                          <div>
                            <div className="font-bold text-slate-200">{p.razonSocial}</div>
                            <div className="text-[11px] text-slate-400">{p.numeroDocumento} • {p.tipoGastos}</div>
                          </div>
                          <div className="text-right">
                            <div className="font-extrabold text-rose-400">S/ {p.total.toFixed(2)}</div>
                            <button
                              onClick={() => handleTogglePagoProveedor(p.id)}
                              hidden={!esAdmin}
                              className="text-[10px] text-emerald-400 hover:underline mt-0.5"
                            >
                              Marcar Pagado
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-800 flex justify-between items-center text-xs mt-3">
                  <span className="text-slate-400 font-semibold">Total Pendiente Proveedores:</span>
                  <span className="font-extrabold text-rose-400 text-sm">
                    S/ {proveedores
                      .filter(p => p.estatusPago === 'PENDIENTE')
                      .reduce((sum, p) => sum + Number(p.total || 0), 0)
                      .toFixed(2)}
                  </span>
                </div>
              </div>

            </div>

          </div>
        )}

        {activeTab === 'VALIDACION' && nube && (
          <ValidacionView
            nube={nube}
            periodo={periodoSeleccionado}
            cajaChica={cajaChica}
            proveedores={proveedores}
            gastosFijos={gastosEstructurales}
            onVerFoto={verFoto}
            onValidada={(v) => setNube(n => n && {
              ...n,
              validaciones: [...n.validaciones.filter(x => !(x.registro === v.registro && x.usuario === v.usuario)), v]
            })}
          />
        )}

        {/* ======================================================== */}
        {/* TAB 2: CAJA CHICA TABLE (EXACT MANUAL FORMAT)            */}
        {/* ======================================================== */}
        {activeTab === 'CAJA_CHICA' && (
          <div className="space-y-4">
            
            {/* Header & Filters */}
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/80 p-4 rounded-2xl border border-slate-800">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Receipt className="w-5 h-5 text-amber-400" />
                  Cuadro de Control de Gastos Caja Chica
                </h2>
                <p className="text-xs text-slate-400">
                  {EMPRESA_PUNHSHI.razonSocial} • RUC: {EMPRESA_PUNHSHI.ruc}
                </p>
              </div>

              {/* Filters */}
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <input
                  type="text"
                  placeholder="Buscar proveedor o detalle..."
                  value={busquedaCaja}
                  onChange={(e) => setBusquedaCaja(e.target.value)}
                  className="bg-slate-800 border border-slate-700 rounded-lg px-3 py-1.5 text-white placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />

                <select
                  value={filtroTipoDocCaja}
                  onChange={(e) => setFiltroTipoDocCaja(e.target.value)}
                  className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none"
                >
                  <option value="TODOS">Todos los Comprobantes</option>
                  <option value="FACTURA">Solo Facturas (Deducibles)</option>
                  <option value="BOLETA">Boletas</option>
                  <option value="GUIA">Guías / Movilidades</option>
                  <option value="NOTA DE VENTA">Notas de Venta</option>
                </select>

                <select
                  value={filtroCategoriaCaja}
                  onChange={(e) => setFiltroCategoriaCaja(e.target.value)}
                  className="bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-slate-200 focus:outline-none max-w-[180px]"
                >
                  <option value="TODAS">Todas las Categorías</option>
                  {Array.from(new Set(cajaChica.map(c => c.tipoGasto))).map((cat, i) => (
                    <option key={i} value={cat}>{cat}</option>
                  ))}
                </select>

                {esAdmin && (
                <button
                  onClick={() => setIsOCRModalOpen(true)}
                  className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg flex items-center gap-1.5 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Nuevo Gasto
                </button>
                )}
              </div>
            </div>

            {/* Cuadre y Conciliación de Caja Chica */}
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <span className="text-slate-400">Saldo Anterior:</span>
                  <span className="font-bold text-slate-200 ml-1.5">S/ {balanceCaja.saldoAnterior.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-slate-400">Fondos Destinados (Asignados):</span>
                  <span className="font-bold text-amber-300 ml-1.5">S/ {balanceCaja.totalFondosAsignados.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-slate-400">Total Gastos Rendidos:</span>
                  <span className="font-bold text-rose-400 ml-1.5">S/ {balanceCaja.totalGastosRendidos.toFixed(2)}</span>
                </div>
                <div>
                  <span className="text-slate-400">Saldo Restante en Caja:</span>
                  <span className={`font-extrabold ml-1.5 ${balanceCaja.estaCuadrado ? 'text-emerald-400' : 'text-rose-400'}`}>
                    S/ {balanceCaja.saldoDisponibleEnCaja.toFixed(2)}
                  </span>
                </div>
                <div>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    balanceCaja.estaCuadrado ? 'bg-emerald-500/20 text-emerald-400' : 'bg-rose-500/20 text-rose-400'
                  }`}>
                    {balanceCaja.estaCuadrado ? '✓ Caja Cuadrada' : '⚠️ Descuadre'}
                  </span>
                </div>
              </div>
              {esAdmin && (
              <button
                onClick={() => setIsFondoModalOpen(true)}
                className="text-xs text-amber-400 hover:text-amber-300 font-semibold flex items-center gap-1 hover:underline"
              >
                <Plus className="w-3.5 h-3.5" /> Asignar / Reponer Fondo
              </button>
              )}
            </div>

            {/* Asignaciones de fondo del período */}
            {fondosCaja.some(f => f.fecha.startsWith(periodoSeleccionado)) && (
              <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-3.5 text-xs space-y-1.5">
                <span className="text-slate-400 font-semibold">Asignaciones de fondo del período</span>
                {fondosCaja.filter(f => f.fecha.startsWith(periodoSeleccionado)).map(f => (
                  <div key={f.id} className="flex items-center justify-between gap-3 border-t border-slate-800/60 pt-1.5">
                    <span className="text-slate-300">{f.fecha} • {f.motivo || 'Asignación'}</span>
                    <span className="flex items-center gap-3">
                      <span className="font-bold text-amber-300">S/ {Number(f.totalAsignado).toFixed(2)}</span>
                      <Acciones
 oculto={!esAdmin}
                        onEditar={() => setEditando({ tipo: 'fondo', registro: f })}
                        onEliminar={() => eliminar(`la asignación del ${f.fecha}`, () => deleteAsignacionFondo(f.id))}
                      />
                    </span>
                  </div>
                ))}
              </div>
            )}

            {/* Table */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-3">N°</th>
                      <th className="py-3 px-3">Fecha</th>
                      <th className="py-3 px-3 text-right">Importe Pagado</th>
                      <th className="py-3 px-3">Tipo Doc</th>
                      <th className="py-3 px-3">N° Factura/Recibo</th>
                      <th className="py-3 px-3 text-center">Envío Documento</th>
                      <th className="py-3 px-3">Proveedor / Beneficiario</th>
                      <th className="py-3 px-3">Detalle del Gasto</th>
                      <th className="py-3 px-3">Tipo de Gastos</th>
                      <th className="py-3 px-3">Observaciones</th>
                      <th className="py-3 px-3 text-center">¿IGV?</th>
                      <th className="py-3 px-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {cajaChicaFiltrada.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-800/30 transition">
                        <td className="py-2.5 px-3 font-mono text-slate-400">{item.numero}</td>
                        <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">{item.fecha}</td>
                        <td className="py-2.5 px-3 text-right font-bold text-amber-300">
                          S/ {Number(item.importePagado).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                            item.tipoComprobante === 'FACTURA' 
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                              : 'bg-slate-800 text-slate-400'
                          }`}>
                            {item.tipoComprobante}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-300">{item.numeroComprobante}</td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            onClick={() => handleToggleEnvioDoc(item.id)}
                            disabled={!esAdmin}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition ${
                              item.envioDocumento === 'ENVIADO'
                                ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                                : 'bg-amber-500/20 text-amber-400 hover:bg-amber-500/30'
                            }`}
                          >
                            {item.envioDocumento}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-200">{item.proveedor}</td>
                        <td className="py-2.5 px-3 text-slate-300">{item.detalleGasto}</td>
                        <td className="py-2.5 px-3 text-slate-400">{item.tipoGasto}</td>
                        <td className="py-2.5 px-3 text-slate-400 text-[11px]">{item.observaciones || '-'}</td>
                        <td className="py-2.5 px-3 text-center">
                          {item.esDeducibleIGV && esComprobanteConIGV(item.tipoComprobante) && !noBancarizado(item.importePagado, item.medioPago) ? (
                            <span className="text-emerald-400 font-bold" title="Otorga Crédito Fiscal de IGV">✓</span>
                          ) : (
                            <span className="text-slate-600">-</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1">
                            {item.fotoUrl?.startsWith('idb:') && (
                              <button type="button" onClick={() => verFoto(item.fotoUrl!)} title="Ver foto" aria-label="Ver foto" className="p-1 text-slate-500 hover:text-emerald-400">
                                <ImageIcon className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <Acciones
 oculto={!esAdmin}
                              onEditar={() => setEditando({ tipo: 'caja', registro: item })}
                              onEliminar={() => eliminar(`el gasto N° ${item.numero} de S/ ${Number(item.importePagado).toFixed(2)}`, () => deleteMovimientoCajaChica(item.id), item.fotoUrl)}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Summary Footer */}
              <div className="p-4 bg-slate-950 border-t border-slate-800 flex flex-wrap items-center justify-between text-xs gap-4">
                <span className="text-slate-400">
                  Mostrando {cajaChicaFiltrada.length} movimientos de caja chica en este período.
                </span>
                <div className="flex items-center gap-5">
                  <div className="text-slate-400">
                    Con Factura (Crédito IGV):{' '}
                    <span className="text-emerald-400 font-bold">
                      S/ {cajaChicaFiltrada
                        .filter(c => c.esDeducibleIGV && esComprobanteConIGV(c.tipoComprobante) && !noBancarizado(c.importePagado, c.medioPago))
                        .reduce((a, b) => a + Number(b.importePagado || 0), 0)
                        .toFixed(2)}
                    </span>
                  </div>
                  <div className="text-slate-200 font-bold text-sm">
                    Total Gastado:{' '}
                    <span className="text-amber-400 font-extrabold">
                      S/ {cajaChicaFiltrada
                        .reduce((a, b) => a + Number(b.importePagado || 0), 0)
                        .toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 3: PROVEEDORES (CUENTAS POR PAGAR)                   */}
        {/* ======================================================== */}
        {activeTab === 'PROVEEDORES' && (
          <div className="space-y-4">
            
            <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/80 p-4 rounded-2xl border border-slate-800">
              <div>
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-amber-400" />
                  Reporte de Facturas por Pagar a Proveedores
                </h2>
                <p className="text-xs text-slate-400">
                  Cuentas por Pagar Comerciales de PUNHSHI S.A.C.
                </p>
              </div>

              {esAdmin && (
              <button
                onClick={() => setIsOCRModalOpen(true)}
                className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-1.5 transition"
              >
                <Plus className="w-3.5 h-3.5" /> Registrar Factura de Proveedor
              </button>
              )}
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-3">N°</th>
                      <th className="py-3 px-3">Fecha</th>
                      <th className="py-3 px-3">Documento</th>
                      <th className="py-3 px-3">RUC</th>
                      <th className="py-3 px-3">Razón Social</th>
                      <th className="py-3 px-3">Concepto</th>
                      <th className="py-3 px-3 text-right">Valor Venta</th>
                      <th className="py-3 px-3 text-right">IGV</th>
                      <th className="py-3 px-3 text-right">TOTAL</th>
                      <th className="py-3 px-3 text-center">Estatus Pago</th>
                      <th className="py-3 px-3">Banco / Operación</th>
                      <th className="py-3 px-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {proveedores.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-800/30 transition">
                        <td className="py-2.5 px-3 font-mono text-slate-400">{p.numero}</td>
                        <td className="py-2.5 px-3 text-slate-300 whitespace-nowrap">{p.fecha}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-200">{p.numeroDocumento}</td>
                        <td className="py-2.5 px-3 font-mono text-slate-400">{p.ruc}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-200">{p.razonSocial}</td>
                        <td className="py-2.5 px-3 text-slate-300">{p.conceptoGasto}</td>
                        <td className="py-2.5 px-3 text-right text-slate-300">
                          S/ {Number(p.valorVenta).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right text-emerald-400 font-semibold">
                          S/ {Number(p.igv).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-right font-extrabold text-amber-300">
                          S/ {Number(p.total).toFixed(2)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            onClick={() => handleTogglePagoProveedor(p.id)}
                            disabled={!esAdmin}
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold cursor-pointer transition ${
                              p.estatusPago === 'PAGADO'
                                ? 'bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30'
                                : 'bg-rose-500/20 text-rose-400 hover:bg-rose-500/30'
                            }`}
                          >
                            {p.estatusPago}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-slate-400 text-[11px]">
                          {p.banco} {p.operacionPago ? `• ${p.operacionPago}` : ''}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="flex items-center justify-end gap-1">
                            {p.fotoUrl?.startsWith('idb:') && (
                              <button type="button" onClick={() => verFoto(p.fotoUrl!)} title="Ver foto" aria-label="Ver foto" className="p-1 text-slate-500 hover:text-emerald-400">
                                <ImageIcon className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <Acciones
 oculto={!esAdmin}
                              onEditar={() => setEditando({ tipo: 'proveedor', registro: p })}
                              onEliminar={() => eliminar(`la factura ${p.numeroDocumento} de S/ ${Number(p.total).toFixed(2)}`, () => deleteFacturaProveedor(p.id), p.fotoUrl)}
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 4: VENTAS DIARIAS & PROYECCIÓN                       */}
        {/* ======================================================== */}
        {activeTab === 'VENTAS' && (
          <div className="space-y-6">
            
            {/* Projection Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
                <span className="text-xs font-semibold text-slate-400">Promedio Diario Lunes a Jueves</span>
                <div className="text-xl font-bold text-white mt-1">
                  S/ {proyeccion.promedioDiarioSemana.toFixed(2)}
                </div>
                <span className="text-[11px] text-slate-500">Días restantes de semana: {proyeccion.diasSemanaRestantes}</span>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
                <span className="text-xs font-semibold text-slate-400">Promedio Viernes a Domingo</span>
                <div className="text-xl font-bold text-amber-400 mt-1">
                  S/ {proyeccion.promedioDiarioFinDeSemana.toFixed(2)}
                </div>
                <span className="text-[11px] text-slate-500">Días restantes de fin de semana: {proyeccion.diasFinDeSemanaRestantes}</span>
              </div>

              <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4">
                <span className="text-xs font-semibold text-slate-400">Proyección Estimada Cierre</span>
                <div className="text-xl font-extrabold text-emerald-400 mt-1">
                  S/ {proyeccion.ventaProyectadaCierre.toFixed(2)}
                </div>
                <span className="text-[11px] text-slate-500">{(proyeccion.cumplimientoMetaPct ?? 0).toFixed(1)}% cumplimiento</span>
              </div>
            </div>

            {/* Sales Table */}
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl overflow-hidden shadow-sm">
              <div className="p-4 border-b border-slate-800 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-white">Registro Diario de Ventas en Caja</h3>
                  <p className="text-xs text-slate-400">PUNHSHI S.A.C. - Período {periodoSeleccionado}</p>
                </div>
                {esAdmin && (
                <button
                  onClick={() => setIsVentaModalOpen(true)}
                  className="px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold rounded-lg text-xs flex items-center gap-1.5 transition"
                >
                  <Plus className="w-3.5 h-3.5" /> Registrar Día
                </button>
                )}
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950 text-slate-400 font-semibold border-b border-slate-800">
                    <tr>
                      <th className="py-3 px-3">Fecha</th>
                      <th className="py-3 px-3 text-right">Tarjeta POS</th>
                      <th className="py-3 px-3 text-right">Efectivo</th>
                      <th className="py-3 px-3 text-right">Yape / Plin</th>
                      <th className="py-3 px-3 text-right">Delivery Apps</th>
                      <th className="py-3 px-3 text-right">TOTAL VENTA</th>
                      <th className="py-3 px-3 text-right">Declarado Factura</th>
                      <th className="py-3 px-3 text-right">Declarado Boleta</th>
                      <th className="py-3 px-3">Observaciones</th>
                      <th className="py-3 px-3 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {ventas.filter(v => v.fecha.startsWith(periodoSeleccionado)).length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-12 text-center text-slate-400">
                          <DollarSign className="w-10 h-10 text-slate-600 mx-auto mb-2" />
                          <p className="font-bold text-slate-300 text-sm">No hay registros de ventas para este período ({periodoSeleccionado})</p>
                          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
                            Haz clic en el botón &quot;Registrar Día&quot; para ingresar tu primer cierre de caja y calcular las proyecciones mensuales automáticas.
                          </p>
                          {esAdmin && (
                          <button
                            onClick={() => setIsVentaModalOpen(true)}
                            className="mt-3 px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-lg text-xs inline-flex items-center gap-1.5 transition"
                          >
                            <Plus className="w-4 h-4" /> Registrar Primera Venta
                          </button>
                          )}
                        </td>
                      </tr>
                    ) : (
                      ventas
                        .filter(v => v.fecha.startsWith(periodoSeleccionado))
                        .sort((a, b) => a.fecha.localeCompare(b.fecha))
                        .map((v) => (
                          <tr key={v.id} className="hover:bg-slate-800/30 transition">
                            <td className="py-2.5 px-3 font-semibold text-slate-200">{v.fecha}</td>
                            <td className="py-2.5 px-3 text-right text-amber-300 font-medium">S/ {Number(v.tarjeta).toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-right text-emerald-300 font-medium">S/ {Number(v.efectivo).toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-right text-purple-300 font-medium">S/ {Number(v.yapePlin || 0).toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-right text-blue-300 font-medium">S/ {Number(v.deliveryApps || 0).toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-right font-black text-white text-sm">S/ {Number(v.totalVenta).toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-right text-slate-400">S/ {Number(v.ventaDeclaradaFactura || 0).toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-right text-slate-400">S/ {Number(v.ventaDeclaradaBoleta || 0).toFixed(2)}</td>
                            <td className="py-2.5 px-3 text-slate-400 text-[11px]">{v.observaciones || '-'}</td>
                            <td className="py-2.5 px-3">
                              <Acciones
 oculto={!esAdmin}
                                onEditar={() => setEditando({ tipo: 'venta', registro: v })}
                                onEliminar={() => eliminar(`la venta del ${v.fecha}`, () => deleteVentaDiaria(v.id))}
                              />
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 5: REPORTES & EXPORTACIÓN EXCEL                      */}
        {/* ======================================================== */}
        {activeTab === 'REPORTES' && (
          <div className="max-w-3xl mx-auto space-y-6">
            
            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-500/10 text-emerald-400 mx-auto flex items-center justify-center border border-emerald-500/20">
                <FileSpreadsheet className="w-8 h-8" />
              </div>

              <div>
                <h2 className="text-lg font-bold text-white">Generar Reporte Excel (.xlsx)</h2>
                <p className="text-xs text-slate-400 max-w-md mx-auto">
                  Exporta un libro de Excel completo con el formato idéntico al control manual: Caja Chica, Facturas por pagar a proveedores, Registro de ventas y Resumen fiscal para el socio.
                </p>
              </div>

              <div className="bg-slate-950 p-4 rounded-xl border border-slate-800 text-xs flex flex-wrap justify-center gap-4 text-left">
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Fecha Desde:</label>
                  <input
                    type="date"
                    value={fechaInicioReporte}
                    onChange={(e) => setFechaInicioReporte(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg p-2 text-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-400 font-semibold mb-1">Fecha Hasta:</label>
                  <input
                    type="date"
                    value={fechaFinReporte}
                    onChange={(e) => setFechaFinReporte(e.target.value)}
                    className="bg-slate-900 border border-slate-700 rounded-lg p-2 text-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  onClick={() => exportarExcel(fechaInicioReporte, fechaFinReporte)}
                  className="px-6 py-3 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm rounded-xl shadow-lg shadow-emerald-500/20 inline-flex items-center gap-2 transition"
                >
                  <Download className="w-4 h-4" />
                  Descargar Excel de estas fechas (.xlsx)
                </button>
              </div>
            </div>

            <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 text-center space-y-3 text-xs">
              <h3 className="text-sm font-bold text-white">Respaldo de tus datos</h3>
              <p className="text-slate-400 max-w-md mx-auto">
                {nube ? 'Los datos se guardan en el servidor.' : 'Los datos viven solo en este navegador.'} Descarga un respaldo con frecuencia: incluye registros y fotos.
              </p>
              <div className="flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() => descargarRespaldo().catch(() => alert('No se pudo generar el respaldo.'))}
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold rounded-lg inline-flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" /> Descargar respaldo
                </button>
                {esAdmin && (
                <label className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold rounded-lg border border-slate-700 inline-flex items-center gap-1.5 cursor-pointer">
                  <Upload className="w-4 h-4" /> Restaurar respaldo
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="hidden"
                    onChange={(e) => {
                      const archivo = e.target.files?.[0];
                      e.target.value = '';
                      if (archivo) handleRestaurar(archivo);
                    }}
                  />
                </label>
                )}
              </div>
            </div>

            {/* Quick Demo Data Reset Option */}
            <div className="text-center" hidden={!esAdmin}>
              <button
                onClick={handleLimpiarTodo}
                className="text-xs text-slate-500 hover:text-slate-400 flex items-center gap-1.5 mx-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Limpiar todas las tablas y dejar en blanco
              </button>
            </div>

          </div>
        )}

        {/* ======================================================== */}
        {/* TAB 6: CONFIGURACIÓN & GASTOS FIJOS / VARIABLES          */}
        {/* ======================================================== */}
        {activeTab === 'CONFIGURACION' && (
          <ConfiguracionView
            config={config}
            gastosEstructurales={gastosEstructurales}
            onConfigUpdated={(newCfg) => setConfig(newCfg)}
            onGastosUpdated={(newGastos) => setGastosEstructurales(newGastos)}
            onLimpiarDatos={handleLimpiarTodo}
            periodo={periodoSeleccionado}
            onEditarGasto={(g) => setEditando({ tipo: 'gasto', registro: g })}
          />
        )}

      </main>

      {/* FOOTER */}
      <footer className="border-t border-slate-800/80 bg-slate-950 text-slate-500 text-xs py-4 text-center">
        <p>Sistema Financiero, Fiscal y Caja Chica • Exclusivo para <strong>PUNHSHI S.A.C.</strong> (RUC 20610207112)</p>
      </footer>

      {/* MODALS */}
      {isOCRModalOpen && (
        <OCRScannerModal
          isOpen
          onClose={() => setIsOCRModalOpen(false)}
          onSaveCajaChica={handleSaveCajaChica}
          onSaveProveedor={handleSaveProveedor}
        />
      )}

      {isVentaModalOpen && (
        <VentaDiariaModal
          isOpen
          onClose={() => setIsVentaModalOpen(false)}
          onSaveVenta={handleSaveVenta}
        />
      )}

      {isFondoModalOpen && (
        <AsignacionFondoModal
          isOpen
          onClose={() => setIsFondoModalOpen(false)}
          onSaveFondo={handleSaveFondo}
        />
      )}

      {editando && (
        <EditarRegistroModal
          titulo={TITULOS[editando.tipo]}
          campos={camposDe(editando.tipo)}
          inicial={editando.registro}
          onClose={() => setEditando(null)}
          onGuardar={guardarEdicion}
        />
      )}

      {fotoVisible && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4" onClick={() => setFotoVisible(null)}>
          <button type="button" aria-label="Cerrar foto" className="absolute top-4 right-4 p-2 text-slate-300 hover:text-white">
            <X className="w-6 h-6" />
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={fotoVisible} alt="Comprobante" className="max-h-[90vh] max-w-full object-contain rounded-lg" />
        </div>
      )}

    </div>
  );
}
