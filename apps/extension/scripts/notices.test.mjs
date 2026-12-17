import { test } from "node:test";
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

function check(dir) {
  return spawnSync(process.execPath, ["scripts/notices.mjs", "--check", dir], { encoding: "utf8" });
}

test("distribution checks reject incomplete or altered notices", t => {
  const temp = mkdtempSync(join(tmpdir(), "sco-notices-"));
  t.after(() => rmSync(temp, { recursive: true, force: true }));
  cpSync("dist", temp, { recursive: true });
  assert.equal(check(temp).status, 0);
  for (const file of ["LICENSE", "THIRD_PARTY_NOTICES.md", "licenses.json"]) {
    const path = join(temp, file);
    const original = readFileSync(path);
    rmSync(path);
    assert.equal(check(temp).status, 1, file);
    writeFileSync(path, file === "licenses.json" ? "[]" : "incomplete");
    assert.equal(check(temp).status, 1, file);
    writeFileSync(path, original);
  }
  const path = join(temp, "licenses.json");
  const inventory = JSON.parse(readFileSync(path, "utf8"));
  inventory[0].text = "Copyright only";
  writeFileSync(path, JSON.stringify(inventory));
  assert.equal(check(temp).status, 1);
});
