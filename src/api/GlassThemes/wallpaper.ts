/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { shrink } from "@api/ChatWallpapers";
import * as DataStore from "@api/DataStore";
import { Settings } from "@api/Settings";

const KEY = "GlassTheme_wallpaper";
let url: string | null = null;

function activateBlob(blob: Blob | null | undefined) {
    if (url) URL.revokeObjectURL(url);
    url = blob ? URL.createObjectURL(blob) : null;
}

export const getWallpaperUrl = () => Settings.glassTheme.wallpaper ? url : null;

export const getWallpaperBlob = () => DataStore.get<Blob>(KEY);

/** A big photo takes 50 MB or more once it is shown. Screen size is enough, and saves most of that */
async function smaller(blob: Blob) {
    try {
        const small = await shrink(blob);
        return small.size < blob.size || blob.type !== "image/webp" ? small : blob;
    } catch {
        return blob;
    }
}

export async function loadWallpaper() {
    if (url) return;
    let blob = await DataStore.get<Blob>(KEY);
    // Pictures chosen before they were made smaller, once
    if (blob && blob.type !== "image/webp") {
        blob = await smaller(blob);
        if (blob.type === "image/webp") await DataStore.set(KEY, blob);
    }
    activateBlob(blob);
}

export async function setWallpaper(original: File | null) {
    const file = original && await smaller(original);
    if (file) await DataStore.set(KEY, file);
    else await DataStore.del(KEY);

    activateBlob(file);
    // Toggle so that replacing an existing wallpaper also reapplies the theme
    Settings.glassTheme.wallpaper = false;
    Settings.glassTheme.wallpaper = !!file;
}
