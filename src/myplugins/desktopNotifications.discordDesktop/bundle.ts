/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/** This many messages in this time are too many to show one by one */
const LIMIT = 4;
const TIME = 30_000;

const recent = new Map<string, { times: number[]; ids: string[]; total: number; }>();

/** Counts a message. Says how many there were if they should be shown as one, and which notifications that replaces */
export function bundle(channelId: string, now = Date.now()) {
    let entry = recent.get(channelId);
    if (!entry || now - entry.times.at(-1)! > TIME) recent.set(channelId, entry = { times: [], ids: [], total: 0 });
    entry.times = [...entry.times.filter(t => now - t <= TIME), now];
    entry.total++;

    if (recent.size > 100) recent.delete(recent.keys().next().value!);
    if (entry.times.length < LIMIT && entry.total < LIMIT) return null;
    return { count: entry.total, ids: entry.ids.splice(0) };
}

/** A notification that a later bundle replaces */
bundle.remember = (channelId: string, id: string) => void recent.get(channelId)?.ids.push(id);
