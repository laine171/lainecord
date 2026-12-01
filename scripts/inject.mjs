/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Usage: node scripts/inject.mjs <status|install|uninstall> [--branch stable|ptb|canary]

import { execFileSync } from "child_process";
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "fs";
import { join, resolve } from "path";

const { name } = JSON.parse(readFileSync(resolve(import.meta.dirname, "../branding.json"), "utf-8"));
const patcher = resolve(import.meta.dirname, "../dist/patcher.js");
const BRANCHES = { stable: "Discord", ptb: "DiscordPTB", canary: "DiscordCanary" };

const [action = "status", ...rest] = process.argv.slice(2);
const branchIdx = rest.indexOf("--branch");
const branch = branchIdx === -1 ? null : rest[branchIdx + 1];

function fail(message) {
    console.error(message);
    process.exit(1);
}

// DISCORD_ROOT is only for testing against a fake install
const base = process.env.DISCORD_ROOT ?? process.env.LOCALAPPDATA;

const compareVersions = (a, b) => a.localeCompare(b, undefined, { numeric: true });

function findResources(folder) {
    const root = join(base, folder);
    if (!existsSync(root)) return null;
    const latest = readdirSync(root)
        .filter(d => d.startsWith("app-") && existsSync(join(root, d, "resources", "app.asar")))
        .sort(compareVersions)
        .at(-1);
    return latest ? join(root, latest, "resources") : null;
}

function makeAsar(files) {
    let offset = 0;
    const header = { files: {} };
    for (const [file, content] of Object.entries(files)) {
        const size = Buffer.byteLength(content);
        header.files[file] = { size, offset: String(offset) };
        offset += size;
    }
    const json = Buffer.from(JSON.stringify(header));
    const padded = Math.ceil(json.length / 4) * 4;
    const buf = Buffer.alloc(16 + padded);
    buf.writeUInt32LE(4, 0);
    buf.writeUInt32LE(padded + 8, 4);
    buf.writeUInt32LE(padded + 4, 8);
    buf.writeUInt32LE(json.length, 12);
    json.copy(buf, 16);
    return Buffer.concat([buf, ...Object.values(files).map(c => Buffer.from(c))]);
}

function getState(resources) {
    const asar = readFileSync(join(resources, "app.asar"));
    if (asar.includes(JSON.stringify(patcher))) return "ours";
    if (existsSync(join(resources, "_app.asar"))) return "other mod";
    return "unmodified";
}

function assertClosed(folder) {
    if (process.env.DISCORD_ROOT) return;
    const list = execFileSync("tasklist", ["/FI", `IMAGENAME eq ${folder}.exe`, "/NH"], { encoding: "utf-8" });
    if (list.toLowerCase().includes(folder.toLowerCase() + ".exe"))
        fail(`${folder} is running. Fully quit it from the system tray first.`);
}

function install(resources) {
    const app = join(resources, "app.asar");
    const state = getState(resources);
    if (state === "ours") return console.log("Already installed.");

    const backup = join(resources, state === "unmodified" ? "_app.asar" : "app.asar.previous-mod");
    const shim = makeAsar({
        "index.js": `require(${JSON.stringify(patcher)})`,
        "package.json": JSON.stringify({ name: "discord", main: "index.js" })
    });

    renameSync(app, backup);
    try {
        writeFileSync(app, shim);
    } catch (err) {
        rmSync(app, { force: true });
        renameSync(backup, app);
        throw err;
    }
    console.log(`Installed ${name}.${state === "unmodified" ? "" : " Your previous mod will be restored on uninstall."}`);
}

function uninstall(resources) {
    if (getState(resources) !== "ours") return console.log(`${name} is not installed here.`);

    const app = join(resources, "app.asar");
    const previous = join(resources, "app.asar.previous-mod");
    const restore = existsSync(previous) ? previous : join(resources, "_app.asar");
    if (!existsSync(restore)) fail("Nothing to restore. Reinstall Discord instead.");

    rmSync(app);
    renameSync(restore, app);
    console.log(restore === previous ? "Restored your previous mod." : "Restored unmodified Discord.");
}

if (process.platform !== "win32") fail("This script only supports Windows.");
if (!["status", "install", "uninstall"].includes(action)) fail(`Unknown action ${action}`);

if (action === "status") {
    for (const [key, folder] of Object.entries(BRANCHES)) {
        const resources = findResources(folder);
        if (resources) console.log(`${key}: ${getState(resources)} (${resources})`);
    }
} else {
    if (!branch || !Object.hasOwn(BRANCHES, branch)) fail("Choose one with --branch stable, ptb or canary");
    const resources = findResources(BRANCHES[branch]) ?? fail(`Discord ${branch} was not found.`);
    if (action === "install" && !existsSync(patcher)) fail("Not built yet. Run pnpm build first.");
    assertClosed(BRANCHES[branch]);
    if (action === "install") install(resources);
    else uninstall(resources);
}
