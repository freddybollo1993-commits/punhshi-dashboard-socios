import * as XLSX from 'xlsx';
import { 
  MovimientoCajaChica, 
  FacturaProveedor, 
  VentaDiaria, 
  ResumenFiscalMes, 
  ProyeccionVentas,
  GastoEstructural,
  ConfiguracionFinanciera
} from '@/types';
import { EMPRESA_PUNHSHI } from '@/types';
import { noBancarizado, esComprobanteConIGV } from './calculos';
import { fechaLocalHoy } from './fechas';
import { CONFIGURACION_DEFAULT } from './initialData';

export function exportarReporteCompletoExcel(
  cajaChica: MovimientoCajaChica[],
  facturasProveedores: FacturaProveedor[],
  ventas: VentaDiaria[],
  resumenFiscal: ResumenFiscalMes,
  proyeccion: ProyeccionVentas | null, // null en reportes por rango de fechas
  config: ConfiguracionFinanciera = CONFIGURACION_DEFAULT,
  gastosEstructurales: GastoEstructural[] = [],
  nombreArchivo: string = `Reporte_PUNHSHI_SAC_${fechaLocalHoy()}.xlsx`,
  periodoTexto: string = ''
): void {
  const wb = XLSX.utils.book_new();

  // Los importes van como números (se pueden sumar en Excel) con dos decimales
  const agregarHoja = (ws: XLSX.WorkSheet, nombre: string) => {
    Object.entries(ws).forEach(([ref, celda]) => {
      if (ref.startsWith('!') || ref.startsWith('A')) return;
      const c = celda as XLSX.CellObject;
      if (c.t === 'n' && !c.z) c.z = Number.isInteger(c.v) && nombre === 'Resumen Socio & SUNAT' ? '#,##0' : '#,##0.00';
    });
    XLSX.utils.book_append_sheet(wb, ws, nombre);
  };

  // Los comprobantes anulados no suman; las notas de crédito restan
  const valorProv = (p: FacturaProveedor, n: number) =>
    p.estatusPago === 'ANULADO' ? 0 : (p.tipoDocumento === 'NOTA DE CREDITO' ? -1 : 1) * Number(n || 0);
  const tieneCredito = (c: MovimientoCajaChica) =>
    c.esDeducibleIGV && esComprobanteConIGV(c.tipoComprobante) && !noBancarizado(c.importePagado, c.medioPago);

  // ==========================================
  // HOJA 1: RESUMEN EJECUTIVO Y FISCAL SUNAT
  // ==========================================
  const dataResumen = [
    ['SISTEMA DE GESTIÓN FINANCIERA Y TRIBUTARIA'],
    ['Razón Social:', EMPRESA_PUNHSHI.razonSocial],
    ['RUC:', EMPRESA_PUNHSHI.ruc],
    ['Régimen Tributario:', EMPRESA_PUNHSHI.regimenTributario],
    ['Tasa IGV Aplicada:', `${config.tasaIGV}%`],
    ['Período del reporte:', periodoTexto],
    ['Fecha de Generación:', new Date().toLocaleDateString('es-PE')],
    [],
    ['INDICADORES CLAVE DEL SOCIO', 'VALOR (S/)'],
    ['Ventas Brutas Totales', resumenFiscal.totalVentasReales],
    ['(-) Comisiones Descontadas (POS, Rappi, PedidosYa, DiDi)', -resumenFiscal.totalComisionesDescontadas],
    ['(=) Ventas Líquidas Netas Reales', resumenFiscal.totalVentasLiquidas],
    [],
    ['EGRESOS TOTALES DEL NEGOCIO', 'VALOR (S/)'],
    ['Gastos de Caja Chica (Gastos Menores)', cajaChica.reduce((a, b) => a + Number(b.importePagado || 0), 0)],
    ['Facturas a Proveedores (Cuentas por Pagar)', facturasProveedores.reduce((a, p) => a + valorProv(p, p.total), 0)],
    ['Gastos Estructurales (Fijos y Variables)', resumenFiscal.totalGastosEstructurales],
    ['TOTAL EGRESOS CONSOLIDADOS', resumenFiscal.totalEgresosReales],
    ['UTILIDAD NETA DEL SOCIO (antes de impuestos)', resumenFiscal.utilidadNetaFinal],
    ['Margen Operativo Real (%)', `${resumenFiscal.margenOperativoReal.toFixed(1)}%`],
    [],
    ...(proyeccion ? [
      ['PROYECCIÓN DE CIERRE DE VENTAS DEL MES', 'VALOR'],
      ['Días Transcurridos', proyeccion.diasTranscurridos],
      ['Días Restantes del Mes', proyeccion.diasRestantes],
      ['Venta Real Acumulada (S/)', proyeccion.ventaRealAcumulada],
      ['Promedio Diario (Lunes a Jueves) (S/)', proyeccion.promedioDiarioSemana],
      ['Promedio Diario (Viernes a Domingo) (S/)', proyeccion.promedioDiarioFinDeSemana],
      ['VENTA ESTIMADA AL CIERRE DE MES (S/)', proyeccion.ventaProyectadaCierre],
      []
    ] : []),
    ['LIQUIDACIÓN TRIBUTARIA SUNAT - DOBLE ESCUDO FISCAL', 'MONTO (S/)'],
    ['1. MOTOR MENSUAL DE IGV (PDT 621)', ''],
    ['Ventas Declaradas (Facturas + Boletas)', resumenFiscal.totalVentasDeclaradas],
    ['Base Imponible Ventas Declaradas', resumenFiscal.baseVentasDeclaradas],
    [`Débito Fiscal IGV (${resumenFiscal.tasaIGVVentasAplicada}% Ley 31556)`, resumenFiscal.igvDebitoFiscal],
    ['Compras Factura Proveedores (Base Imponible)', resumenFiscal.comprasFacturaProveedores],
    ['Crédito Fiscal IGV Proveedores', resumenFiscal.igvCreditoProveedores],
    ['Compras Factura Caja Chica (Base Imponible)', resumenFiscal.comprasFacturaCajaChica],
    ['Crédito Fiscal IGV Caja Chica', resumenFiscal.igvCreditoCajaChica],
    ['TOTAL CRÉDITO FISCAL ACUMULADO (IGV)', resumenFiscal.totalCreditoFiscalIGV],
    ['IGV ESTIMADO A PAGAR (PDT 621)', resumenFiscal.igvEstimadoAPagar],
    ['Saldo a Favor de IGV Acumulado', resumenFiscal.saldoAFavorIGV],
    [],
    ['2. MOTOR ANUAL DE IMPUESTO A LA RENTA (RÉGIMEN MYPE TRIBUTARIO)', ''],
    [`Pago a Cuenta Mensual de Renta (${config.tasaPagoCuentaRenta ?? 1.0}% RMT)`, resumenFiscal.pagoCuentaRentaEstimado],
    ['Compras en Boletas de Venta (Total registrado)', resumenFiscal.comprasBoletasRUS],
    ['Límite Legal Deducible Boletas RUS (6% compras factura)', resumenFiscal.topeDeduccionBoletasRUS],
    ['Boletas RUS Deducibles para Renta Anual', resumenFiscal.boletasRUSDeduciblesRenta],
    ['Exceso Boletas RUS No Deducible (Reparo)', resumenFiscal.boletasRUSExcesoNoDeducible],
    ['Recibos por Honorarios (RHE 4ta Cat - Deducibles)', resumenFiscal.honorariosRHE],
    ['Gastos Estructurales Deducibles de Renta', resumenFiscal.gastosEstructuralesDeduciblesRenta],
    ['TOTAL GASTOS DEDUCIBLES RENTA ANUAL', resumenFiscal.totalGastosDeduciblesRenta],
    ['Gastos No Deducibles Totales (Reparos Tributarios)', resumenFiscal.gastosNoDeduciblesReparos],
    ['COSTO OCULTO DE LA INFORMALIDAD (29.5% de Renta)', resumenFiscal.costoOcultoInformalidad],
    ['Alertas de Compras No Bancarizadas (>= S/ 2,000 efectivo)', resumenFiscal.comprasNoBancarizadasAlerta],
    ['Utilidad Tributaria Proyectada Anual', resumenFiscal.utilidadTributariaProyectada],
    ['Impuesto a la Renta Anual Proyectado (10% y 29.5%)', resumenFiscal.impuestoRentaAnualProyectado],
    ['Provisión Mensual Renta Anual Sugerida', resumenFiscal.provisionMensualRentaAnual],
    ['TOTAL LIQUIDACIÓN MENSUAL ESTIMADA (IGV + Renta)', resumenFiscal.totalImpuestosEstimados],
    ['Ratio de Escudo Fiscal (Facturas vs Ventas)', `${resumenFiscal.ratioEscudoFiscal.toFixed(1)}%`]
  ];

  const wsResumen = XLSX.utils.aoa_to_sheet(dataResumen);
  wsResumen['!cols'] = [{ wch: 48 }, { wch: 25 }];
  agregarHoja(wsResumen, 'Resumen Socio & SUNAT');

  // ==========================================
  // HOJA 2: CONTROL DE GASTOS CAJA CHICA
  // ==========================================
  const headersCaja = [
    'N°', 'Fecha', 'Importe Pagado (S/)', 'Tipo de comprobante', 'N° Factura / Recibo',
    'Envío de documento', 'Proveedor / Beneficiario', 'Detalle del gasto',
    'Tipo de gastos', 'Observaciones / Comentarios', '¿Deduce IGV?'
  ];

  const rowsCaja = cajaChica.map((c, idx) => [
    idx + 1,
    c.fecha,
    c.importePagado,
    c.tipoComprobante,
    c.numeroComprobante,
    c.envioDocumento,
    c.proveedor,
    c.detalleGasto,
    c.tipoGasto,
    c.observaciones || '',
    tieneCredito(c) ? 'SÍ (Factura)' : 'NO'
  ]);

  const totalCaja = cajaChica.reduce((sum, c) => sum + Number(c.importePagado || 0), 0);
  const totalFacturasCaja = cajaChica
    .filter(tieneCredito)
    .reduce((sum, c) => sum + Number(c.importePagado || 0), 0);

  const dataCaja = [
    ['CUADRO DE CONTROL DE GASTOS CAJA CHICA - PUNHSHI S.A.C.'],
    ['Razón Social:', EMPRESA_PUNHSHI.razonSocial, '', 'RUC:', EMPRESA_PUNHSHI.ruc],
    [],
    headersCaja,
    ...rowsCaja,
    [],
    ['', 'TOTAL GASTOS CAJA CHICA:', totalCaja, '', '', '', '', '', '', '', ''],
    ['', 'Total con Factura (Crédito Fiscal):', totalFacturasCaja, '', '', '', '', '', '', '', ''],
    ['', 'Total sin Factura (No Deducibles):', (totalCaja - totalFacturasCaja), '', '', '', '', '', '', '', '']
  ];

  const wsCaja = XLSX.utils.aoa_to_sheet(dataCaja);
  wsCaja['!cols'] = [
    { wch: 6 }, { wch: 12 }, { wch: 18 }, { wch: 20 }, { wch: 20 },
    { wch: 16 }, { wch: 28 }, { wch: 28 }, { wch: 32 }, { wch: 30 }, { wch: 14 }
  ];
  agregarHoja(wsCaja, 'Caja Chica');

  // ==========================================
  // HOJA 3: FACTURAS POR PAGAR A PROVEEDORES
  // ==========================================
  const headersProv = [
    'N°', 'Fecha', 'Tipo de Documento', 'Número de Documento', 'Envío de Documentos',
    'RUC', 'Razón Social', 'Concepto o descripción del gasto', 'TIPO DE GASTOS',
    'Moneda', 'Valor de Venta', 'IGV', 'Exonerado', 'Otros', 'TOTAL (S/)',
    'Estatus de pago', 'Operación del pago', 'Banco'
  ];

  const rowsProv = facturasProveedores.map((p, idx) => [
    idx + 1,
    p.fecha,
    p.tipoDocumento,
    p.numeroDocumento,
    p.envioDocumentos,
    p.ruc,
    p.razonSocial,
    p.conceptoGasto,
    p.tipoGastos,
    p.moneda,
    p.valorVenta,
    p.igv,
    p.exonerado,
    p.otros,
    p.total,
    p.estatusPago,
    p.operacionPago || '',
    p.banco || ''
  ]);

  const totalProveedores = facturasProveedores.reduce((sum, p) => sum + valorProv(p, p.total), 0);
  const totalBaseProv = facturasProveedores.reduce((sum, p) => sum + valorProv(p, p.valorVenta), 0);
  const totalIgvProv = facturasProveedores.reduce((sum, p) => sum + valorProv(p, p.igv), 0);

  const dataProv = [
    ['REPORTE DE FACTURAS POR PAGAR A PROVEEDORES - PUNHSHI S.A.C.'],
    ['Razón Social:', EMPRESA_PUNHSHI.razonSocial, '', 'RUC:', EMPRESA_PUNHSHI.ruc],
    [],
    headersProv,
    ...rowsProv,
    [],
    ['', '', '', '', '', '', '', '', 'TOTALES:', '', totalBaseProv, totalIgvProv, 0, 0, totalProveedores, '', '', '']
  ];

  const wsProv = XLSX.utils.aoa_to_sheet(dataProv);
  wsProv['!cols'] = [
    { wch: 6 }, { wch: 12 }, { wch: 18 }, { wch: 18 }, { wch: 16 },
    { wch: 14 }, { wch: 32 }, { wch: 30 }, { wch: 30 }, { wch: 8 },
    { wch: 14 }, { wch: 12 }, { wch: 12 }, { wch: 10 }, { wch: 14 },
    { wch: 16 }, { wch: 18 }, { wch: 12 }
  ];
  agregarHoja(wsProv, 'Proveedores CxP');

  // ==========================================
  // HOJA 4: REGISTRO DE VENTAS DIARIAS
  // ==========================================
  const headersVentas = [
    'Fecha', 'Venta Tarjeta', 'Venta Efectivo', 'Yape / Plin',
    'Rappi', 'PedidosYa', 'DiDi Food', 'TOTAL VENTA BRUTA (S/)',
    '(-) Comisiones Descontadas', '(=) VENTA NETA LÍQUIDA',
    'Venta Factura', 'Venta Boleta', 'Observaciones'
  ];

  const rowsVentas = ventas.map(v => [
    v.fecha,
    v.tarjeta,
    v.efectivo,
    v.yapePlin || 0,
    v.rappi || 0,
    v.pedidosYa || 0,
    v.didi || 0,
    v.totalVenta,
    v.totalComisionesDescontadas || 0,
    v.totalVentaLiquida ?? v.totalVenta,
    v.ventaDeclaradaFactura || 0,
    v.ventaDeclaradaBoleta || 0,
    v.observaciones || ''
  ]);

  const totalVentasSum = ventas.reduce((sum, v) => sum + Number(v.totalVenta || 0), 0);
  const totalComisionesSum = ventas.reduce((sum, v) => sum + Number(v.totalComisionesDescontadas || 0), 0);
  const totalLiquidasSum = ventas.reduce((sum, v) => sum + Number(v.totalVentaLiquida ?? v.totalVenta ?? 0), 0);

  const sumaVentas = (campo: (v: VentaDiaria) => number | undefined) =>
    ventas.reduce((sum, v) => sum + Number(campo(v) || 0), 0);

  const dataVentas = [
    ['REGISTRO DE VENTAS DIARIAS - PUNHSHI S.A.C.'],
    ['Razón Social:', EMPRESA_PUNHSHI.razonSocial, '', 'RUC:', EMPRESA_PUNHSHI.ruc],
    [],
    headersVentas,
    ...rowsVentas,
    [],
    ['TOTALES:', sumaVentas(v => v.tarjeta), sumaVentas(v => v.efectivo), sumaVentas(v => v.yapePlin),
      sumaVentas(v => v.rappi), sumaVentas(v => v.pedidosYa), sumaVentas(v => v.didi),
      totalVentasSum, totalComisionesSum, totalLiquidasSum,
      sumaVentas(v => v.ventaDeclaradaFactura), sumaVentas(v => v.ventaDeclaradaBoleta), '']
  ];

  const wsVentas = XLSX.utils.aoa_to_sheet(dataVentas);
  wsVentas['!cols'] = [
    { wch: 12 }, { wch: 16 }, { wch: 16 }, { wch: 14 },
    { wch: 14 }, { wch: 14 }, { wch: 14 }, { wch: 24 },
    { wch: 24 }, { wch: 24 }, { wch: 16 }, { wch: 16 }, { wch: 30 }
  ];
  agregarHoja(wsVentas, 'Ventas Diarias');

  // ==========================================
  // HOJA 5: GASTOS ESTRUCTURALES (FIJOS/VARIABLES)
  // ==========================================
  if (gastosEstructurales.length > 0) {
    const headersGastosEst = ['Concepto', 'Categoría', 'Tipo', 'Frecuencia', 'Día Vence', 'Monto (S/)', 'Deduce IGV', 'Estado'];
    const rowsGastosEst = gastosEstructurales.map(g => [
      g.nombre,
      g.categoria,
      g.tipo,
      g.frecuencia,
      g.diaVencimiento || 1,
      g.monto,
      g.esDeducibleIGV ? 'SÍ' : 'NO',
      g.activo ? 'ACTIVO' : 'PAUSADO'
    ]);

    const dataGastosEst = [
      ['GASTOS ESTRUCTURALES Y COMPROMISOS PERIÓDICOS - PUNHSHI S.A.C.'],
      [],
      headersGastosEst,
      ...rowsGastosEst
    ];

    const wsGastosEst = XLSX.utils.aoa_to_sheet(dataGastosEst);
    wsGastosEst['!cols'] = [{ wch: 30 }, { wch: 25 }, { wch: 14 }, { wch: 14 }, { wch: 12 }, { wch: 16 }, { wch: 12 }, { wch: 12 }];
    agregarHoja(wsGastosEst, 'Gastos Estructurales');
  }

  // Descargar archivo en el navegador
  XLSX.writeFile(wb, nombreArchivo);
}
