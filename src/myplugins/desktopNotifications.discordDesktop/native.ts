/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { app, BrowserWindow, IpcMainInvokeEvent, screen } from "electron";
import pageHtml from "file://page.html?minify";

export type Result = "click" | "close";
export type Corner = "top-right" | "top-center" | "bottom-right";

export interface NotificationOptions {
    id: string;
    title: string;
    body: string;
    icon?: string;
    accent: string;
    light: boolean;
    corner: Corner;
    duration: number;
    hideFromCapture: boolean;
}

interface Pending {
    options: NotificationOptions;
    sender: Electron.WebContents;
    resolve(result: Result): void;
}

const MAX_CARDS = 3;
const WIDTH = 400;
const CARD_HEIGHT = 92;
const PADDING = 12;
const ACTION_PREFIX = "lainecord-notification://";

const pending = new Map<string, Pending>();
let win: BrowserWindow | null = null;
let ready: Promise<void> | null = null;
let nextKey = 0;
let queue: Promise<void> = Promise.resolve();

app.on("before-quit", () => destroyWindow());

const isAllowedIcon = (icon: unknown): icon is string =>
    typeof icon === "string" && /^(https:\/\/(cdn\.discordapp\.com|media\.discordapp\.net)\/|data:image\/(png|jpeg|webp|gif);base64,)/.test(icon);

// Everything that reaches the page comes from other people's messages, so only let through what is expected
function sanitize(o: NotificationOptions): NotificationOptions {
    return {
        id: String(o.id).replace(/[^\w-]/g, "").slice(0, 64),
        title: String(o.title ?? "").slice(0, 120),
        body: String(o.body ?? "").slice(0, 400),
        icon: isAllowedIcon(o.icon) ? o.icon : undefined,
        accent: /^#[0-9a-f]{6}$/i.test(o.accent) ? o.accent : "#7c5cff",
        light: !!o.light,
        corner: ["top-right", "top-center", "bottom-right"].includes(o.corner) ? o.corner : "top-right",
        duration: Math.min(30_000, Math.max(2000, Number(o.duration) || 6000)),
        hideFromCapture: !!o.hideFromCapture
    };
}

function finish(key: string, result: Result) {
    const entry = pending.get(key);
    if (!entry) return;
    pending.delete(key);
    entry.resolve(result);

    if (result === "click") {
        const main = BrowserWindow.fromWebContents(entry.sender);
        if (main && !main.isDestroyed()) {
            if (main.isMinimized()) main.restore();
            main.show();
            main.focus();
        }
    }
}

function destroyWindow() {
    const old = win;
    // Cleared first, so that the closed event of an old window can't affect a new one
    win = ready = null;
    old?.destroy();
}

function createWindow() {
    const created = win = new BrowserWindow({
        width: WIDTH,
        height: CARD_HEIGHT,
        show: false,
        frame: false,
        transparent: true,
        backgroundColor: "#00000000",
        hasShadow: false,
        resizable: false,
        movable: false,
        minimizable: false,
        maximizable: false,
        fullscreenable: false,
        skipTaskbar: true,
        // Never take focus away from a game or another app
        focusable: false,
        alwaysOnTop: true,
        webPreferences: {
            sandbox: true,
            contextIsolation: true,
            nodeIntegration: false,
            backgroundThrottling: false,
            partition: "lainecord-notifications"
        }
    });

    const { webContents } = win;
    win.setAlwaysOnTop(true, "pop-up-menu");
    webContents.setWindowOpenHandler(() => ({ action: "deny" }));

    // The page has no access to anything, so it reports clicks by trying to navigate
    webContents.on("will-navigate", (event, url) => {
        event.preventDefault();
        if (!url.startsWith(ACTION_PREFIX)) return;
        const [action, id] = url.slice(ACTION_PREFIX.length).split("/");
        if (action !== "click" && action !== "close") return;
        finish(id, action);
        update().catch(() => { });
    });

    win.on("closed", () => {
        if (win !== created) return;
        win = ready = null;
        for (const key of [...pending.keys()]) finish(key, "close");
    });

    ready = win.loadURL(`data:text/html;charset=utf-8;base64,${Buffer.from(pageHtml).toString("base64")}`);
}

function position(cards: number, corner: Corner) {
    if (!win) return;
    const { workArea } = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    const height = cards * CARD_HEIGHT + PADDING * 2;
    win.setBounds({
        width: WIDTH,
        height,
        x: corner === "top-center" ? Math.round(workArea.x + (workArea.width - WIDTH) / 2) : workArea.x + workArea.width - WIDTH,
        y: corner === "bottom-right" ? workArea.y + workArea.height - height : workArea.y
    });
}

async function applyUpdate() {
    if (!pending.size) {
        // A leftover window would keep Discord's process busy for nothing
        destroyWindow();
        return;
    }

    if (!win) createWindow();
    const current = win!;
    await ready;
    if (current.isDestroyed() || win !== current) return;

    const cards = [...pending].slice(-MAX_CARDS).map(([key, e]) => ({ ...e.options, id: key }));
    const latest = cards.at(-1);
    if (!latest) return;

    position(cards.length, latest.corner);
    current.setContentProtection(latest.hideFromCapture);
    await current.webContents.executeJavaScript(`render(${JSON.stringify(cards)}); void 0`);
    if (!current.isDestroyed() && pending.size && !process.env.LAINECORD_TEST) current.showInactive();
}

// One at a time, because opening and closing the window takes a moment
function update() {
    const run = queue.then(applyUpdate);
    queue = run.catch(() => { });
    return run;
}

export function show(event: IpcMainInvokeEvent, unsafeOptions: NotificationOptions): Promise<Result> {
    const options = sanitize(unsafeOptions);
    const key = `k${nextKey++}`;

    return new Promise<Result>((resolve, reject) => {
        // A newer notification with the same id replaces the old one
        closeById(options.id);
        pending.set(key, { options, sender: event.sender, resolve });

        // Older ones that no longer fit are done
        for (const old of [...pending.keys()].slice(0, -MAX_CARDS)) finish(old, "close");

        update().catch(error => {
            pending.delete(key);
            reject(error);
        });
    });
}

function closeById(id: string) {
    for (const [key, entry] of [...pending])
        if (entry.options.id === id) finish(key, "close");
}

export function dismiss(_: IpcMainInvokeEvent, id: string) {
    closeById(String(id));
    update().catch(() => { });
}

export function dismissAll() {
    for (const key of [...pending.keys()]) finish(key, "close");
    update().catch(() => { });
}
