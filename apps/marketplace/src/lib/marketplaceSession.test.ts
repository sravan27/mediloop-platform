import { describe, expect, it } from "vitest";
import {
  MARKETPLACE_SESSION_COOKIE,
  marketplaceSessionCookieOptions,
} from "./marketplaceSession";

describe("marketplaceSession cookie", () => {
  it("uses httpOnly lax host-only options", () => {
    const opts = marketplaceSessionCookieOptions(86400);
    expect(opts.httpOnly).toBe(true);
    expect(opts.sameSite).toBe("lax");
    expect(opts.path).toBe("/");
    expect(opts.maxAge).toBe(86400);
    expect(MARKETPLACE_SESSION_COOKIE).toBe("mediloop_marketplace_session");
    expect("domain" in opts).toBe(false);
  });
});
