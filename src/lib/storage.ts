import { 
  MovimientoCajaChica, 
  FacturaProveedor, 
  VentaDiaria, 
  ProveedorMaestro, 
  AsignacionFondoCaja, 
  BalanceCajaChica,
  ConfiguracionFinanciera,
  GastoEstructural
} from '@/types';

import { 
  CAJA_CHICA_INICIAL, 
  FACTURAS_PROVEEDORES_INICIALES, 
  VENTAS_DIARIAS_INICIALES, 
  FONDOS_CAJA_CHICA_INICIAL,
  PROVEEDORES_MAESTROS_DEFAULT,
  CATEGORIAS_GASTOS_DEFAULT,
  CONFIGURACION_DEFAULT,
  GASTOS_ESTRUCTURALES_INICIALES
} from './initialData';
import { marcarPendiente } from './nube';
import { comisionesVenta, desglosarIGV, noBancarizado, esComprobanteConIGV } from './calculos';

export const CLAVES = {
  CAJA_CHICA: 'punhshi_caja_chica_clean_v2',
  PROVEEDORES: 'punhshi_facturas_proveedores_clean_v2',
  VENTAS: 'punhshi_ventas_diarias_clean_v2',
  FONDOS_CAJA: 'punhshi_fondos_caja_chica_clean_v2',
  CONFIG: 'punhshi_config_v2',
  GASTOS_ESTRUCTURALES: 'punhshi_gastos_estructurales_v2',
  MAESTRO_PROVEEDORES: 'punhshi_maestro_proveedores_v2',
  CATEGORIAS: 'punhshi_categorias_v2'
};

const isBrowser = typeof window !== 'undefined';

// Todo cambio del usuario pasa por aquí: se guarda en local y se sube al servidor
function escribir(clave: string, valor: string): void {
  localStorage.setItem(clave, valor);
  marcarPendiente('dato', clave);
}

// Lee una clave. Si el contenido está dañado, guarda una copia antes de usar el valor por defecto,
// para que el siguiente guardado no destruya lo que había.
function leer<T>(clave: string, porDefecto: T): T {
  if (!isBrowser) return porDefecto;
  const raw = localStorage.getItem(clave);
  if (!raw) {
    localStorage.setItem(clave, JSON.stringify(porDefecto));
    return porDefecto;
  }
  try {
    const valor = JSON.parse(raw);
    if (valor === null || Array.isArray(valor) !== Array.isArray(porDefecto)) throw new Error('formato');
    return valor as T;
  } catch {
    localStorage.setItem(`${clave}_danado_${Date.now()}`, raw);
    localStorage.setItem(clave, JSON.stringify(porDefecto));
    return porDefecto;
  }
}

// ==========================================
// CONFIGURACIÓN FINANCIERA (IGV, COMISIONES)
// ==========================================
export function getConfiguracion(): ConfiguracionFinanciera {
  return { ...CONFIGURACION_DEFAULT, ...leer(CLAVES.CONFIG, CONFIGURACION_DEFAULT) };
}

export function saveConfiguracion(cfg: ConfiguracionFinanciera): void {
  if (!isBrowser) return;
  escribir(CLAVES.CONFIG, JSON.stringify(cfg));
}

// ==========================================
// GASTOS ESTRUCTURALES (FIJOS Y VARIABLES)
// ==========================================
export function getGastosEstructurales(): GastoEstructural[] {
  return leer(CLAVES.GASTOS_ESTRUCTURALES, GASTOS_ESTRUCTURALES_INICIALES);
}

export function saveGastosEstructurales(data: GastoEstructural[]): void {
  if (!isBrowser) return;
  escribir(CLAVES.GASTOS_ESTRUCTURALES, JSON.stringify(data));
}

export function addGastoEstructural(item: Omit<GastoEstructural, 'id'>): GastoEstructural {
  const current = getGastosEstructurales();
  const newItem: GastoEstructural = {
    ...item,
    id: `ge-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
  };
  const updated = [newItem, ...current];
  saveGastosEstructurales(updated);
  return newItem;
}

export function deleteGastoEstructural(id: string): void {
  const current = getGastosEstructurales();
  const updated = current.filter(g => g.id !== id);
  saveGastosEstructurales(updated);
}

export function toggleGastoEstructural(id: string): void {
  const current = getGastosEstructurales();
  const updated = current.map(g => g.id === id ? { ...g, activo: !g.activo } : g);
  saveGastosEstructurales(updated);
}

// ==========================================
// CAJA CHICA (MOVIMIENTOS)
// ==========================================
export function getCajaChica(): MovimientoCajaChica[] {
  return leer(CLAVES.CAJA_CHICA, CAJA_CHICA_INICIAL);
}

export function saveCajaChica(data: MovimientoCajaChica[]): void {
  if (!isBrowser) return;
  escribir(CLAVES.CAJA_CHICA, JSON.stringify(data));
}

export function addMovimientoCajaChica(item: Omit<MovimientoCajaChica, 'id' | 'numero'>): MovimientoCajaChica {
  const current = getCajaChica();
  const nextNum = current.length > 0 ? Math.max(...current.map(c => c.numero)) + 1 : 1;
  const newItem: MovimientoCajaChica = {
    ...item,
    id: `cc-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    numero: nextNum
  };
  const updated = [newItem, ...current];
  saveCajaChica(updated);
  return newItem;
}

export function deleteMovimientoCajaChica(id: string): void {
  const current = getCajaChica();
  const updated = current.filter(c => c.id !== id);
  saveCajaChica(updated);
}

// ==========================================
// FACTURAS PROVEEDORES (CUENTAS POR PAGAR)
// ==========================================
export function getFacturasProveedores(): FacturaProveedor[] {
  return leer(CLAVES.PROVEEDORES, FACTURAS_PROVEEDORES_INICIALES);
}

export function saveFacturasProveedores(data: FacturaProveedor[]): void {
  if (!isBrowser) return;
  escribir(CLAVES.PROVEEDORES, JSON.stringify(data));
}

export function addFacturaProveedor(item: Omit<FacturaProveedor, 'id' | 'numero'>): FacturaProveedor {
  const current = getFacturasProveedores();
  const nextNum = current.length > 0 ? Math.max(...current.map(c => c.numero)) + 1 : 1;
  const newItem: FacturaProveedor = {
    ...item,
    id: `fp-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
    numero: nextNum
  };
  const updated = [newItem, ...current];
  saveFacturasProveedores(updated);
  return newItem;
}

export function deleteFacturaProveedor(id: string): void {
  const current = getFacturasProveedores();
  const updated = current.filter(p => p.id !== id);
  saveFacturasProveedores(updated);
}

// ==========================================
// VENTAS DIARIAS (CON DEDUCCIÓN DE COMISIONES)
// ==========================================
export function getVentasDiarias(): VentaDiaria[] {
  return leer(CLAVES.VENTAS, VENTAS_DIARIAS_INICIALES);
}

export function saveVentasDiarias(data: VentaDiaria[]): void {
  if (!isBrowser) return;
  escribir(CLAVES.VENTAS, JSON.stringify(data));
}

export function addOrUpdateVentaDiaria(venta: Omit<VentaDiaria, 'id' | 'totalVenta'> & { id?: string }): VentaDiaria {
  const current = getVentasDiarias();
  const cfg = getConfiguracion();
  
  const tarjetaMonto = Number(venta.tarjeta || 0);
  const efectivoMonto = Number(venta.efectivo || 0);
  const yapePlinMonto = Number(venta.yapePlin || 0);
  const rappiMonto = Number(venta.rappi || 0);
  const pedidosYaMonto = Number(venta.pedidosYa || 0);
  const didiMonto = Number(venta.didi || 0);
  const deliveryOtrosMonto = Number(venta.deliveryApps || 0);

  const deliveryTotal = (rappiMonto + pedidosYaMonto + didiMonto) > 0 
    ? (rappiMonto + pedidosYaMonto + didiMonto) 
    : deliveryOtrosMonto;

  const totalBruto = tarjetaMonto + efectivoMonto + yapePlinMonto + deliveryTotal;

  // Deducción de comisiones
  const totalComisiones = comisionesVenta(venta, cfg);
  const totalLiquido = totalBruto - totalComisiones;

  const existingIndex = current.findIndex(v => v.fecha === venta.fecha);
  if (existingIndex >= 0) {
    const updatedItem: VentaDiaria = {
      ...current[existingIndex],
      ...venta,
      deliveryApps: deliveryTotal,
      totalVenta: totalBruto,
      totalComisionesDescontadas: totalComisiones,
      totalVentaLiquida: totalLiquido
    };
    current[existingIndex] = updatedItem;
    saveVentasDiarias([...current]);
    return updatedItem;
  } else {
    const newItem: VentaDiaria = {
      ...venta,
      id: `v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      deliveryApps: deliveryTotal,
      totalVenta: totalBruto,
      totalComisionesDescontadas: totalComisiones,
      totalVentaLiquida: totalLiquido
    };
    const updated = [...current, newItem].sort((a, b) => a.fecha.localeCompare(b.fecha));
    saveVentasDiarias(updated);
    return newItem;
  }
}

export function deleteVentaDiaria(id: string): void {
  const current = getVentasDiarias();
  const updated = current.filter(v => v.id !== id);
  saveVentasDiarias(updated);
}

// ==========================================
// ASIGNACIÓN DE FONDOS CAJA CHICA (REPOSICIONES)
// ==========================================
export function getAsignacionesFondo(): AsignacionFondoCaja[] {
  return leer(CLAVES.FONDOS_CAJA, FONDOS_CAJA_CHICA_INICIAL);
}

export function saveAsignacionesFondo(data: AsignacionFondoCaja[]): void {
  if (!isBrowser) return;
  escribir(CLAVES.FONDOS_CAJA, JSON.stringify(data));
}

export function addAsignacionFondo(item: Omit<AsignacionFondoCaja, 'id' | 'totalAsignado'>): AsignacionFondoCaja {
  const current = getAsignacionesFondo();
  const total = Number(item.tarjeta || 0) + Number(item.efectivo || 0);
  const newItem: AsignacionFondoCaja = {
    ...item,
    id: `fondo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    totalAsignado: total
  };
  const updated = [newItem, ...current];
  saveAsignacionesFondo(updated);
  return newItem;
}

export function calculateBalanceCajaChica(
  cajaChica: MovimientoCajaChica[],
  fondos: AsignacionFondoCaja[],
  periodoStr?: string
): BalanceCajaChica {
  const filterDate = (fechaStr: string) => {
    if (!periodoStr) return true;
    return fechaStr.startsWith(periodoStr);
  };

  const fondosPeriodo = fondos.filter(f => filterDate(f.fecha));
  const gastosPeriodo = cajaChica.filter(c => filterDate(c.fecha));

  const sumar = (lista: number[]) => lista.reduce((a, b) => a + b, 0);
  const totalFondosAsignados = sumar(fondosPeriodo.map(f => Number(f.totalAsignado || 0)));
  const totalGastosRendidos = sumar(gastosPeriodo.map(c => Number(c.importePagado || 0)));

  // Lo que sobró (o faltó) en meses anteriores pasa a este
  const saldoAnterior = periodoStr
    ? sumar(fondos.filter(f => f.fecha.slice(0, 7) < periodoStr).map(f => Number(f.totalAsignado || 0))) -
      sumar(cajaChica.filter(c => c.fecha.slice(0, 7) < periodoStr).map(c => Number(c.importePagado || 0)))
    : 0;

  const disponible = saldoAnterior + totalFondosAsignados;
  const saldoDisponibleEnCaja = disponible - totalGastosRendidos;
  const porcentajeConsumido = disponible > 0
    ? Math.min(100, (totalGastosRendidos / disponible) * 100)
    : totalGastosRendidos > 0 ? 100 : 0;

  const estaCuadrado = saldoDisponibleEnCaja >= -0.005;
  const diferencia = Math.abs(saldoDisponibleEnCaja);

  return {
    totalFondosAsignados,
    totalGastosRendidos,
    saldoAnterior,
    saldoDisponibleEnCaja,
    porcentajeConsumido,
    estaCuadrado,
    diferencia
  };
}

// ==========================================
// MAESTROS Y CATEGORÍAS
// ==========================================
export function getMaestroProveedores(): ProveedorMaestro[] {
  return leer(CLAVES.MAESTRO_PROVEEDORES, PROVEEDORES_MAESTROS_DEFAULT);
}

export function getCategoriasGastos(): string[] {
  return leer(CLAVES.CATEGORIAS, CATEGORIAS_GASTOS_DEFAULT);
}

// ==========================================
// EDICIÓN Y ELIMINACIÓN
// ==========================================
export function updateMovimientoCajaChica(id: string, cambios: Partial<MovimientoCajaChica>): void {
  saveCajaChica(getCajaChica().map(c => {
    if (c.id !== id) return c;
    const n = { ...c, ...cambios };
    const cambiaMontos = n.importePagado !== c.importePagado || n.tasaIGVAplicada !== c.tasaIGVAplicada || n.cargosSinIGV !== c.cargosSinIGV ||
      n.esDeducibleIGV !== c.esDeducibleIGV || n.tipoComprobante !== c.tipoComprobante;
    if (cambiaMontos) {
      const conCredito = esComprobanteConIGV(n.tipoComprobante) && n.esDeducibleIGV;
      const { base, igv } = desglosarIGV(n.importePagado, n.tasaIGVAplicada ?? getConfiguracion().tasaIGVCompras, conCredito, Number(n.cargosSinIGV || 0));
      n.baseImponible = base;
      n.montoIGV = igv;
    }
    if (n.tipoComprobante !== c.tipoComprobante) n.esDeducibleRenta = undefined;
    n.alertaBancarizacion = noBancarizado(n.importePagado, n.medioPago);
    return n;
  }));
}

export function updateFacturaProveedor(id: string, cambios: Partial<FacturaProveedor>): void {
  saveFacturasProveedores(getFacturasProveedores().map(p => {
    if (p.id !== id) return p;
    const n = { ...p, ...cambios };
    const cambiaMontos = n.total !== p.total || n.tasaIGVAplicada !== p.tasaIGVAplicada || n.otros !== p.otros ||
      n.tipoDocumento !== p.tipoDocumento;
    if (cambiaMontos) {
      const { base, igv } = desglosarIGV(n.total, n.tasaIGVAplicada ?? getConfiguracion().tasaIGVCompras,
        esComprobanteConIGV(n.tipoDocumento), Number(n.otros || 0) + Number(n.exonerado || 0));
      n.valorVenta = base;
      n.igv = igv;
    }
    n.alertaBancarizacion = noBancarizado(n.total, n.medioPago);
    return n;
  }));
}

// Devuelve false si la nueva fecha ya tiene otro registro
export function updateVentaDiaria(id: string, cambios: Partial<VentaDiaria>): boolean {
  const current = getVentasDiarias();
  const previa = current.find(v => v.id === id);
  if (!previa) return false;
  const n = { ...previa, ...cambios };
  if (current.some(v => v.id !== id && v.fecha === n.fecha)) return false;

  const apps = Number(n.rappi || 0) + Number(n.pedidosYa || 0) + Number(n.didi || 0);
  n.deliveryApps = apps > 0 || previa.rappi || previa.pedidosYa || previa.didi ? apps : Number(n.deliveryApps || 0);
  n.totalVenta = Number(n.tarjeta || 0) + Number(n.efectivo || 0) + Number(n.yapePlin || 0) + n.deliveryApps;
  n.totalComisionesDescontadas = comisionesVenta(n, getConfiguracion());
  n.totalVentaLiquida = n.totalVenta - n.totalComisionesDescontadas;

  saveVentasDiarias(current.map(v => (v.id === id ? n : v)).sort((a, b) => a.fecha.localeCompare(b.fecha)));
  return true;
}

export function updateAsignacionFondo(id: string, cambios: Partial<AsignacionFondoCaja>): void {
  saveAsignacionesFondo(getAsignacionesFondo().map(f => {
    if (f.id !== id) return f;
    const n = { ...f, ...cambios };
    n.totalAsignado = Number(n.tarjeta || 0) + Number(n.efectivo || 0);
    return n;
  }));
}

export function deleteAsignacionFondo(id: string): void {
  saveAsignacionesFondo(getAsignacionesFondo().filter(f => f.id !== id));
}

export function updateGastoEstructural(id: string, cambios: Partial<GastoEstructural>): void {
  saveGastosEstructurales(getGastosEstructurales().map(g => (g.id === id ? { ...g, ...cambios } : g)));
}

export function resetToSeedData(): void {
  if (!isBrowser) return;
  escribir(CLAVES.CAJA_CHICA, JSON.stringify(CAJA_CHICA_INICIAL));
  escribir(CLAVES.PROVEEDORES, JSON.stringify(FACTURAS_PROVEEDORES_INICIALES));
  escribir(CLAVES.VENTAS, JSON.stringify(VENTAS_DIARIAS_INICIALES));
  escribir(CLAVES.FONDOS_CAJA, JSON.stringify(FONDOS_CAJA_CHICA_INICIAL));
  escribir(CLAVES.GASTOS_ESTRUCTURALES, JSON.stringify(GASTOS_ESTRUCTURALES_INICIALES));
  escribir(CLAVES.CONFIG, JSON.stringify(CONFIGURACION_DEFAULT));
  escribir(CLAVES.MAESTRO_PROVEEDORES, JSON.stringify(PROVEEDORES_MAESTROS_DEFAULT));
  escribir(CLAVES.CATEGORIAS, JSON.stringify(CATEGORIAS_GASTOS_DEFAULT));
}
