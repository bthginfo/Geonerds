import { describe, expect, it, vi } from "vitest";
import { prepareOnce, schemaKey } from "./schema-marker";

type Sql = Parameters<typeof prepareOnce>[0];

function fakeDb() {
  let keys: Set<unknown> | null = null;
  const state = { fail: "" };
  const sql = async (parts: TemplateStringsArray, ...values: unknown[]) => {
    const text = parts.join("?");
    if (state.fail) throw Object.assign(new Error("down"), { code: state.fail });
    if (text.startsWith("CREATE TABLE")) { keys ??= new Set(); return []; }
    if (!keys) throw Object.assign(new Error("missing table"), { code: "42P01" });
    if (text.startsWith("INSERT")) { keys.add(values[0]); return []; }
    return keys.has(values[0]) ? [{}] : [];
  };
  return { sql: sql as unknown as Sql, state };
}

describe("schema marker", () => {
  it("runs the setup once per deployment and again for the next one", async () => {
    const { sql } = fakeDb();
    const setup = vi.fn(async () => {});
    await prepareOnce(sql, "production:a", setup);
    await prepareOnce(sql, "production:a", setup);
    expect(setup).toHaveBeenCalledTimes(1);
    await prepareOnce(sql, "production:b", setup);
    expect(setup).toHaveBeenCalledTimes(2);
  });

  it("retries a setup that failed", async () => {
    const { sql } = fakeDb();
    const setup = vi.fn(async () => {}).mockRejectedValueOnce(new Error("lost connection"));
    await expect(prepareOnce(sql, "production:a", setup)).rejects.toThrow("lost connection");
    await prepareOnce(sql, "production:a", setup);
    expect(setup).toHaveBeenCalledTimes(2);
  });

  it("does not mistake an unreachable database for a missing marker", async () => {
    const { sql, state } = fakeDb();
    state.fail = "CONNECT_TIMEOUT";
    const setup = vi.fn(async () => {});
    await expect(prepareOnce(sql, "production:a", setup)).rejects.toThrow("down");
    expect(setup).not.toHaveBeenCalled();
  });

  it("always runs the setup without a deployment id", async () => {
    const { sql } = fakeDb();
    const setup = vi.fn(async () => {});
    await prepareOnce(sql, "", setup);
    await prepareOnce(sql, "", setup);
    expect(setup).toHaveBeenCalledTimes(2);
  });

  it("keeps preview and production apart", () => {
    expect(schemaKey({ VERCEL_ENV: "production", VERCEL_GIT_COMMIT_SHA: "a" })).not.toBe(schemaKey({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_SHA: "a" }));
    expect(schemaKey({})).toBe("");
  });
});
