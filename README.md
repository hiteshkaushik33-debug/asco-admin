# ASCO web panel

**Construction workspace** now manages sites/assignments, expenses/approvals, petty cash, DPR, procurement/orders/receipts/purchase expense, documents, drawings/revisions, deleted records and construction history. It uses the same backend as Expo and includes file downloads and CSV register exports. People & access and Account history retain account management. See app/CONSTRUCTION_SETUP.md for setup and rehearsal. Product users do not configure server addresses; the website uses `/api` with the development proxy or backend hosting.

The same panel supports administrators and employees. Sign in at the same URL with the mobile number and password created by an administrator. Employees see assigned sites and permitted construction modules; administrator capability controls account, role and site management.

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

Includes: shared administrator/employee password login, employee search/status filters, role presets, site and granular permission assignment, account creation/editing, password reset, temporary credential handover/copy, suspension/activation, recoverable deletion/restoration and account history. Account/role management remains administrator-only. Employee access uses the existing app-web login and HttpOnly session endpoints; every construction operation is still authorized by the backend.

Browser authentication uses the existing HttpOnly app cookie (one sign-in may be needed after updating an older admin-only panel); tokens and passwords are not persisted in localStorage. New/reset passwords appear temporarily in memory for handover and can be dismissed. Existing passwords cannot be retrieved.

Suspension or deletion stops API access immediately; client detection follows the next request or 15-second account check. An offline device cannot receive immediate suspension.

Verification (27 December 2026): TypeScript and production build passed. In-memory HTTP checks covered administrator/employee cookie sign-in, admin-only account APIs, assigned sites, submissions, denied cross-site/approval actions, record reload and suspension. Browser visual verification remains pending because the browser automation host was unavailable. No separate user-web application or new backend routes are required.

Mobile registers now display stacked labelled record blocks below 720px, with desktop tables retained. The module selector replaces wrapped module buttons on small screens. Use Add expense (or the equivalent module action) from All sites to open a form with a required, permission-filtered site selector; a sole eligible site is preselected. Site-specific uploads retain their selected site. TypeScript and the production build passed; visual browser/device verification remains pending because browser automation was unavailable.

Direct photo capture is available for receipts, documents/drawings, DPR/procurement site photos, custom attachments and receipt/revision attachments. Take photo opens a rear-camera-preferred live preview with video only (no microphone); capture creates a JPEG and attaches it to the current form. Camera streams stop on close, backgrounding or form removal. A device-photo-picker fallback and normal uploads remain available. Photos are uploaded through the existing authenticated API only when saving. TypeScript/production build passed; real-device camera permissions and capture remain unverified. Live browser camera access requires a secure context such as HTTPS or localhost ([browser requirements](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)).
