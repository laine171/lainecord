/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

export interface Entry {
    /** 1 to 12, or 0 for none */
    month: number;
    day: number;
    note: string;
    /** The year it was last announced in */
    told?: number;
}

export const MAX_NOTE = 1000;
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const settings = definePluginSettings({
    people: {
        type: OptionType.CUSTOM,
        default: {} as Record<string, Entry>
    }
});

export const getDays = (month: number) => DAYS[month - 1] ?? 31;
export const isDate = (month: number, day: number) => Number.isInteger(month) && Number.isInteger(day) && month >= 1 && month <= 12 && day >= 1 && day <= getDays(month);

/** Days until the next one. People born on February 29 celebrate on March 1 in other years */
export function daysUntil({ month, day }: Pick<Entry, "month" | "day">, now = new Date()) {
    const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    let next = Date.UTC(now.getFullYear(), month - 1, day);
    if (next < today) next = Date.UTC(now.getFullYear() + 1, month - 1, day);
    return Math.round((next - today) / 86_400_000);
}

export const formatDate = ({ month, day }: Pick<Entry, "month" | "day">) => new Date(2024, month - 1, day).toLocaleDateString([], { month: "long", day: "numeric" });

export function getUpcoming(now = new Date()) {
    return Object.entries(settings.store.people)
        .filter(([, e]) => isDate(e.month, e.day))
        .map(([id, entry]) => ({ id, entry, days: daysUntil(entry, now) }))
        .sort((a, b) => a.days - b.days);
}
