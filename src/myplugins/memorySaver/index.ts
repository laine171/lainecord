/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";

/** Minimized or in the tray this long, then memory is given back */
const HIDDEN_WAIT = 20_000;
/** Another window in front this long */
const AWAY_WAIT = 3 * 60_000;
/** Freeing makes Discord load pictures again, so not too often */
const MIN_GAP = 2 * 60_000;

let timer = 0;
let lastFreed = 0;

export function freeMemory() {
    const now = Date.now();
    if (now - lastFreed < MIN_GAP) return false;
    lastFreed = now;
    try {
        // Older installs don't have it until Discord restarts
        VencordNative.native.freeMemory?.();
        return true;
    } catch {
        return false;
    }
}

const later = (ms: number) => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
        if (document.hidden || !document.hasFocus()) freeMemory();
    }, ms);
};

const onVisibility = () => document.hidden ? later(HIDDEN_WAIT) : clearTimeout(timer);
const onBlur = () => !document.hidden && later(AWAY_WAIT);
const onFocus = () => clearTimeout(timer);

export default definePlugin({
    name: "MemorySaver",
    description: "Gives memory back while Discord is minimized or in the background, so other apps and games have more",
    tags: ["Utility"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,

    start() {
        document.addEventListener("visibilitychange", onVisibility);
        window.addEventListener("blur", onBlur);
        window.addEventListener("focus", onFocus);
    },

    stop() {
        clearTimeout(timer);
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("blur", onBlur);
        window.removeEventListener("focus", onFocus);
    }
});
