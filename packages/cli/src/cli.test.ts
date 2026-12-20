import { describe, expect, it } from "vitest";
import { parseCommand, run, USAGE } from "./cli.js";
import { lines } from "./cli.test-utils.js";

describe("pagewell command line", () => {
  it("prints the usage with no command or with --help", async () => {
    const printed = lines();
    expect(await run([], "/nowhere", printed.out, {})).toBe(0);
    expect(printed.all).toEqual([USAGE]);
    expect(parseCommand(["doctor", "--help"])).toBe("help");
  });

  it("joins words of a command and reads its flags", () => {
    expect(parseCommand(["jobs", "run"])).toEqual({ name: "jobs run", json: false });
    expect(parseCommand(["dev", "--port", "4000"])).toEqual({ name: "dev", json: false, port: "4000" });
    expect(parseCommand(["reset-owner", "--username", "ana"])).toMatchObject({ username: "ana" });
  });

  it("exits 2 on an unknown flag or command", async () => {
    expect(() => parseCommand(["doctor", "--colour"])).toThrow(expect.objectContaining({ code: 2 }));
    await expect(run(["deploy"], "/nowhere", lines().out, {})).rejects.toMatchObject({
      code: 2,
      message: expect.stringMatching(/^Unknown command "deploy"/),
    });
  });
});
