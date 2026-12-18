import { 
  MovimientoCajaChica, 
  FacturaProveedor, 
  VentaDiaria, 
  ResumenFiscalMes, 
  ConfiguracionFinanciera,
  GastoEstructural 
} from '@/types';
import { CONFIGURACION_DEFAULT } from './initialData';
import {
  comisionesVenta, desglosarIGV, noBancarizado, esComprobanteConIGV,
  sustentaRenta, montoEnPeriodo, redondear
} from './calculos';
import { fechaLocalHoy } from './fechas';

export function calculateFiscalSummary(
  cajaChica: MovimientoCajaChica[],
  facturasProveedores: FacturaProveedor[],
  ventasDiarias: VentaDiaria[],
  periodo?: string | { desde: string; hasta: string }, // 'YYYY-MM', un rango o todo
  config: ConfiguracionFinanciera = CONFIGURACION_DEFAULT,
  gastosEstructurales: GastoEstructural[] = []
): ResumenFiscalMes {
  const rango = typeof periodo === 'object' ? periodo : undefined;
  const periodoFiltro = typeof periodo === 'string' ? periodo : undefined;
  const filterByDate = (fechaStr: string) => {
    if (rango) return fechaStr >= rango.desde && fechaStr <= rango.hasta;
    if (!periodoFiltro) return true;
    return fechaStr.startsWith(periodoFiltro);
  };

  // Meses cubiertos: los gastos periódicos se cargan una vez por cada uno
  const meses: string[] = [];
  const primero = rango ? rango.desde.slice(0, 7) : periodoFiltro || fechaLocalHoy().slice(0, 7);
  const ultimo = rango ? rango.hasta.slice(0, 7) : primero;
  for (let m = primero; m <= ultimo && meses.length < 120; ) {
    meses.push(m);
    const [y, n] = m.split('-').map(Number);
    m = n === 12 ? `${y + 1}-01` : `${y}-${String(n + 1).padStart(2, '0')}`;
  }
  const numMeses = Math.max(1, meses.length);

  const cajaFiltrada = cajaChica.filter(c => filterByDate(c.fecha));
  const provFiltrados = facturasProveedores.filter(p => filterByDate(p.fecha));
  const ventasFiltradas = ventasDiarias.filter(v => filterByDate(v.fecha));

  // 1. ASIMETRÍA DE TASAS SUNAT PARA RESTAURANTES MYPE (Ley 31556)
  // Ventas: Tasa reducida de restaurante (10.5% o 10.0%)
  const tasaIGVVentas = Number(config.tasaIGV ?? 10.5);
  const factorIGVVentas = 1 + (tasaIGVVentas / 100);

  // Compras: Tasa general de proveedores comerciales (18.0% estándar en Perú)
  const tasaIGVComprasDefault = Number(config.tasaIGVCompras ?? 18);

  // 2. VENTAS Y DEDUCCIÓN DE COMISIONES (POS, RAPPI, PEDIDOSYA, DIDI)
  let totalVentasReales = 0; // Brutas
  let totalVentasDeclaradas = 0;
  let totalComisionesDescontadas = 0;

  ventasFiltradas.forEach(v => {
    const tarjeta = Number(v.tarjeta || 0);
    const efectivo = Number(v.efectivo || 0);
    const yapePlin = Number(v.yapePlin || 0);
    const rappi = Number(v.rappi || 0);
    const pedidosYa = Number(v.pedidosYa || 0);
    const didi = Number(v.didi || 0);
    const deliveryOtros = Number(v.deliveryApps || 0);

    const deliveryTotal = (rappi + pedidosYa + didi) > 0 ? (rappi + pedidosYa + didi) : deliveryOtros;
    totalVentasReales += tarjeta + efectivo + yapePlin + deliveryTotal;

    // Comisión guardada con la venta; si no existe, se calcula con la configuración
    totalComisionesDescontadas += v.totalComisionesDescontadas ?? comisionesVenta(v, config);

    totalVentasDeclaradas += Number(v.ventaDeclaradaFactura || 0) + Number(v.ventaDeclaradaBoleta || 0);
  });

  const totalVentasLiquidas = totalVentasReales - totalComisionesDescontadas;

  // Débito Fiscal IGV según tasa de ventas del restaurante
  const baseVentasDeclaradas = totalVentasDeclaradas / factorIGVVentas;
  const igvDebitoFiscal = totalVentasDeclaradas - baseVentasDeclaradas;

  // 3. CLASIFICACIÓN DE COMPRAS: cada comprobante cae en una sola categoría
  let comprasFacturaProveedores = 0;
  let igvCreditoProveedores = 0;
  let comprasFacturaCajaChica = 0;
  let igvCreditoCajaChica = 0;
  let comprasBoletasRUS = 0;
  let honorariosRHE = 0;
  let otrosSustentados = 0;
  let gastosInformales = 0;
  let comprasNoBancarizadasAlerta = 0;
  let gastosSinCreditoFiscal = 0;

  const clasificar = (c: {
    tipo: string; total: number; medio?: MovimientoCajaChica['medioPago'];
    deduceIGV: boolean; deduceRenta: boolean; tasa: number; base?: number; igv?: number; sinIGV: number;
    origen: 'PROVEEDOR' | 'CAJA';
  }) => {
    const signo = c.tipo === 'NOTA DE CREDITO' ? -1 : 1;
    if (noBancarizado(c.total, c.medio)) {
      comprasNoBancarizadasAlerta += c.total;
      gastosSinCreditoFiscal += c.total;
    } else if (esComprobanteConIGV(c.tipo) && c.deduceIGV) {
      const calculado = desglosarIGV(c.total, c.tasa, true, c.sinIGV);
      // Para la Renta también se deduce lo que no lleva IGV
      const base = c.tasa > 0 ? (c.base || calculado.base) + c.sinIGV : calculado.base;
      const igv = c.tasa > 0 ? (c.igv || calculado.igv) : 0;
      if (c.origen === 'PROVEEDOR') {
        comprasFacturaProveedores += signo * base;
        igvCreditoProveedores += signo * igv;
      } else {
        comprasFacturaCajaChica += signo * base;
        igvCreditoCajaChica += signo * igv;
      }
    } else {
      gastosSinCreditoFiscal += signo * c.total;
      if (!c.deduceRenta) gastosInformales += signo * c.total;
      else if (c.tipo === 'BOLETA') comprasBoletasRUS += c.total;
      else if (c.tipo === 'RECIBO POR HONORARIOS') honorariosRHE += c.total;
      else otrosSustentados += signo * c.total;
    }
  };

  const provVigentes = provFiltrados.filter(p => p.estatusPago !== 'ANULADO');

  provVigentes.forEach(p => clasificar({
    tipo: p.tipoDocumento,
    total: Number(p.total || 0),
    medio: p.medioPago,
    deduceIGV: true,
    deduceRenta: sustentaRenta(p.tipoDocumento),
    tasa: Number(p.tasaIGVAplicada ?? tasaIGVComprasDefault),
    base: Number(p.valorVenta || 0),
    sinIGV: Number(p.otros || 0) + Number(p.exonerado || 0),
    igv: Number(p.igv || 0),
    origen: 'PROVEEDOR'
  }));

  cajaFiltrada.forEach(c => clasificar({
    tipo: c.tipoComprobante,
    total: Number(c.importePagado || 0),
    medio: c.medioPago,
    deduceIGV: c.esDeducibleIGV,
    deduceRenta: c.esDeducibleRenta ?? sustentaRenta(c.tipoComprobante),
    tasa: Number(c.tasaIGVAplicada ?? tasaIGVComprasDefault),
    base: c.baseImponible,
    sinIGV: Number(c.cargosSinIGV || 0),
    igv: c.montoIGV,
    origen: 'CAJA'
  }));

  // Gastos estructurales: con factura dan crédito de IGV y deducen su base
  let totalGastosEstructurales = 0;
  let gastosEstructuralesDeduciblesRenta = 0;
  let igvCreditoEstructurales = 0;

  gastosEstructurales
    .filter(g => g.activo)
    .forEach(g => {
      meses.forEach(m => {
        const montoMes = montoEnPeriodo(g, m);
        const { base, igv } = desglosarIGV(montoMes, tasaIGVComprasDefault, g.esDeducibleIGV);
        totalGastosEstructurales += montoMes;
        gastosEstructuralesDeduciblesRenta += base;
        igvCreditoEstructurales += igv;
      });
    });

  const totalCreditoFiscalIGV = igvCreditoProveedores + igvCreditoCajaChica + igvCreditoEstructurales;
  const igvEstimadoAPagar = Math.max(0, igvDebitoFiscal - totalCreditoFiscalIGV);
  const saldoAFavorIGV = Math.max(0, totalCreditoFiscalIGV - igvDebitoFiscal);

  // 4. MOTOR 2: ESCUDO FISCAL ANUAL DE RENTA (RMT - RÉGIMEN MYPE TRIBUTARIO)
  const totalComprasConFactura = comprasFacturaProveedores + comprasFacturaCajaChica;

  // Norma SUNAT: Art. 37° inc. z LIR - Límite de Boletas del Nuevo RUS (6% del total de compras con Factura, máx 200 UIT)
  const uit = Number(config.uitVigente) || 5350;
  const topeAbsoluto200UIT = 200 * uit;
  const topeDeduccionBoletasRUS = Math.min(totalComprasConFactura * 0.06, topeAbsoluto200UIT);
  const boletasRUSDeduciblesRenta = Math.min(comprasBoletasRUS, topeDeduccionBoletasRUS);
  const boletasRUSExcesoNoDeducible = Math.max(0, comprasBoletasRUS - topeDeduccionBoletasRUS);

  // Total gastos que sí forman Escudo Fiscal para Impuesto a la Renta
  const totalGastosDeduciblesRenta = 
    totalComprasConFactura + 
    boletasRUSDeduciblesRenta + 
    honorariosRHE + 
    otrosSustentados + 
    gastosEstructuralesDeduciblesRenta;

  // Gastos que SUNAT REPARA (informales, exceso de boletas RUS y no bancarizados)
  const gastosNoDeduciblesReparos =
    gastosInformales +
    boletasRUSExcesoNoDeducible +
    comprasNoBancarizadasAlerta;

  // Costo Oculto de la Informalidad (29.5% de Impuesto a la Renta que se paga sobre los gastos no deducibles)
  const costoOcultoInformalidad = parseFloat((gastosNoDeduciblesReparos * 0.295).toFixed(2));

  // 5. LIQUIDACIÓN DE IMPUESTO A LA RENTA (PAGO A CUENTA MENSUAL Y PROYECCIÓN ANUAL RMT)
  // Pago a cuenta mensual RMT (1.0% para ventas < 300 UIT)
  const tasaRenta = (config.tasaPagoCuentaRenta ?? 1.0) / 100;
  const pagoCuentaRentaEstimado = baseVentasDeclaradas * tasaRenta;
  const totalImpuestosEstimados = igvEstimadoAPagar + pagoCuentaRentaEstimado;

  // Proyección anual RMT: Renta Neta Imponible Anualizada
  // Los no deducibles ya están fuera de totalGastosDeduciblesRenta: no se vuelven a sumar
  const utilidadTributariaMes = Math.max(0, baseVentasDeclaradas - totalGastosDeduciblesRenta) / numMeses;
  const utilidadTributariaProyectada = utilidadTributariaMes * 12;

  // Escala Progresiva RMT: Tramo 1 (hasta 15 UIT al 10%) + Tramo 2 (exceso sobre 15 UIT al 29.5%)
  const tope15UIT = 15 * uit;
  const tramo1 = Math.min(utilidadTributariaProyectada, tope15UIT) * 0.10;
  const tramo2 = Math.max(0, utilidadTributariaProyectada - tope15UIT) * 0.295;
  const impuestoRentaAnualProyectado = parseFloat((tramo1 + tramo2).toFixed(2));
  const provisionMensualRentaAnual = parseFloat((impuestoRentaAnualProyectado / 12).toFixed(2));

  // 6. FLUJO REAL Y UTILIDAD NETA DEL SOCIO
  const totalEgresosProveedores = provVigentes.reduce(
    (acc, p) => acc + (p.tipoDocumento === 'NOTA DE CREDITO' ? -1 : 1) * Number(p.total || 0), 0);
  const totalEgresosCajaChica = cajaFiltrada.reduce((acc, c) => acc + Number(c.importePagado || 0), 0);
  const totalEgresosCajaYProveedores = totalEgresosProveedores + totalEgresosCajaChica;
  const totalEgresosReales = totalEgresosCajaYProveedores + totalGastosEstructurales;

  // Utilidad Neta Líquida = Ventas Líquidas (libres de comisiones) - Egresos Totales
  const utilidadOperativaReal = totalVentasReales - totalEgresosReales;
  const utilidadNetaFinal = totalVentasLiquidas - totalEgresosReales;
  const margenOperativoReal = totalVentasLiquidas > 0 ? (utilidadNetaFinal / totalVentasLiquidas) * 100 : 0;

  // Ratio de Escudo Fiscal = Compras Formales con IGV / Ventas Declaradas
  const ratioEscudoFiscal = baseVentasDeclaradas > 0 ? (totalComprasConFactura / baseVentasDeclaradas) * 100 : 0;

  const currentMonth = primero;
  const currentYear = Number(primero.slice(0, 4));

  return {
    mes: currentMonth,
    year: currentYear,
    totalVentasReales,
    totalComisionesDescontadas,
    totalVentasLiquidas,
    totalVentasDeclaradas,
    baseVentasDeclaradas,
    tasaIGVVentasAplicada: tasaIGVVentas,
    igvDebitoFiscal,
    comprasFacturaProveedores,
    igvCreditoProveedores,
    comprasFacturaCajaChica,
    igvCreditoCajaChica,
    totalCreditoFiscalIGV,
    igvEstimadoAPagar,
    saldoAFavorIGV,
    comprasBoletasRUS,
    topeDeduccionBoletasRUS,
    boletasRUSDeduciblesRenta,
    boletasRUSExcesoNoDeducible,
    honorariosRHE,
    gastosEstructuralesDeduciblesRenta,
    totalGastosDeduciblesRenta,
    gastosNoDeduciblesReparos,
    costoOcultoInformalidad: redondear(costoOcultoInformalidad),
    comprasNoBancarizadasAlerta,
    pagoCuentaRentaEstimado,
    utilidadTributariaProyectada,
    impuestoRentaAnualProyectado,
    provisionMensualRentaAnual,
    totalImpuestosEstimados,
    gastosSinCreditoFiscal,
    totalEgresosCajaYProveedores,
    totalGastosEstructurales,
    totalEgresosReales,
    utilidadOperativaReal,
    utilidadNetaFinal,
    margenOperativoReal,
    ratioEscudoFiscal
  };
}
