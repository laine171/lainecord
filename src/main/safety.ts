/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { CLIENT_VERSION } from "@shared/branding";
import { IpcEvents } from "@shared/IpcEvents";
import { app, ipcMain } from "electron";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "original-fs";
import { join } from "path";

import { DATA_DIR } from "./utils/constants";

/*
 * Every start counts as failed until the page reports that Discord is up and running.
 * After a few failed starts in a row, plugins and themes stay off for one session.
 */

export interface BootInfo {
    safeMode: boolean;
    /** Of the part that only changes when the whole app restarts */
    version?: string;
    /** The update that was undone because it didn't start */
    undone?: string;
}

interface BootState {
    failed: number;
    /** The update that hasn't proven itself yet */
    pending?: string;
    /** Never install this one again */
    skip?: string;
    undone?: string;
    forceSafe?: boolean;
}

const FAILS_BEFORE_UNDO = 2;
const FAILS_BEFORE_SAFE_MODE = 3;

const FILE = join(DATA_DIR, "boot.json");

export function readBootState(): BootState {
    try {
        const state = JSON.parse(readFileSync(FILE, "utf-8"));
        return { ...state, failed: Number(state.failed) || 0 };
    } catch {
        return { failed: 0 };
    }
}

export function writeBootState(state: BootState) {
    try {
        mkdirSync(DATA_DIR, { recursive: true });
        writeFileSync(FILE + ".new", JSON.stringify(state));
        renameSync(FILE + ".new", FILE);
    } catch (e) {
        console.error("[Safety] Failed to save the boot state", e);
    }
}

const getOldFiles = () => readdirSync(__dirname).filter(f => f.endsWith(".old"));

/** Puts the files from before the last update back */
function undoUpdate() {
    const old = getOldFiles();
    for (const file of old) renameSync(join(__dirname, file), join(__dirname, file.slice(0, -".old".length)));
    return old.length > 0;
}

function removeOldFiles() {
    try {
        for (const file of getOldFiles()) rmSync(join(__dirname, file), { force: true });
    } catch (e) {
        console.error("[Safety] Failed to remove old files", e);
    }
}

/** @returns false if the app is about to restart, so nothing else should load */
export function initSafety() {
    const state = readBootState();

    if (state.pending === CLIENT_VERSION && state.failed >= FAILS_BEFORE_UNDO && existsSync(join(__dirname, "patcher.js.old"))) {
        try {
            if (undoUpdate()) {
                console.warn(`[Safety] Undoing the update to ${CLIENT_VERSION}`);
                writeBootState({ failed: 0, skip: CLIENT_VERSION, undone: CLIENT_VERSION });
                app.relaunch();
                app.exit();
                return false;
            }
        } catch (e) {
            console.error("[Safety] Failed to undo the update", e);
        }
    }

    // The loader already put the old files back, because the update couldn't even load
    if (state.pending && state.pending !== CLIENT_VERSION) {
        state.undone = state.skip = state.pending;
        state.pending = undefined;
    }

    const info: BootInfo = {
        safeMode: !!state.forceSafe || state.failed >= FAILS_BEFORE_SAFE_MODE,
        undone: state.undone,
        version: CLIENT_VERSION
    };
    // Safe mode lasts for one start. A start that fails even there keeps it on
    writeBootState({ ...state, failed: state.failed + 1, forceSafe: undefined, undone: undefined });

    // Read by the preload script. Unlike a synchronous call, this is fine if the app wasn't restarted since an update
    process.env.LAINECORD_BOOT = JSON.stringify(info);

    ipcMain.handle(IpcEvents.SAFETY_HEALTHY, () => {
        const now = readBootState();
        // An update that was installed while this version was running hasn't started yet
        const proven = !now.pending || now.pending === CLIENT_VERSION;
        writeBootState({ ...now, failed: 0, pending: proven ? undefined : now.pending });
        if (proven) removeOldFiles();
    });
    ipcMain.handle(IpcEvents.SAFETY_RESTART, (_, safe: boolean) => {
        writeBootState({ ...readBootState(), failed: 0, forceSafe: !!safe || undefined });
        app.relaunch();
        app.exit();
    });
    return true;
}
