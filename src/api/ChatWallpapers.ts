/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";

/*
 * Pictures behind single chats. The settings say what is shown where, the pictures themselves are stored
 * separately because they are big.
 */

export interface ChatWallpaper {
    /** Name of a theme, or null for a picture */
    preset: string | null;
    /** How much of the background color covers it, in percent */
    dim: number;
    /** Changes with every new picture */
    version: number;
}

export const MAX_PICTURES = 40;
const MAX_SIDE = 2560;
const key = (id: string) => `ChatWallpaper_${id}`;

export const isId = (id: string) => /^\d{1,20}$/.test(id);
export const getPicture = (id: string) => DataStore.get<Blob>(key(id));
export const setPicture = (id: string, blob: Blob) => DataStore.set(key(id), blob);
export const removePicture = (id: string) => DataStore.del(key(id));

/** Every picture that belongs to these settings */
export async function getPictures(chats: Record<string, ChatWallpaper> | undefined) {
    const found: [string, Blob][] = [];
    for (const [id, { preset }] of Object.entries(chats ?? {})) {
        const blob = !preset && isId(id) && await getPicture(id);
        if (blob) found.push([id, blob]);
    }
    return found;
}

export async function replacePictures(pictures: [string, Blob][]) {
    const keys = await DataStore.keys<string>();
    const old = keys.filter(k => typeof k === "string" && k.startsWith("ChatWallpaper_"));
    await DataStore.delMany(old);
    for (const [id, blob] of pictures) await setPicture(id, blob);
}

/** Photos straight from a camera are far bigger than any screen */
export async function shrink(file: Blob): Promise<Blob> {
    const bitmap = await createImageBitmap(file);
    try {
        const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
        const canvas = new OffscreenCanvas(Math.max(1, Math.round(bitmap.width * scale)), Math.max(1, Math.round(bitmap.height * scale)));
        canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
        return await canvas.convertToBlob({ type: "image/webp", quality: 0.86 });
    } finally {
        bitmap.close();
    }
}
