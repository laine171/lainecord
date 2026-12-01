/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { readBootState, writeBootState } from "@main/safety";
import { RendererSettings } from "@main/settings";
import { fetchBuffer } from "@main/utils/http";
import { CLIENT_VERSION, UPDATE_KEY } from "@shared/branding";
import { createHash, createPublicKey, verify } from "crypto";
import { existsSync, readFileSync, renameSync, rmSync, writeFileSync } from "original-fs";
import { join } from "path";

import gitRemote from "~git-remote";

import type { UpdateData, Updater } from ".";

/*
 * Updates come from the releases of the GitHub repository. The list of files is signed,
 * so nobody without the private key can ship code, even with access to the repository.
 */

interface Manifest {
    version: string;
    notes: string[];
    files: Record<string, { sha256: string; size: number; }>;
}

const REQUIRED = ["patcher.js", "preload.js", "renderer.js", "renderer.css"];
const ALLOWED = [...REQUIRED, "patcher.js.LEGAL.txt", "renderer.js.LEGAL.txt", "LICENSE.txt"];
const MAX_SIZE = 20 * 1024 * 1024;

const REPO = `https://github.com/${gitRemote}`;
const signal = () => AbortSignal.timeout(60_000);

let manifest: Manifest | null = null;
let downloads: [name: string, content: Buffer][] = [];
let installed = CLIENT_VERSION;
let isBeta = false;

function isNewer(a: string, b: string) {
    const [x, y] = [a, b].map(v => v.split(".").map(Number));
    for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
}

/** The files may be newer than what is running, if the installer was used since */
function getInstalledVersion() {
    try {
        const onDisk = /version:\s*"(\d+\.\d+\.\d+)",\s*repo:/.exec(readFileSync(join(__dirname, "patcher.js"), "utf-8"))?.[1];
        if (onDisk && isNewer(onDisk, installed)) return onDisk;
    } catch { }
    return installed;
}

function parseManifest(content: Buffer, signature: Buffer): Manifest {
    const key = createPublicKey({ key: Buffer.from(UPDATE_KEY, "base64"), format: "der", type: "spki" });
    if (!verify(null, content, key, Buffer.from(signature.toString("utf-8").trim(), "base64")))
        throw new Error("This update isn't signed correctly, so it wasn't installed.");

    const data = JSON.parse(content.toString("utf-8")) as Manifest;
    const names = Object.keys(data.files);
    if (!/^\d+\.\d+\.\d+$/.test(data.version) || REQUIRED.some(f => !names.includes(f)) || names.some(f => !ALLOWED.includes(f)))
        throw new Error("This update is incomplete.");
    return data;
}

async function fetchManifest(base: string) {
    const [content, signature] = await Promise.all([
        fetchBuffer(`${base}/update.json`, { signal: signal() }),
        fetchBuffer(`${base}/update.json.sig`, { signal: signal() })
    ]);
    return parseManifest(content, signature);
}

async function check() {
    let latest = await fetchManifest(`${REPO}/releases/latest/download`);
    isBeta = false;

    if (RendererSettings.store.betaUpdates) {
        // There is often no beta, and that must not get in the way of regular updates
        const beta = await fetchManifest(`${REPO}/releases/download/beta`).catch(() => null);
        if (beta && isNewer(beta.version, latest.version) && readBootState().skip !== beta.version) {
            latest = beta;
            isBeta = true;
        }
    }

    const wanted = isNewer(latest.version, getInstalledVersion()) && readBootState().skip !== latest.version;
    return manifest = wanted ? latest : null;
}

const ReleaseUpdater: Updater = {
    getRepo: async () => REPO,

    async listUpdates(): Promise<UpdateData[]> {
        const latest = await check();
        if (!latest) return [];
        const notes = latest.notes.length ? latest.notes : ["Fixes and improvements"];
        return notes.map(message => ({ hash: latest.version, author: isBeta ? "beta" : "", message }));
    },

    async fetchUpdate() {
        const latest = await check();
        if (!latest) return false;

        downloads = await Promise.all(Object.entries(latest.files).map(async ([name, { sha256, size }]) => {
            if (size > MAX_SIZE) throw new Error("This update is too big.");
            const content = await fetchBuffer(`${REPO}/releases/download/v${latest.version}/${name}`, { signal: signal() });
            if (content.length !== size || createHash("sha256").update(content).digest("hex") !== sha256)
                throw new Error("The update didn't download correctly. Try again later.");
            return [name, content] as [string, Buffer];
        }));
        return true;
    },

    async applyUpdate() {
        if (!manifest || !downloads.length) return false;
        const { version } = manifest;

        // Everything is written before anything is replaced, so a full disk can't leave half an update
        const path = (name: string) => join(__dirname, name);
        for (const [name, content] of downloads) writeFileSync(path(name + ".new"), content);

        // Keep the version that is known to work if several updates arrive before a restart
        const keepOld = existsSync(path("patcher.js.old"));
        const done: string[] = [];
        try {
            for (const [name] of downloads) {
                if (!keepOld && existsSync(path(name))) renameSync(path(name), path(name + ".old"));
                done.push(name);
                renameSync(path(name + ".new"), path(name));
            }
        } catch (e) {
            if (!keepOld) for (const name of done) if (existsSync(path(name + ".old"))) renameSync(path(name + ".old"), path(name));
            for (const [name] of downloads) rmSync(path(name + ".new"), { force: true });
            throw e;
        }

        writeBootState({ ...readBootState(), pending: version });
        installed = version;
        manifest = null;
        downloads = [];
        return true;
    }
};

export default ReleaseUpdater;
