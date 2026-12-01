/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

export interface Day {
    messages: number;
    /** All of these in minutes. They can overlap, like music during a call */
    active: number;
    voice: number;
    music: number;
    focus: number;
}

const KEEP_DAYS = 60;
const EMPTY: Day = { messages: 0, active: 0, voice: 0, music: 0, focus: 0 };

export const settings = definePluginSettings({
    collapsed: {
        type: OptionType.BOOLEAN,
        description: "Keep the home page small",
        default: false
    },
    days: {
        type: OptionType.CUSTOM,
        default: {} as Record<string, Partial<Day>>
    },
    notes: {
        type: OptionType.CUSTOM,
        default: ""
    }
});

export function dayKey(date: Date) {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export const getDay = (date = new Date()): Day => ({ ...EMPTY, ...settings.store.days[dayKey(date)] });

export function add(what: Partial<Day>, now = new Date()) {
    const day = getDay(now);
    for (const key of Object.keys(what) as (keyof Day)[]) day[key] += what[key]!;
    const days = { ...settings.store.days, [dayKey(now)]: day };
    const keys = Object.keys(days).sort();
    for (const old of keys.slice(0, Math.max(0, keys.length - KEEP_DAYS))) delete days[old];
    settings.store.days = days;
}

/** Oldest first */
export function getWeek(now = new Date()) {
    return Array.from({ length: 7 }, (_, i) => {
        const date = new Date(now);
        date.setDate(date.getDate() - 6 + i);
        const day = getDay(date);
        return { date, minutes: Math.max(day.active, day.voice, day.music, day.focus) };
    });
}

export function formatMinutes(minutes: number) {
    if (minutes < 60) return `${minutes}m`;
    const rest = minutes % 60;
    return `${Math.floor(minutes / 60)}h${rest ? ` ${rest}m` : ""}`;
}
