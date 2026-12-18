const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

// Fecha local 'YYYY-MM-DD' (toISOString devuelve UTC: en Perú, desde las 7 p.m. ya es "mañana")
export function fechaLocalHoy(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

export function ultimoDiaDelMes(periodo: string): string {
  const [y, m] = periodo.split('-').map(Number);
  return `${periodo}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
}

export function nombrePeriodo(periodo: string): string {
  const [y, m] = periodo.split('-').map(Number);
  return `${MESES[m - 1]} ${y}`;
}

// Últimos 12 meses más cualquier mes que ya tenga registros, del más reciente al más antiguo
export function listarPeriodos(fechas: string[]): string[] {
  const hoy = new Date();
  const periodos = new Set<string>();
  for (let i = 0; i < 12; i++) {
    const d = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    periodos.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  fechas.forEach(f => {
    if (/^\d{4}-(0[1-9]|1[0-2])/.test(f ?? '')) periodos.add(f.slice(0, 7));
  });
  return [...periodos].sort().reverse();
}
