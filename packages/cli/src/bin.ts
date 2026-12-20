#!/usr/bin/env node
import { run } from "./cli.js";
import { CliError } from "./config.js";

const debug = process.argv.includes("--debug");
const argv = process.argv.slice(2).filter((arg) => arg !== "--debug");

run(argv, process.cwd(), (line) => console.log(line)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    // A message and one next step; the stack only with --debug.
    console.error(debug ? error : (error as Error).message);
    process.exitCode = error instanceof CliError ? error.code : 1;
  },
);
