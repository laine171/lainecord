/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { dayKey } from "../home/stats";
import { settings } from "./avatar/store";

/*
 * A flame grows for every day on which both of you wrote to each other.
 * It only counts on this PC, from the day it was installed.
 */

export interface Flame {
    count: number;
    /** The last day that counted */
    day: string;
    /** The last days each of you wrote */
    sent: string;
    got: string;
}

const MAX = 300;

const yesterday = (now: Date) => {
    const date = new Date(now);
    date.setDate(date.getDate() - 1);
    return dayKey(date);
};

export function count(flame: Flame | undefined, what: "sent" | "got", now: Date): Flame {
    const today = dayKey(now);
    const next: Flame = { ...flame ?? { count: 0, day: "", sent: "", got: "" }, [what]: today };
    if (next.sent === today && next.got === today && next.day !== today) {
        next.count = next.day === yesterday(now) ? next.count + 1 : 1;
        next.day = today;
    }
    return next;
}

export function recordMessage(friendId: string, what: "sent" | "got", now = new Date()) {
    const { flames } = settings.store;
    const old = Object.hasOwn(flames, friendId) ? flames[friendId] : undefined;
    if (old?.[what] === dayKey(now)) return;
    const next = { ...flames, [friendId]: count(old, what, now) };
    const ids = Object.keys(next);
    if (ids.length > MAX) delete next[ids.reduce((a, b) => next[a].day <= next[b].day ? a : b)];
    settings.store.flames = next;
}

/** 0 once a whole day went by without it */
export function getFlame(friendId: string, now = new Date()) {
    const flame = Object.hasOwn(settings.store.flames, friendId) ? settings.store.flames[friendId] : null;
    return flame && (flame.day === dayKey(now) || flame.day === yesterday(now)) ? flame.count : 0;
}
