import { index, layout, prefix, type RouteConfig, route } from "@react-router/dev/routes";

export default [
  layout("layouts/app.tsx", [
    layout("layouts/dashboard.tsx", [
      index("routes/index.tsx"),
      route("wallets", "routes/wallets.tsx"),
      route("shared-with-others", "routes/shared-with-others.tsx"),
      route("shared-with-me", "routes/shared-with-me.tsx"),
      route("settings", "routes/settings.tsx"),
      ...prefix("api", [
        route("profile", "routes/api/profile.ts"),
        route("session", "routes/api/session.ts"),
        route("wallet-sign-in", "routes/api/wallet-sign-in.ts"),
        route("key-reset", "routes/api/key-reset.ts"),
        route("credential-restore", "routes/api/credential-restore.ts"),
      ]),
    ]),
  ]),
] satisfies RouteConfig;
