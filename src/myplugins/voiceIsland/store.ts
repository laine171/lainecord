/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useEffect, useReducer } from "@webpack/common";

export type IconName = "timer" | "upload" | "screen" | "mic" | "micOff" | "headphones" | "deaf" | "palette" | "copy" | "moon";

export interface Activity {
    id: string;
    icon: IconName;
    title: string;
    /** Unix timestamp in ms. Shows a countdown */
    endsAt?: number;
    /** 0 to 1. Shows a progress bar */
    progress?: number;
    action?: { label: string; run(): void; };
}

export interface Banner {
    id: string;
    channelId: string;
    authorId: string;
    title: string;
    text: string;
}

const state = {
    activities: new Map<string, Activity>(),
    moment: null as { icon: IconName; text: string; } | null,
    banners: [] as Banner[],
    /** Whether the user is interacting with a panel that shouldn't be replaced under their cursor */
    busy: false,
    controlCenter: false,
    locked: false
};

const listeners = new Set<() => void>();
let momentTimer: ReturnType<typeof setTimeout>;

export function updateIsland(update: (s: typeof state) => void) {
    update(state);
    listeners.forEach(l => l());
}

export function useIsland() {
    const [, rerender] = useReducer(n => n + 1, 0);
    useEffect(() => {
        listeners.add(rerender);
        return () => void listeners.delete(rerender);
    }, []);
    return state;
}

export const setActivity = (activity: Activity) => updateIsland(s => s.activities.set(activity.id, activity));

export function removeActivity(id: string) {
    if (state.activities.has(id)) updateIsland(s => s.activities.delete(id));
}

export function showMoment(icon: IconName, text: string) {
    clearTimeout(momentTimer);
    updateIsland(s => s.moment = { icon, text });
    momentTimer = setTimeout(() => updateIsland(s => s.moment = null), 1600);
}

export const pushBanner = (banner: Banner) => updateIsland(s => s.banners = [...s.banners, banner].slice(-5));
export const dismissBanner = (id: string) => updateIsland(s => s.banners = s.banners.filter(b => b.id !== id));

export function resetIsland() {
    clearTimeout(momentTimer);
    state.activities.clear();
    Object.assign(state, { moment: null, banners: [], busy: false, controlCenter: false, locked: false });
}
