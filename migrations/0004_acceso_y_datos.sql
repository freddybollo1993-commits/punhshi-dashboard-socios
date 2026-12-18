-- Acceso con roles, datos compartidos y validación de los socios
CREATE TABLE IF NOT EXISTS usuarios (
  usuario TEXT PRIMARY KEY,
  nombre  TEXT NOT NULL,
  rol     TEXT NOT NULL CHECK (rol IN ('ADMIN', 'SOCIO')),
  sal     TEXT NOT NULL,
  hash    TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sesiones (
  token_hash TEXT PRIMARY KEY,
  usuario    TEXT NOT NULL,
  expira     INTEGER NOT NULL
);

-- Cada lista de la app (ventas, caja chica...) como JSON, partido en trozos
-- para no chocar con el límite de tamaño por fila de D1
CREATE TABLE IF NOT EXISTS app_trozos (
  clave TEXT NOT NULL,
  n     INTEGER NOT NULL,
  texto TEXT NOT NULL,
  PRIMARY KEY (clave, n)
);

CREATE TABLE IF NOT EXISTS app_versiones (
  clave   TEXT PRIMARY KEY,
  version INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS app_fotos (
  id    TEXT PRIMARY KEY,
  datos TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS validaciones (
  registro    TEXT NOT NULL,
  usuario     TEXT NOT NULL,
  estado      TEXT NOT NULL CHECK (estado IN ('CONFORME', 'OBSERVADO')),
  comentario  TEXT NOT NULL DEFAULT '',
  huella      TEXT NOT NULL,
  actualizado TEXT NOT NULL,
  PRIMARY KEY (registro, usuario)
);
