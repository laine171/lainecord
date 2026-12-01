/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { app, BrowserWindow, IpcMainInvokeEvent, nativeImage } from "electron";

let icon: Electron.NativeImage | null = null;

const isDiscord = (win: BrowserWindow) => !win.isDestroyed() && win.webContents.getURL().startsWith("https://");

function apply(win: BrowserWindow) {
    if (icon && isDiscord(win)) win.setIcon(icon);
}

app.on("browser-window-created", (_, win) => {
    // Discord sets its own icon while the window loads
    win.webContents.on("did-finish-load", () => apply(win));
    win.on("show", () => apply(win));
});

/** @param png A picture as a data URL. Discord's icon comes back after a restart */
export function setIcon(_: IpcMainInvokeEvent, png: string | null) {
    if (png === null) {
        icon = null;
        return true;
    }
    if (typeof png !== "string" || png.length > 400_000 || !/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png)) return false;
    const image = nativeImage.createFromDataURL(png);
    if (image.isEmpty()) return false;
    icon = image;
    BrowserWindow.getAllWindows().forEach(apply);
    return true;
}
