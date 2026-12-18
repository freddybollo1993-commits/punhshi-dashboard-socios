-- Esquema inicial. Las columnas usan los mismos nombres que src/types/index.ts
CREATE TABLE caja_chica (
  id TEXT PRIMARY KEY,
  numero INTEGER NOT NULL,
  fecha TEXT NOT NULL CHECK (fecha GLOB '????-??-??'),
  importePagado REAL NOT NULL,
  tipoComprobante TEXT NOT NULL CHECK (tipoComprobante IN ('FACTURA','BOLETA','RECIBO POR HONORARIOS','SERVICIOS PUBLICOS','LIQUIDACION DE COMPRA','FORMULARIO 1683','GUIA','NOTA DE VENTA','RECIBO','OTRO')),
  numeroComprobante TEXT NOT NULL,
  envioDocumento TEXT NOT NULL CHECK (envioDocumento IN ('PENDIENTE','ENVIADO')),
  proveedor TEXT NOT NULL,
  detalleGasto TEXT NOT NULL,
  tipoGasto TEXT NOT NULL,
  observaciones TEXT,
  esDeducibleIGV INTEGER NOT NULL CHECK (esDeducibleIGV IN (0,1)),
  esDeducibleRenta INTEGER CHECK (esDeducibleRenta IN (0,1)),
  baseImponible REAL,
  montoIGV REAL,
  tasaIGVAplicada REAL,
  medioPago TEXT CHECK (medioPago IN ('EFECTIVO','TRANSFERENCIA','TARJETA','YAPE_PLIN','CHEQUE')),
  alertaBancarizacion INTEGER CHECK (alertaBancarizacion IN (0,1)),
  fotoUrl TEXT,
  estadoValidacion TEXT NOT NULL CHECK (estadoValidacion IN ('VALIDADO','PENDIENTE_VALIDACION','REVISAR')),
  origenOCR INTEGER CHECK (origenOCR IN (0,1))
);
CREATE INDEX idx_caja_chica_fecha ON caja_chica (fecha);

CREATE TABLE facturas_proveedores (
  id TEXT PRIMARY KEY,
  numero INTEGER NOT NULL,
  fecha TEXT NOT NULL CHECK (fecha GLOB '????-??-??'),
  tipoDocumento TEXT NOT NULL,
  numeroDocumento TEXT NOT NULL,
  envioDocumentos TEXT NOT NULL CHECK (envioDocumentos IN ('PENDIENTE','ENVIADO')),
  ruc TEXT NOT NULL,
  razonSocial TEXT NOT NULL,
  conceptoGasto TEXT NOT NULL,
  tipoGastos TEXT NOT NULL,
  moneda TEXT NOT NULL CHECK (moneda IN ('PEN','USD')),
  valorVenta REAL NOT NULL,
  igv REAL NOT NULL,
  tasaIGVAplicada REAL,
  exonerado REAL NOT NULL DEFAULT 0,
  otros REAL NOT NULL DEFAULT 0,
  total REAL NOT NULL,
  estatusPago TEXT NOT NULL CHECK (estatusPago IN ('PENDIENTE','PAGADO','PARCIAL','ANULADO')),
  operacionPago TEXT,
  banco TEXT,
  fechaPago TEXT,
  medioPago TEXT CHECK (medioPago IN ('EFECTIVO','TRANSFERENCIA','TARJETA','YAPE_PLIN','CHEQUE')),
  alertaBancarizacion INTEGER CHECK (alertaBancarizacion IN (0,1)),
  sujetoADetraccion INTEGER CHECK (sujetoADetraccion IN (0,1)),
  porcentajeDetraccion REAL,
  montoDetraccion REAL,
  fotoUrl TEXT
);
CREATE INDEX idx_facturas_fecha ON facturas_proveedores (fecha);

-- Una sola fila de ventas por día, igual que la app
CREATE TABLE ventas_diarias (
  id TEXT PRIMARY KEY,
  fecha TEXT NOT NULL UNIQUE CHECK (fecha GLOB '????-??-??'),
  tarjeta REAL NOT NULL DEFAULT 0,
  efectivo REAL NOT NULL DEFAULT 0,
  yapePlin REAL,
  rappi REAL,
  pedidosYa REAL,
  didi REAL,
  deliveryApps REAL,
  totalVenta REAL NOT NULL,
  totalComisionesDescontadas REAL,
  totalVentaLiquida REAL,
  ventaDeclaradaFactura REAL NOT NULL DEFAULT 0,
  ventaDeclaradaBoleta REAL NOT NULL DEFAULT 0,
  observaciones TEXT
);

CREATE TABLE asignaciones_fondo (
  id TEXT PRIMARY KEY,
  fecha TEXT NOT NULL CHECK (fecha GLOB '????-??-??'),
  tarjeta REAL NOT NULL DEFAULT 0,
  efectivo REAL NOT NULL DEFAULT 0,
  totalAsignado REAL NOT NULL,
  motivo TEXT,
  responsable TEXT
);

CREATE TABLE gastos_estructurales (
  id TEXT PRIMARY KEY,
  nombre TEXT NOT NULL,
  categoria TEXT NOT NULL,
  tipo TEXT NOT NULL CHECK (tipo IN ('FIJO','VARIABLE')),
  frecuencia TEXT NOT NULL CHECK (frecuencia IN ('MENSUAL','QUINCENAL','ANUAL','UNICO')),
  monto REAL NOT NULL,
  esDeducibleIGV INTEGER NOT NULL CHECK (esDeducibleIGV IN (0,1)),
  diaVencimiento INTEGER CHECK (diaVencimiento BETWEEN 1 AND 31),
  activo INTEGER NOT NULL DEFAULT 1 CHECK (activo IN (0,1)),
  observaciones TEXT
);

CREATE TABLE configuracion (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  tasaIGV REAL NOT NULL,
  tasaIGVCompras REAL NOT NULL,
  comisionPOS REAL NOT NULL,
  comisionRappi REAL NOT NULL,
  comisionPedidosYa REAL NOT NULL,
  comisionDidi REAL NOT NULL,
  tasaPagoCuentaRenta REAL NOT NULL,
  uitVigente REAL NOT NULL
);

CREATE TABLE proveedores_maestros (
  ruc TEXT PRIMARY KEY,
  razonSocial TEXT NOT NULL,
  tipoGastoDefault TEXT NOT NULL,
  bancoDefault TEXT
);

CREATE TABLE categorias_gastos (
  nombre TEXT PRIMARY KEY,
  orden INTEGER NOT NULL
);
