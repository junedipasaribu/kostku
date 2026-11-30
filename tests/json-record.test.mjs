import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/json-record.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const helperUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`;
const { asJsonRecord } = await import(helperUrl);

test("accepts JSON objects as records", () => {
  assert.deepEqual(asJsonRecord({ roomNumber: "101" }), { roomNumber: "101" });
});

test("rejects arrays and non-object JSON values", () => {
  assert.equal(asJsonRecord([]), null);
  assert.equal(asJsonRecord(null), null);
  assert.equal(asJsonRecord("room"), null);
  assert.equal(asJsonRecord(101), null);
  assert.equal(asJsonRecord(true), null);
});
