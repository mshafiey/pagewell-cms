import { IdSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { createIds, seqIds, ulid } from "./ids.js";

const zeros = new Uint8Array(16);

describe("ulid", () => {
  it("is 26 Crockford base32 chars", () => {
    expect(createIds().newId()).toMatch(/^[0-9A-HJKMNP-TV-Z]{26}$/);
  });

  it("encodes the time in the first 10 chars (spec example)", () => {
    expect(ulid(1469918176385, zeros).slice(0, 10)).toBe("01ARYZ6S41");
  });

  it("sorts by time as plain text", () => {
    const max = new Uint8Array(16).fill(31);
    expect(ulid(1000, max) < ulid(1001, zeros)).toBe(true);
  });

  it("gives different ids in the same millisecond", () => {
    const ids = createIds(() => 5);
    expect(ids.newId()).not.toBe(ids.newId());
  });

  it("rejects a time outside 48 bits", () => {
    expect(() => ulid(-1, zeros)).toThrow(RangeError);
    expect(() => ulid(1.5, zeros)).toThrow(RangeError);
    expect(() => ulid(2 ** 48, zeros)).toThrow(RangeError);
  });

  it("rejects too few random bytes", () => {
    expect(() => ulid(1, new Uint8Array(4))).toThrow(RangeError);
  });
});

describe("seqIds", () => {
  it("gives valid ULIDs that sort in the order they were made", () => {
    const ids = seqIds();
    const made = [ids.newId(), ids.newId(), ids.newId()];
    for (const id of made) expect(IdSchema.safeParse(id).success).toBe(true);
    expect([...made].sort()).toEqual(made);
    expect(new Set(made).size).toBe(3);
  });

  it("gives the same ids on every run", () => {
    expect(seqIds().newId()).toBe(seqIds().newId());
  });
});
