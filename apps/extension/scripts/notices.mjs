import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

const extension = fileURLToPath(new URL("../", import.meta.url));
const root = resolve(extension, "../..");
const dist = process.argv[2] === "--check" && process.argv[3]
  ? resolve(process.argv[3]) : resolve(extension, "dist");
const read = (dir, name) => readFileSync(resolve(dir, name), "utf8").replaceAll("\r\n", "\n");
const json = (dir, name) => JSON.parse(read(dir, name));
const mode = process.argv[2] ?? "--package";
assert.ok(["--package", "--check", "--preview"].includes(mode));

const lock = json(root, "package-lock.json").packages;
const version = json(extension, "package.json").version;
assert.equal(json(dist, "manifest.json").version, version, "Stale extension manifest");
assert.equal(lock["apps/extension"].version, version);

// Vite reports the node_modules packages in emitted chunks, including transitive imports.
const packages = json(dist, "licenses.json").sort((a, b) => a.name.localeCompare(b.name, "en"));
assert.deepEqual(packages.map(p => p.name), ["react", "react-dom", "scheduler"],
  "Bundle changed. Review all added or removed dependencies and their terms first.");
const lines = [
  "# Source Credibility Overlay extension — third-party notices", "",
  "Keep this file and LICENSE with the extension. The original extension code is covered by LICENSE.", "",
  "## React runtime", ""
];
for (const pkg of packages) {
  const path = "node_modules/" + pkg.name;
  assert.equal(pkg.version, lock[path].version, pkg.name);
  assert.equal(pkg.identifier, "MIT", pkg.name);
  assert.equal(lock[path].license, pkg.identifier, pkg.name);
  assert.ok(pkg.text?.includes("Copyright"), pkg.name);
  assert.equal(pkg.text, read(root, path + "/LICENSE").trim(), pkg.name);
  assert.equal(pkg.text, packages[0].text, "Split notices if the licenses differ");
  lines.push("- " + pkg.name + " " + pkg.version + " (MIT)");
}
lines.push("", "The following terms apply to each package listed above.", "", packages[0].text, "");

// Vite injects its modulepreload helper as a virtual module outside node_modules.
const vite = json(root, "node_modules/vite/package.json");
assert.equal(vite.version, lock["node_modules/vite"].version);
assert.equal(vite.license, "MIT");
const viteLicense = read(root, "node_modules/vite/LICENSE.md");
const begin = viteLicense.indexOf("\nMIT License\n");
const end = viteLicense.indexOf("\n# Licenses of bundled dependencies");
assert.ok(begin >= 0 && end > begin, "Review Vite license structure");
lines.push("## Vite " + vite.version + " modulepreload helper", "", viteLicense.slice(begin, end).trim(), "");
const notices = lines.join("\n");
if (mode === "--preview") {
  process.stdout.write(notices);
} else {
  assert.ok(read(root, "THIRD_PARTY_NOTICES.md") === notices,
    "Notice mismatch. Review node scripts/notices.mjs --preview from apps/extension.");
  const license = read(root, "LICENSE");
  assert.match(license, /MIT License[\s\S]*Copyright[\s\S]*Permission is hereby granted/);
  for (const [name, text] of [["LICENSE", license], ["THIRD_PARTY_NOTICES.md", notices]]) {
    if (mode === "--package") writeFileSync(resolve(dist, name), text);
    assert.ok(read(dist, name) === text, "Missing or altered " + name);
  }
  console.log("Verified extension " + version + " notices for React, React DOM, Scheduler and Vite.");
}
