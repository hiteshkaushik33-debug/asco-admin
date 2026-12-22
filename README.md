# ASCO administration

Minimal React/TypeScript admin web app with the same utilitarian design as the Expo client.

```powershell
npm.cmd install
npm.cmd run dev
```

Open http://localhost:5173 while the sibling backend runs on port 4000. Vite proxies `/api` to the backend. Run `npm run setup-admin` in backend once to obtain the first admin credentials; there are no default passwords.

```powershell
npm.cmd run typecheck
npm.cmd run build
```

The backend serves this project's `dist/` at http://localhost:4000 after the build. `vite preview` alone does not provide an API proxy; use the backend-served build for an integrated presentation.

Includes: admin password login, employee search/status filters, role presets, site and granular permission assignment, account creation/editing, password reset, temporary credential handover/copy, suspension/activation, recoverable deletion/restoration and account history. Only administrators can use this website. The backend enforces that restriction independently.

Browser authentication uses HttpOnly cookies; tokens and passwords are not persisted in localStorage. New/reset passwords appear temporarily in memory for handover and can be dismissed. Existing passwords cannot be retrieved.

Suspension or deletion stops API access immediately; client detection follows the next request or 15-second account check. An offline device cannot receive immediate suspension. Construction business data is not managed by this admin app yet.
