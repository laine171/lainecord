/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

type Listener = (userId: string, emote: string) => void;

const listeners = new Set<Listener>();

export function onEmote(listener: Listener) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
}

const EMOTES: [string, RegExp][] = [
    ["wave", /^👋[\u{1F3FB}-\u{1F3FF}]?$/u],
    ["heart", /^(?:❤️?|💕|💖|💜|🩷|😍|🥰)+$/u],
    ["laugh", /^(?:😂|🤣|😆|😹)+$/u],
    ["party", /^(?:🎉|🥳|🎊)+$/u],
    ["fire", /^🔥+$/u]
];

/** Messages that are nothing but one of these */
export function findEmote(text: unknown) {
    const clean = typeof text === "string" ? text.trim() : "";
    if (!clean || clean.length > 24) return null;
    return EMOTES.find(([, pattern]) => pattern.test(clean))?.[0] ?? null;
}

export const emote = (userId: string, name: string) => listeners.forEach(l => l(userId, name));
