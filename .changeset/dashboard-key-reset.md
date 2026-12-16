---
"data-dashboard": minor
---

Key reset for flagged profiles, and restoring a credential from its issuer.

When the enclave finds no key stored for an MPC profile, the dashboard shows a screen to set up a new one. Profiles listed in the dashboard's database may do it once: the user signs in with their wallet, the enclave creates the key, and the server writes it as the profile's inserter. Other profiles get a support contact. After the reset, the dashboard offers to delete credentials the new key can't open, and stores a credential again when its issuer can restore it. Each step can run again at the next login.

New optional server variables: `DATABASE_URL` (the reset list, one table created from `db/key-reset-allowlist.sql`), `RELAY_URL` and `RELAY_API_KEY` (credential restore).
