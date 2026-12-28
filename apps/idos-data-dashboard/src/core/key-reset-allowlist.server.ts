import { getDb } from "@/core/db.server";

/** Whether the profile may set up a new key. False when the dashboard has no database. */
export async function isKeyResetAllowed(userId: string): Promise<boolean> {
  const sql = getDb();
  if (!sql) return false;

  const rows = await sql`SELECT 1 FROM key_reset_allowlist WHERE user_id = ${userId}`;
  return rows.length > 0;
}

/**
 * Runs `reset` while holding the profile's allowance, and uses the allowance up only when
 * `reset` succeeds. The row stays locked meanwhile, so two requests can't both reset the key.
 *
 * @returns false, without running `reset`, when the profile has no allowance.
 */
export async function spendKeyResetAllowance(
  userId: string,
  reset: () => Promise<void>,
): Promise<boolean> {
  const sql = getDb();
  if (!sql) return false;

  return sql.begin(async (tx) => {
    const rows = await tx`
      SELECT user_id FROM key_reset_allowlist WHERE user_id = ${userId} FOR UPDATE
    `;
    if (rows.length === 0) return false;

    await reset();
    await tx`DELETE FROM key_reset_allowlist WHERE user_id = ${userId}`;
    return true;
  });
}
