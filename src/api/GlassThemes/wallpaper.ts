/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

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

export async function loadWallpaper() {
    if (!url) activateBlob(await DataStore.get<Blob>(KEY));
}

export async function setWallpaper(file: File | null) {
    if (file) await DataStore.set(KEY, file);
    else await DataStore.del(KEY);

    activateBlob(file);
    // Toggle so that replacing an existing wallpaper also reapplies the theme
    Settings.glassTheme.wallpaper = false;
    Settings.glassTheme.wallpaper = !!file;
}
