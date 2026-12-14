# Binder

Binders virtuales para cartas Pokémon: páginas con bolsillos, master sets, cartas en cualquier idioma (chino incluido) y fotos propias.

- Web: https://davidriosv.github.io/binder/
- Diseño: ver el documento "Binder: diseño de la app".

## Cómo funciona

- Web estática con Vite y JavaScript (módulos ES), sin servidor propio.
- [Supabase](https://supabase.com): cuentas, base de datos (Postgres con RLS) y fotos.
- [TCGdex](https://tcgdex.dev): cartas, expansiones e imágenes, gratis y sin clave.

## Desarrollo

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # tests de la lógica
npm run build   # genera dist/
```

`.env.production` tiene la URL y la clave publishable de Supabase (son públicas). Para otro proyecto, cámbialas ahí o en `.env.local`.

## Base de datos

`supabase/schema.sql` crea las tablas, las reglas de seguridad y el almacén de fotos. Se pega en Supabase → SQL Editor → Run. Se puede ejecutar más de una vez.

En Supabase → Authentication → URL Configuration, la Site URL debe ser la de la web publicada.

## Publicación

Cada push a `main` ejecuta los tests, construye la web y la publica en GitHub Pages (`.github/workflows/deploy.yml`).
