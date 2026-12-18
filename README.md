# Dashboard de socios — PUNHSHI S.A.C.

Control de ventas, caja chica, proveedores, resumen fiscal y exportación a Excel.
Next.js (exportación estática) + React + TypeScript + Tailwind, con un Worker de Cloudflare y base D1.

- **Administrador:** carga, edita y elimina.
- **Socios:** consultan y marcan cada gasto como *Conforme* u *Observado*.

Todo el sitio exige usuario y contraseña. Los datos y las fotos se guardan en D1.

## Accesos

Las contraseñas están en `.env`, solo en el equipo que las creó (git lo ignora). Al servidor se envía una huella de cada una.
Guarda una copia del archivo en un lugar seguro.

```bash
npm run usuarios
```

Genera las claves que falten y aplica los cambios. Para cambiar una clave, edítala en `.env` y vuelve a ejecutarlo
(cierra las sesiones abiertas). La lista de usuarios está en `scripts/usuarios.mjs`.
Si se pierde `.env`, al ejecutarlo se generan claves nuevas; los datos no se pierden.

## Desarrollo

```bash
npm ci
npm run dev
```

`npm run dev` no tiene servidor: trabaja solo con datos locales del navegador, como administrador.

## Comprobaciones

```bash
npm run lint
npm run build
```

## Publicar

```bash
npx wrangler login
npx wrangler d1 migrations apply punhshi-dashboard --remote
npm run deploy
```

## Respaldos

Desde la pestaña **Exportación Excel**: descarga registros y fotos.
