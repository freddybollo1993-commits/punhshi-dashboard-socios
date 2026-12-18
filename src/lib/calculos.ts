// Reglas de cálculo compartidas por el panel, los formularios y el Excel
import {
  ConfiguracionFinanciera,
  GastoEstructural,
  MedioPagoGasto,
  VentaDiaria
} from '@/types';

export const redondear = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export const noNegativo = (v: unknown) => Math.max(0, Number(v) || 0);

// Valor de un input numérico: vacío se queda vacío y el 0 se respeta
export const leerInput = (valor: string): number | '' =>
  valor === '' ? '' : noNegativo(valor);

// `sinIGV`: parte del total que no lleva IGV (percepción, ICBPER, exonerado). La base es solo la parte gravada.
export function desglosarIGV(total: number, tasa: number, conCredito: boolean, sinIGV = 0) {
  if (!conCredito || tasa <= 0) return { base: redondear(total), igv: 0 };
  const gravado = Math.max(0, total - sinIGV);
  const base = redondear(gravado / (1 + tasa / 100));
  return { base, igv: redondear(gravado - base) };
}

// Ley 28194: desde S/ 2,000 en efectivo se pierde el crédito y la deducción
export const noBancarizado = (total: number, medio?: MedioPagoGasto) =>
  total >= 2000 && medio === 'EFECTIVO';

export const esComprobanteConIGV = (tipo: string) =>
  tipo === 'FACTURA' || tipo === 'SERVICIOS PUBLICOS' || tipo === 'NOTA DE CREDITO';

export const sustentaRenta = (tipo: string) =>
  esComprobanteConIGV(tipo) ||
  ['PLANILLA', 'BOLETA', 'RECIBO POR HONORARIOS', 'LIQUIDACION DE COMPRA', 'FORMULARIO 1683'].includes(tipo);

export function comisionesVenta(
  v: Partial<VentaDiaria>,
  cfg: ConfiguracionFinanciera
): number {
  return (
    Number(v.tarjeta || 0) * (cfg.comisionPOS / 100) +
    Number(v.rappi || 0) * (cfg.comisionRappi / 100) +
    Number(v.pedidosYa || 0) * (cfg.comisionPedidosYa / 100) +
    Number(v.didi || 0) * (cfg.comisionDidi / 100)
  );
}

// Mes 'YYYY-MM' al que pertenece un gasto único (los antiguos lo llevan en el id)
export function periodoDeGastoUnico(g: GastoEstructural): string {
  if (g.fecha) return g.fecha.slice(0, 7);
  const ms = parseInt(g.id.replace(/^ge-/, ''), 10);
  if (!ms) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Cuánto pesa un gasto estructural en un mes concreto
export function montoEnPeriodo(g: GastoEstructural, periodo: string): number {
  const monto = Number(g.monto || 0);
  switch (g.frecuencia) {
    case 'QUINCENAL': return monto * 2;
    case 'ANUAL': return monto / 12;
    case 'UNICO': return periodoDeGastoUnico(g) === periodo ? monto : 0;
    default: return monto;
  }
}
