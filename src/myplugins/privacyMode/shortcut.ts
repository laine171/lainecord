/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

type KeyInfo = Pick<KeyboardEvent, "ctrlKey" | "shiftKey" | "altKey" | "metaKey" | "code">;

/** Returns null for keys that can't be a shortcut on their own, like just Ctrl or a plain letter */
export function formatShortcut(e: KeyInfo): string | null {
    if (/^(Control|Shift|Alt|Meta|OS)/.test(e.code) || !e.code) return null;
    const isFunctionKey = /^F\d+$/.test(e.code);
    if (!e.ctrlKey && !e.altKey && !e.metaKey && !isFunctionKey) return null;

    return [
        e.ctrlKey && "Ctrl",
        e.altKey && "Alt",
        e.shiftKey && "Shift",
        e.metaKey && "Win",
        e.code.replace(/^(Key|Digit)/, "")
    ].filter(Boolean).join("+");
}

export const matchesShortcut = (e: KeyInfo, shortcut: string) => formatShortcut(e) === shortcut;
