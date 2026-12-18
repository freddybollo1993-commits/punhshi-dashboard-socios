// Crea o actualiza los accesos. Las contraseñas viven en `.env` (solo en este equipo);
// al servidor se envía únicamente una huella de cada una.
//   npm run usuarios                   genera las que falten y las aplica en Cloudflare
//   node scripts/usuarios.mjs --sql x  escribe el SQL en el archivo x sin aplicarlo
import { existsSync, readFileSync, writeFileSync, appendFileSync, unlinkSync } from 'node:fs';
import { pbkdf2Sync, randomBytes, randomInt } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const USUARIOS = [
  ['moises', 'Moisés', 'ADMIN'],
  ['freddy', 'Freddy', 'SOCIO'],
  ['rander', 'Rander', 'SOCIO'],
  ['luis', 'Luis', 'SOCIO'],
  ['renzo', 'Renzo', 'SOCIO'],
];
const ENV = process.env.ENV_FILE ?? '.env';
const variable = usuario => `CLAVE_${usuario.toUpperCase()}`;

function leerEnv() {
  if (!existsSync(ENV)) return {};
  return Object.fromEntries(
    readFileSync(ENV, 'utf8').split(/\r?\n/)
      .map(l => /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(l))
      .filter(Boolean)
      .map(m => [m[1], m[2]]),
  );
}

// Sin caracteres que se confundan al copiarlos a mano (0/O, 1/l/I)
const ALFABETO = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789';
const generar = () => Array.from({ length: 14 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');

let env = leerEnv();
const faltan = USUARIOS.filter(([u]) => !env[variable(u)]);
if (faltan.length) {
  if (!existsSync(ENV)) {
    writeFileSync(ENV, '# Claves de acceso al sistema. NO compartir este archivo ni subirlo a GitHub.\n# Para cambiar una clave: edítala aquí y ejecuta `npm run usuarios`.\n');
  }
  appendFileSync(ENV, faltan.map(([u, nombre, rol]) => `\n# ${nombre} (${rol}) - usuario: ${u}\n${variable(u)}=${generar()}\n`).join(''));
  env = leerEnv();
}

const sql = [];
for (const [usuario, nombre, rol] of USUARIOS) {
  const clave = env[variable(usuario)];
  if (clave.length < 10) throw new Error(`La clave de ${usuario} debe tener al menos 10 caracteres.`);
  const sal = randomBytes(16).toString('hex');
  const hash = pbkdf2Sync(clave, sal, 10_000, 32, 'sha256').toString('hex');
  sql.push(
    `INSERT INTO usuarios (usuario, nombre, rol, sal, hash) VALUES ('${usuario}', '${nombre}', '${rol}', '${sal}', '${hash}') ON CONFLICT (usuario) DO UPDATE SET nombre = excluded.nombre, rol = excluded.rol, sal = excluded.sal, hash = excluded.hash;`,
  );
}
// Al cambiar claves se cierran las sesiones abiertas
sql.push('DELETE FROM sesiones;');

const soloSql = process.argv.indexOf('--sql');
if (soloSql >= 0) {
  writeFileSync(process.argv[soloSql + 1], sql.join('\n'));
  console.log('SQL generado.');
} else {
  const temporal = `.usuarios-${process.pid}.sql`;
  writeFileSync(temporal, sql.join('\n'));
  try {
    const r = spawnSync(process.execPath,
      ['node_modules/wrangler/bin/wrangler.js', 'd1', 'execute', 'punhshi-dashboard', '--remote', '--yes', `--file=${temporal}`],
      { stdio: 'inherit' });
    if (r.status !== 0) process.exit(r.status ?? 1);
  } finally {
    unlinkSync(temporal);
  }
  console.log(`Accesos actualizados. Las contraseñas están en ${ENV}`);
}
