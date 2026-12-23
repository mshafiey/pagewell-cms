import { stdin, stdout } from "node:process";
import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { CliError } from "./config.js";

/** Asks one question. With `hidden`, what is typed or pasted never shows. */
export type Ask = (question: string, options?: { hidden?: boolean }) => Promise<string>;

export const askInTerminal: Ask = (question, { hidden = false } = {}) => {
  if (!stdin.isTTY) throw new CliError(1, "This command asks questions: run it yourself in a terminal.");
  stdout.write(question);
  const silent = new Writable({ write: (_chunk, _encoding, done) => done() });
  const reader = createInterface({ input: stdin, output: hidden ? silent : stdout, terminal: hidden });
  return new Promise((done, fail) => {
    reader.once("close", () => fail(new CliError(1, "No answer. Nothing was changed.")));
    reader.question("", (answer) => {
      done(answer.trim());
      reader.close();
      if (hidden) stdout.write("\n");
    });
  });
};
