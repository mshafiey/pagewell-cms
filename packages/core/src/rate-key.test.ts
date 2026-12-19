import { describe, expect, it } from "vitest";
import { ipRateKey } from "./rate-key.js";

describe("ipRateKey", () => {
  it("keeps IPv4 as is", () => {
    expect(ipRateKey("203.0.113.7")).toBe("203.0.113.7");
  });

  it("groups IPv6 by /64, whatever the spelling", () => {
    const key = "2001:db8:0:1::/64";
    expect(ipRateKey("2001:db8:0:1::1")).toBe(key);
    expect(ipRateKey("2001:DB8:0000:0001:aaaa:bbbb:cccc:dddd")).toBe(key);
    expect(ipRateKey("2001:db8:0:1:ffff::")).toBe(key);
    expect(ipRateKey("2001:db8:0:2::1")).not.toBe(key);
    expect(ipRateKey("::1")).toBe("0:0:0:0::/64");
  });

  it("puts a missing IP in one bucket", () => {
    expect(ipRateKey(undefined)).toBe("unknown");
  });
});
