/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Usage: node scripts/buildInstaller.mjs
// Creates release/LainecordSetup.exe and release/Lainecord-source.zip

import { execFileSync } from "child_process";
import { createHash, createPrivateKey, createPublicKey, sign } from "crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join, resolve } from "path";

const root = resolve(import.meta.dirname, "..");
const release = join(root, "release");
const staging = join(release, "staging");
const framework = join(process.env.WINDIR, "Microsoft.NET", "Framework64", "v4.0.30319");

const run = (file, args) => execFileSync(file, args, { cwd: root, stdio: ["ignore", "inherit", "inherit"] });
const build = (...args) => execFileSync("node", ["--require=./scripts/suppressExperimentalWarnings.js", "scripts/build/build.mjs", ...args], { cwd: root, stdio: ["ignore", "ignore", "inherit"] });

rmSync(staging, { recursive: true, force: true });
mkdirSync(staging, { recursive: true });

const files = ["patcher.js", "preload.js", "renderer.js", "renderer.css", "patcher.js.LEGAL.txt", "renderer.js.LEGAL.txt"];
build("--standalone");
try {
    for (const file of files) {
        // Source maps aren't shipped, so don't point to them
        const content = readFileSync(join(root, "dist", file), "utf-8").replace(/\n?\/\/# sourceMappingURL=.*$/m, "");
        writeFileSync(join(staging, file), content);
    }
} finally {
    // This folder may be in use by a development install
    build();
}
copyFileSync(join(root, "LICENSE"), join(staging, "LICENSE.txt"));

run("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", "installer/make-logo.ps1", "-OutDir", staging]);

const branding = JSON.parse(readFileSync(join(root, "branding.json"), "utf-8"));
const version = join(staging, "Version.cs");
writeFileSync(version, `[assembly: System.Reflection.AssemblyVersion("${branding.version}.0")]\n[assembly: System.Reflection.AssemblyFileVersion("${branding.version}.0")]\n`);

const references = ["PresentationFramework", "PresentationCore", "WindowsBase"].map(n => `/reference:${join(framework, "WPF", n + ".dll")}`);
run(join(framework, "csc.exe"), [
    "/nologo", "/target:winexe", "/optimize+", "/platform:anycpu", "/warn:4",
    `/out:${join(release, "LainecordSetup.exe")}`,
    `/win32icon:${join(staging, "logo.ico")}`,
    "/win32manifest:installer\\app.manifest",
    ...references, `/reference:${join(framework, "System.Xaml.dll")}`,
    ...[...files, "LICENSE.txt"].map(f => `/resource:${join(staging, f)},payload.${f}`),
    `/resource:${join(staging, "logo.png")},logo.png`,
    "installer\\Installer.cs", "installer\\UI.cs", version
]);

// What installed copies download. Signed with a key that stays on the PC of whoever makes releases
const keyFile = process.env.LAINECORD_UPDATE_KEY ?? join(root, "..", "lainecord-keys", "update-key.pem");
const update = join(release, "update");
rmSync(update, { recursive: true, force: true });
if (existsSync(keyFile)) {
    mkdirSync(update);
    const notes = readFileSync(join(root, "installer", "notes.txt"), "utf-8").split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const manifest = { version: branding.version, notes, files: {} };
    for (const file of [...files, "LICENSE.txt"]) {
        const content = readFileSync(join(staging, file));
        manifest.files[file] = { sha256: createHash("sha256").update(content).digest("hex"), size: content.length };
        writeFileSync(join(update, file), content);
    }
    const content = Buffer.from(JSON.stringify(manifest, null, 4));
    const key = createPrivateKey(readFileSync(keyFile));
    const publicKey = createPublicKey(key).export({ format: "der", type: "spki" }).toString("base64");
    if (publicKey !== branding.updateKey) throw new Error("The update key doesn't match updateKey in branding.json");
    writeFileSync(join(update, "update.json"), content);
    writeFileSync(join(update, "update.json.sig"), sign(null, content, key).toString("base64"));
} else {
    console.warn("No update key found, so no update files were made. Run scripts/makeUpdateKey.mjs once");
}

// The license requires offering the source to everyone who gets the installer
const tracked = execFileSync("git", ["ls-files", "-co", "--exclude-standard", "-z"], { cwd: root, encoding: "utf-8" })
    .split("\0").filter(f => f && existsSync(join(root, f)));
const list = join(staging, "files.txt");
writeFileSync(list, tracked.join("\n"));
const zip = join(release, "Lainecord-source.zip");
rmSync(zip, { force: true });
run(join(process.env.WINDIR, "System32", "tar.exe"), ["-a", "-cf", zip, "-T", list]);

rmSync(staging, { recursive: true, force: true });
console.log("Done. See the release folder.");
