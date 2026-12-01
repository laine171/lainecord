/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const DAY_STARTS = 7;
export const NIGHT_STARTS = 19;

export const isNight = (date: Date) => date.getHours() < DAY_STARTS || date.getHours() >= NIGHT_STARTS;

/** Milliseconds until the next switch between day and night */
export function msUntilSwitch(now: Date) {
    const next = new Date(now);
    next.setHours(isNight(now) ? DAY_STARTS : NIGHT_STARTS, 0, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    return next.getTime() - now.getTime();
}
