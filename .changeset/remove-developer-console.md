---
"data-dashboard": minor
---

Remove the developer console (`/developer` pages, its login, keys, journeys, terms and credentials API routes) and the Postgres database it used. The app no longer needs `DATABASE_URL`, `RELAY_URL`, `RELAY_API_KEY`, `PRISMA_FIELD_ENCRYPTION_KEY` or `VITE_DEVELOPER_CONSOLE_IDOS_NODE_URL`.
