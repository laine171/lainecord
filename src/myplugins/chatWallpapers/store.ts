/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChatWallpaper, getPicture, MAX_PICTURES, removePicture, setPicture, shrink } from "@api/ChatWallpapers";
import { getGlows, getPreset, PRESETS } from "@api/GlassThemes/presets";
import { definePluginSettings, Settings } from "@api/Settings";
import { managedStyleRootNode } from "@api/Styles";
import { createAndAppendStyle } from "@utils/css";
import { OptionType } from "@utils/types";
import { ChannelStore, SelectedChannelStore } from "@webpack/common";

/** Pictures show their real colors. The dim slider is there for chats where the text is hard to read */
export const DEFAULT_DIM = 0;
/** What it used to start at, which made every picture look washed out */
const OLD_DEFAULT_DIM = 45;
export const MAX_DIM = 85;

export const settings = definePluginSettings({
    chats: {
        type: OptionType.CUSTOM,
        default: {} as Record<string, ChatWallpaper>
    },
    trueColors: {
        type: OptionType.CUSTOM,
        default: false
    }
});

/** Once, for wallpapers that were chosen when every one of them started out dimmed */
export function showTrueColors() {
    if (settings.store.trueColors) return;
    const chats = { ...settings.store.chats };
    for (const [id, wallpaper] of Object.entries(chats)) if (wallpaper.dim === OLD_DEFAULT_DIM) chats[id] = { ...wallpaper, dim: DEFAULT_DIM };
    settings.store.chats = chats;
    settings.store.trueColors = true;
}

let style: HTMLStyleElement | undefined;
let url: string | null = null;
let shown = "";
let run = 0;

/** A direct message or group, otherwise the whole server */
export function getTarget(channelId: string | null | undefined) {
    if (!channelId) return null;
    const channel = ChannelStore.getChannel(channelId);
    return channel ? channel.guild_id ?? channel.id : null;
}

export function buildCss({ preset, dim }: ChatWallpaper, pictureUrl: string | null) {
    const safeDim = Math.min(MAX_DIM, Math.max(0, Number(dim) || 0)) / 100;
    const cover = "linear-gradient(rgb(var(--vc-chat-cover) / var(--vc-chat-dim)), rgb(var(--vc-chat-cover) / var(--vc-chat-dim)))";
    const theme = preset && getPreset(preset);
    const picture = theme ? `${getGlows(theme)}, var(--vc-chat-base)` : `url("${pictureUrl}") center / cover no-repeat, rgb(var(--vc-chat-cover))`;
    return `
        .theme-dark { --vc-chat-cover: 14 14 20; ${theme ? `--vc-chat-base: ${theme.dark};` : ""} }
        .theme-light { --vc-chat-cover: 250 250 255; ${theme ? `--vc-chat-base: ${theme.light};` : ""} }
        [class*="chat_"]:has(> [class*="content_"] [class*="chatContent_"]) {
            --vc-chat-dim: ${safeDim};
            background: ${cover}, ${picture} !important;
        }
        [class*="chat_"]:has(> [class*="content_"] [class*="chatContent_"]) [class*="chatContent_"] { background: transparent !important; }
    `;
}

function clear() {
    if (url) URL.revokeObjectURL(url);
    url = null;
    shown = "";
    if (style) style.textContent = "";
}

/** Shows what belongs to the chat that is open */
export async function update() {
    const thisRun = ++run;
    const id = Settings.liteMode.enabled ? null : getTarget(SelectedChannelStore.getChannelId());
    const wallpaper = id ? settings.store.chats[id] : undefined;
    if (!id || !wallpaper) return clear();

    const { preset, version, dim } = wallpaper;
    const picture = `${id} ${preset} ${version}`;
    if (picture !== shown) {
        const blob = preset ? null : await getPicture(id);
        // Another chat was opened while this one was loading
        if (thisRun !== run) return;
        clear();
        if (!preset && !blob) return;
        if (blob) url = URL.createObjectURL(blob);
        shown = picture;
    }

    style ??= createAndAppendStyle("vc-chat-wallpaper", managedStyleRootNode);
    style.textContent = buildCss({ preset, version, dim }, url);
}

export function stopWallpapers() {
    run++;
    clear();
    style?.remove();
    style = undefined;
}

function save(id: string, wallpaper: ChatWallpaper | null) {
    const { [id]: _, ...others } = settings.store.chats;
    settings.store.chats = wallpaper ? { ...others, [id]: wallpaper } : { ...others };
    update();
}

const nextVersion = (id: string) => (settings.store.chats[id]?.version ?? 0) + 1;
const currentDim = (id: string) => settings.store.chats[id]?.dim ?? DEFAULT_DIM;

export async function setPictureFile(id: string, file: File) {
    const pictures = Object.entries(settings.store.chats).filter(([other, w]) => other !== id && !w.preset).length;
    if (pictures >= MAX_PICTURES) throw new Error(`You can use up to ${MAX_PICTURES} pictures.`);

    let blob: Blob;
    try {
        blob = await shrink(file);
    } catch {
        throw new Error("This picture can't be opened.");
    }
    await setPicture(id, blob);
    save(id, { preset: null, dim: currentDim(id), version: nextVersion(id) });
}

export async function setPreset(id: string, preset: string) {
    if (!Object.hasOwn(PRESETS, preset)) return;
    save(id, { preset, dim: currentDim(id), version: nextVersion(id) });
    await removePicture(id);
}

export function setDim(id: string, dim: number) {
    const wallpaper = settings.store.chats[id];
    if (wallpaper) save(id, { ...wallpaper, dim });
}

export async function removeWallpaper(id: string) {
    save(id, null);
    await removePicture(id);
}
