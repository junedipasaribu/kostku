import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import ts from "typescript";

const source = await readFile(new URL("../src/lib/safe-values.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ES2022, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { safeAssetUrl, whatsappDigits } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

test("safeAssetUrl accepts local paths and https URLs", () => {
  assert.equal(safeAssetUrl("/api/uploads/rooms/room-1.jpg"), "/api/uploads/rooms/room-1.jpg");
  assert.equal(safeAssetUrl("https://images.unsplash.com/a.jpg"), "https://images.unsplash.com/a.jpg");
  assert.equal(safeAssetUrl(""), "");
  assert.equal(safeAssetUrl(undefined), "");
});

test("safeAssetUrl rejects dangerous or ambiguous values", () => {
  for (const value of ["javascript:alert(1)", "data:text/html,x", "//evil.example/x.png", "http://example.com/x.png", "/\\evil.example", "https://u:p@example.com/x", "/a b", 42, "/" + "a".repeat(1001)]) {
    assert.equal(safeAssetUrl(value), null, String(value));
  }
});

test("whatsappDigits strips everything except digits", () => {
  assert.equal(whatsappDigits("+62 812-3456/../?x=1"), "6281234561");
  assert.equal(whatsappDigits(null), "");
});
