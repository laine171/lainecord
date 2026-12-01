/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { getPictures, isId, MAX_PICTURES, replacePictures } from "@api/ChatWallpapers";
import * as DataStore from "@api/DataStore";
import { getWallpaperBlob, setWallpaper } from "@api/GlassThemes/wallpaper";
import { PlainSettings } from "@api/Settings";
import { CLIENT_NAME, CLIENT_VERSION } from "@shared/branding";
import { Logger } from "@utils/Logger";
import { promptToRestart } from "@utils/promptToRestart";
import { chooseFile, saveFile } from "@utils/web";
import { moment, showToast } from "@webpack/common";

const toastSuccess = () =>
    promptToRestart("relaunch", { title: "Backup restored", subtitle: "Restart to use it. Calls will drop." });

const toastFailure = (err: any) =>
    showToast({ text: err instanceof Error ? err.message : "The backup couldn't be restored.", variant: "critical" });

const logger = new Logger("SettingsSync:Offline", "#39b7e0");

function isSafeObject(obj: any) {
    if (obj == null || typeof obj !== "object") return true;

    for (const key in obj) {
        if (["__proto__", "constructor", "prototype"].includes(key)) {
            return false;
        }
        if (!isSafeObject(obj[key])) {
            return false;
        }
    }

    return true;
}

const MAX_SIZE = 120 * 1024 * 1024;
const UNDO_KEY = "Backup_beforeRestore";

const toDataUrl = (blob: Blob) => new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
});

function readWallpaper(value: unknown): File | null {
    const match = typeof value === "string" && /^data:(image\/(?:png|jpeg|webp|gif|avif|bmp));base64,([A-Za-z0-9+/=]+)$/.exec(value);
    if (!match) return null;
    const bytes = Uint8Array.from(atob(match[2]), c => c.charCodeAt(0));
    return new File([bytes], "wallpaper", { type: match[1] });
}

function readPictures(value: unknown) {
    const pictures: [string, Blob][] = [];
    if (value === null || typeof value !== "object" || Array.isArray(value)) return pictures;
    for (const [id, data] of Object.entries(value).slice(0, MAX_PICTURES)) {
        const file = isId(id) && readWallpaper(data);
        if (file) pictures.push([id, file]);
    }
    return pictures;
}

export async function importSettings(data: string, keepUndo = true) {
    if (data.length > MAX_SIZE) throw new Error("This file is too big to be a backup.");

    let parsed: any;
    try {
        parsed = JSON.parse(data);
    } catch {
        throw new Error("This isn't a backup file.");
    }

    const isObject = (value: any) => value !== null && typeof value === "object" && !Array.isArray(value);
    if (!isObject(parsed) || !isObject(parsed.settings) || !isObject(parsed.settings.plugins) || typeof parsed.quickCss !== "string")
        throw new Error(`This isn't a ${CLIENT_NAME} backup.`);
    if (!isSafeObject(parsed)) throw new Error("This backup isn't safe to use.");

    const wallpaper = readWallpaper(parsed.wallpaper);
    const pictures = readPictures(parsed.chatWallpapers);
    const before = keepUndo ? await exportSettings({ minify: true }) : null;

    // First the wallpaper, because it also changes a setting
    await setWallpaper(wallpaper);
    await replacePictures(pictures);
    if (isObject(parsed.settings.glassTheme)) parsed.settings.glassTheme.wallpaper = !!wallpaper;

    // Somebody may be streaming right now
    if (PlainSettings.plugins.PrivacyMode?.active) (parsed.settings.plugins.PrivacyMode ??= { enabled: true }).active = true;

    Object.assign(PlainSettings, parsed.settings);
    await VencordNative.settings.set(parsed.settings);
    await VencordNative.quickCss.set(parsed.quickCss);

    if (before) await DataStore.set(UNDO_KEY, before);
    else await DataStore.del(UNDO_KEY);
}

export async function exportSettings({ minify }: { minify?: boolean; } = {}) {
    const settings = VencordNative.settings.get();
    const quickCss = await VencordNative.quickCss.get();
    const blob = settings.glassTheme?.wallpaper ? await getWallpaperBlob() : null;
    const chatWallpapers: Record<string, string> = {};
    for (const [id, picture] of await getPictures(settings.plugins?.ChatWallpapers?.chats as any)) chatWallpapers[id] = await toDataUrl(picture);

    return JSON.stringify({
        version: CLIENT_VERSION,
        settings,
        quickCss,
        wallpaper: blob ? await toDataUrl(blob) : undefined,
        chatWallpapers: Object.keys(chatWallpapers).length ? chatWallpapers : undefined
    }, null, minify ? undefined : 4);
}

export const hasUndo = async () => !!await DataStore.get(UNDO_KEY);

export async function undoRestore() {
    const before = await DataStore.get<string>(UNDO_KEY);
    if (!before) return;
    try {
        await importSettings(before, false);
        promptToRestart("relaunch", { title: "Your setup from before is back", subtitle: "Restart to use it. Calls will drop." });
    } catch (err) {
        logger.error(err);
        toastFailure(err);
    }
}

export async function downloadSettingsBackup() {
    const filename = `${CLIENT_NAME.toLowerCase()}-backup-${moment().format("YYYY-MM-DD")}.json`;
    const backup = await exportSettings();
    const data = new TextEncoder().encode(backup);

    if (IS_DISCORD_DESKTOP) {
        DiscordNative.fileManager.saveWithDialog(data, filename);
    } else {
        saveFile(new File([data], filename, { type: "application/json" }));
    }
}

export async function uploadSettingsBackup(showToast = true): Promise<void> {
    if (IS_DISCORD_DESKTOP) {
        const [file] = await DiscordNative.fileManager.openFiles({
            filters: [
                { name: `${CLIENT_NAME} backup`, extensions: ["json"] },
                { name: "all", extensions: ["*"] }
            ]
        });

        if (file) {
            try {
                await importSettings(new TextDecoder().decode(file.data));
                if (showToast) toastSuccess();
            } catch (err) {
                logger.error(err);
                if (showToast) toastFailure(err);
            }
        }
    } else {
        const file = await chooseFile("application/json");
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async () => {
            try {
                await importSettings(reader.result as string);
                if (showToast) toastSuccess();
            } catch (err) {
                logger.error(err);
                if (showToast) toastFailure(err);
            }
        };
        reader.readAsText(file);
    }
}
