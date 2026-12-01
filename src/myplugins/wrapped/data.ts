/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

import { Day, dayKey, settings as home } from "../home/stats";

/*
 * What a month was like. Counted on this PC, never sent anywhere.
 */

export interface Month {
    /** Messages you sent to each friend, and got from them */
    sent: Record<string, number>;
    got: Record<string, number>;
    /** Messages sent in each hour of the day */
    hours: number[];
    /** Minutes per song: "Name by Artist" */
    songs: Record<string, number>;
    /** Minutes in calls with each friend */
    calls: Record<string, number>;
}

const KEEP_MONTHS = 13, MAX_PEOPLE = 80, MAX_SONGS = 150;
export const EMPTY: Month = { sent: {}, got: {}, hours: Array(24).fill(0), songs: {}, calls: {} };

export const settings = definePluginSettings({
    months: {
        type: OptionType.CUSTOM,
        default: {} as Record<string, Partial<Month>>
    },
    seen: {
        type: OptionType.CUSTOM,
        default: ""
    }
});

export const monthKey = (date: Date) => dayKey(date).slice(0, 7);

export function getMonth(key: string): Month {
    const saved = Object.hasOwn(settings.store.months, key) ? settings.store.months[key] : {};
    return {
        sent: { ...saved.sent }, got: { ...saved.got }, songs: { ...saved.songs }, calls: { ...saved.calls },
        hours: Array.from({ length: 24 }, (_, i) => Number(saved.hours?.[i]) || 0)
    };
}

function bump(record: Record<string, number>, key: string, max: number) {
    record[key] = (Number(record[key]) || 0) + 1;
    const keys = Object.keys(record);
    if (keys.length > max) delete record[keys.reduce((a, b) => b !== key && (a === key || record[b] < record[a]) ? b : a)];
}

// Many small changes become one, because all settings are written each time
const pending: ((m: Month) => void)[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;

export function flush(now = new Date()) {
    clearTimeout(timer);
    timer = undefined;
    if (!pending.length) return;
    const key = monthKey(now), month = getMonth(key);
    for (const change of pending.splice(0)) change(month);
    const months = { ...settings.store.months, [key]: month };
    const keys = Object.keys(months).sort();
    for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_MONTHS))) delete months[old];
    settings.store.months = months;
}

function later(change: (m: Month) => void) {
    pending.push(change);
    if (pending.length > 200) return flush();
    timer ??= setTimeout(flush, 20_000);
}

export const countSent = (friendId: string | null, hour: number) => later(m => {
    m.hours[hour] = (m.hours[hour] ?? 0) + 1;
    if (friendId) bump(m.sent, friendId, MAX_PEOPLE);
});
export const countGot = (friendId: string) => later(m => bump(m.got, friendId, MAX_PEOPLE));
export const countSong = (title: string) => later(m => bump(m.songs, title.slice(0, 120), MAX_SONGS));
export const countCall = (friendId: string) => later(m => bump(m.calls, friendId, MAX_PEOPLE));

const top = (record: Record<string, number>, n: number) => Object.entries(record).sort((a, b) => b[1] - a[1]).slice(0, n);

export interface Summary {
    key: string;
    name: string;
    totals: Day;
    days: number;
    busiest: { date: Date; messages: number; } | null;
    /** Friends by messages both ways */
    friends: [id: string, count: number][];
    songs: [title: string, minutes: number][];
    callFriends: [id: string, minutes: number][];
    /** The hour with the most messages, or null */
    hour: number | null;
    kind: string;
}

/** @param canShow hides whoever may not be shown right now */
export function summarize(key: string, canShow: (id: string) => boolean): Summary {
    const month = getMonth(key);
    const days = Object.entries(home.store.days).filter(([d]) => d.startsWith(key + "-")).map(([d, v]) => [d, { messages: 0, active: 0, voice: 0, music: 0, focus: 0, ...v }] as [string, Day]);
    const totals: Day = { messages: 0, active: 0, voice: 0, music: 0, focus: 0 };
    for (const [, d] of days) for (const k of Object.keys(totals) as (keyof Day)[]) totals[k] += Number(d[k]) || 0;
    const best = days.reduce<[string, Day] | null>((a, b) => b[1].messages > (a?.[1].messages ?? 0) ? b : a, null);

    const both: Record<string, number> = {};
    for (const r of [month.sent, month.got]) for (const [id, n] of Object.entries(r)) if (canShow(id)) both[id] = (both[id] ?? 0) + n;
    const most = Math.max(...month.hours);
    const hour = most > 0 ? month.hours.indexOf(most) : null;

    const [y, m, d] = (best?.[0] ?? "2000-01-01").split("-").map(Number);
    return {
        key,
        name: new Date(Number(key.slice(0, 4)), Number(key.slice(5)) - 1, 1).toLocaleDateString([], { month: "long", year: "numeric" }),
        totals,
        days: days.filter(([, v]) => v.active || v.messages || v.voice || v.music).length,
        busiest: best ? { date: new Date(y, m - 1, d), messages: best[1].messages } : null,
        friends: top(both, 5),
        songs: top(month.songs, 5),
        callFriends: top(Object.fromEntries(Object.entries(month.calls).filter(([id]) => canShow(id))), 3),
        hour,
        kind: getKind(totals, hour)
    };
}

export function getKind({ messages, voice, music, focus }: Day, hour: number | null) {
    if (messages + voice + music + focus === 0) return "The Newcomer";
    if (hour !== null && (hour >= 23 || hour < 5) && messages > 100) return "The Night Owl";
    if (focus > 300 && focus >= voice) return "The Focused One";
    if (voice > music && voice * 2 > messages) return "The Caller";
    if (music > voice && music * 1.5 > messages) return "The DJ";
    if (hour !== null && hour >= 5 && hour < 10) return "The Early Bird";
    return "The Chatterbox";
}
