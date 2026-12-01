/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export interface Item {
    id: string;
    title: string;
    detail: string;
    /** Other words to find it by */
    keywords?: string;
    image?: string;
    /** Path of an icon. Used if there is no image */
    icon?: string;
    /** Moves it up or down among equally good matches */
    bonus?: number;
    /** Shown before anything is typed */
    suggested?: boolean;
    /** Whether the detail says what this belongs to, and not just what it is */
    searchDetail?: boolean;
    run(): void;
}

const normalize = (text: string) => text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase();

function scoreText(text: string, query: string) {
    if (!text) return 0;
    if (text === query) return 100;
    if (text.startsWith(query)) return 80;
    const at = text.indexOf(query);
    if (at > 0) return /[^\p{L}\p{N}]/u.test(text[at - 1]) ? 65 : 40;
    // Every word somewhere, in any order
    const words = query.split(/\s+/);
    if (words.length > 1 && words.every(w => text.includes(w))) return 50;
    if (query.length < 3) return 0;
    let i = 0;
    for (const c of text) if (c === query[i]) i++;
    return i === query.length ? 12 : 0;
}

export function score(item: Item, query: string) {
    const q = normalize(query.trim());
    if (!q) return 0;
    const best = Math.max(scoreText(normalize(item.title), q), scoreText(normalize(item.keywords ?? ""), q) * 0.85, item.searchDetail ? scoreText(normalize(item.detail), q) * 0.4 : 0);
    return best && best + (item.bonus ?? 0);
}

export function search(items: Item[], query: string, max = 8) {
    if (!query.trim()) return items.filter(i => i.suggested).slice(0, max);
    return items
        .map(item => ({ item, points: score(item, query) }))
        .filter(r => r.points > 0)
        .sort((a, b) => b.points - a.points)
        .slice(0, max)
        .map(r => r.item);
}

/** "focus 25", "sleep 1h", "play some song" */
export function parseCommand(query: string): { type: "focus" | "sleep"; minutes: number; } | { type: "play"; text: string; } | null {
    const text = query.trim();
    const timer = /^(focus|timer|sleep)(?: timer)?(?: for)?\s+(\d{1,4})\s*(h|hours?|m|min|minutes?)?$/i.exec(text);
    if (timer) {
        const minutes = Number(timer[2]) * (timer[3]?.toLowerCase().startsWith("h") ? 60 : 1);
        const type = timer[1].toLowerCase() === "sleep" ? "sleep" : "focus";
        return minutes >= 1 && minutes <= (type === "sleep" ? 720 : 1440) ? { type, minutes } : null;
    }
    const play = /^play\s+(\S.*)$/i.exec(text);
    return play && play[1].length <= 100 ? { type: "play", text: play[1] } : null;
}

export function formatMinutes(minutes: number) {
    const h = Math.floor(minutes / 60), m = minutes % 60;
    const part = (n: number, word: string) => n ? `${n} ${word}${n === 1 ? "" : "s"}` : "";
    return [part(h, "hour"), part(m, "minute")].filter(Boolean).join(" ");
}
