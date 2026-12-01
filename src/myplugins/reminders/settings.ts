/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

export interface Reminder {
    id: string;
    channelId: string;
    guildId: string | null;
    messageId: string;
    authorId: string;
    text: string;
    /** Unix timestamp in ms */
    at: number;
}

export const MAX_REMINDERS = 50;

export const settings = definePluginSettings({
    list: {
        type: OptionType.CUSTOM,
        default: [] as Reminder[]
    }
});

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

function atTime(day: Date, addDays: number, hours: number, minutes = 0) {
    const date = new Date(day);
    date.setDate(date.getDate() + addDays);
    date.setHours(hours, minutes, 0, 0);
    return date.getTime();
}

export function getPresets(now: Date): [label: string, at: number][] {
    const presets: [string, number][] = [
        ["In 20 minutes", now.getTime() + 20 * MINUTE],
        ["In 1 hour", now.getTime() + HOUR],
        ["In 3 hours", now.getTime() + 3 * HOUR]
    ];
    if (now.getHours() < 18) presets.push(["This evening", atTime(now, 0, 19)]);
    presets.push(["Tomorrow morning", atTime(now, 1, 9)], ["Next week", atTime(now, 7, 9)]);
    return presets;
}

/** Understands 20m, 2h, 1h30m, 3d, 18:30 and 6pm */
export function parseTime(text: string, now = new Date()): number | null {
    const input = text.trim().toLowerCase().replace(/\s+/g, "");

    const duration = /^(?:(\d{1,3})d)?(?:(\d{1,3})h)?(?:(\d{1,4})m(?:in)?)?$/.exec(input);
    if (input && duration) {
        const [, d, h, m] = duration.map(n => Number(n) || 0);
        const ms = d * DAY + h * HOUR + m * MINUTE;
        return ms >= MINUTE && ms <= 365 * DAY ? now.getTime() + ms : null;
    }

    const clock = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/.exec(input);
    if (!clock || (!clock[2] && !clock[3])) return null;
    let hours = +clock[1];
    const minutes = +(clock[2] ?? 0);
    if (clock[3]) {
        if (hours < 1 || hours > 12) return null;
        hours = hours % 12 + (clock[3] === "pm" ? 12 : 0);
    }
    if (hours > 23 || minutes > 59) return null;
    const today = atTime(now, 0, hours, minutes);
    return today > now.getTime() ? today : atTime(now, 1, hours, minutes);
}

export function formatWhen(at: number, now = new Date()) {
    const date = new Date(at);
    const time = date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    const days = Math.round((atTime(date, 0, 12) - atTime(now, 0, 12)) / DAY);
    if (days === 0) return `today at ${time}`;
    if (days === 1) return `tomorrow at ${time}`;
    return `${date.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" })} at ${time}`;
}
