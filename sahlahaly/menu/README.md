# Sahlahaly Menu — Restaurant Digital Menu SaaS

Multi-tenant menu, ordering and loyalty platform. Static frontend (this folder) on GitHub Pages,
backed entirely by Supabase (schema `menu`) for auth, data and storage.

- `index.html` — marketing + restaurant sign up / sign in
- `app.html` — restaurant admin dashboard (orders, tables, menu, loyalty, CRM, analytics, offers, reviews, QR, team, settings, audit)
- `site.html` — public restaurant website + digital menu + ordering (`#/r/<slug>?t=<table token>`)
- `card.html` — customer loyalty card (`#/c/<card token>`)
- `scan.html` — staff loyalty scanner
- `db/01_schema.sql`, `db/02_rpc.sql` — database schema, RLS and RPC surface

No secret keys live in this folder: the client uses the project publishable key only, and every
table is protected by row level security.
