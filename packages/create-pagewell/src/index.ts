#!/usr/bin/env node
import { CreateError, create } from "./create.js";

try {
  process.exitCode = create(process.argv.slice(2), (line) => console.log(line));
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = error instanceof CreateError ? error.code : 1;
}
