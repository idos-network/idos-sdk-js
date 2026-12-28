import { beforeEach, describe, expect, it, vi } from "vitest";

import { isKeyResetAllowed, spendKeyResetAllowance } from "./key-reset-allowlist.server";

const { db, getDb } = vi.hoisted(() => {
  // Just enough of postgres.js for the queries this module runs.
  const db = {
    rows: new Set<string>(),
    log: [] as string[],
  };
  const run =
    (rows: Set<string>) =>
    async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const text = strings.join("?").replace(/\s+/g, " ").trim();
      const userId = String(values[0]);
      db.log.push(text);
      if (text.startsWith("SELECT")) return rows.has(userId) ? [{ user_id: userId }] : [];
      if (text.startsWith("DELETE")) rows.delete(userId);
      return [];
    };
  const sql = Object.assign(run(db.rows), {
    begin: async <T>(fn: (tx: unknown) => Promise<T>) => {
      const staged = new Set(db.rows);
      const result = await fn(run(staged));
      db.rows.clear();
      for (const row of staged) db.rows.add(row);
      return result;
    },
  });
  return { db, getDb: vi.fn(() => sql as unknown) };
});

vi.mock("@/core/db.server", () => ({ getDb }));

const USER_ID = "4b0f2c2e-8f3c-4e57-9c39-2f7d7f3f0a11";

describe("key reset allowlist", () => {
  beforeEach(() => {
    db.rows.clear();
    db.rows.add(USER_ID);
    db.log.length = 0;
  });

  it("tells whether a profile is listed", async () => {
    expect(await isKeyResetAllowed(USER_ID)).toBe(true);
    expect(await isKeyResetAllowed("8a5e8a3a-1111-4c1e-9d3a-0a7b5f9e2c22")).toBe(false);
  });

  it("locks the row, runs the reset and then removes the profile", async () => {
    const reset = vi.fn(async () => {});

    expect(await spendKeyResetAllowance(USER_ID, reset)).toBe(true);
    expect(reset).toHaveBeenCalledOnce();
    expect(db.rows.has(USER_ID)).toBe(false);
    expect(db.log[0]).toMatch(/FOR UPDATE$/);
    expect(db.log[1]).toMatch(/^DELETE/);
  });

  it("does not run the reset for a profile that is not listed", async () => {
    db.rows.clear();
    const reset = vi.fn(async () => {});

    expect(await spendKeyResetAllowance(USER_ID, reset)).toBe(false);
    expect(reset).not.toHaveBeenCalled();
  });

  it("keeps the profile listed when the reset fails", async () => {
    await expect(
      spendKeyResetAllowance(USER_ID, async () => {
        throw new Error("tx failed");
      }),
    ).rejects.toThrow("tx failed");
    expect(db.rows.has(USER_ID)).toBe(true);
  });

  it("allows nothing without a database", async () => {
    getDb.mockReturnValueOnce(undefined).mockReturnValueOnce(undefined);
    const reset = vi.fn(async () => {});

    expect(await isKeyResetAllowed(USER_ID)).toBe(false);
    expect(await spendKeyResetAllowance(USER_ID, reset)).toBe(false);
    expect(reset).not.toHaveBeenCalled();
  });
});
