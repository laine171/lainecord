/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings, Settings } from "@api/Settings";
import { getUserSettingLazy } from "@api/UserSettings";
import { Logger } from "@utils/Logger";
import { OptionType } from "@utils/types";

import { settings as pins } from "../pinnedChats/settings";
import { setPrivacyMode } from "../privacyMode/control";
import { isActive as isPrivate } from "../privacyMode/state";
import { showMoment } from "../voiceIsland/store";

export const MODE_IDS = ["gaming", "sleep", "streaming", "work"] as const;
export type ModeId = typeof MODE_IDS[number];
export type Status = "" | "dnd" | "idle" | "invisible";

export interface Mode {
    /** Empty leaves it alone */
    status: Status;
    silence: boolean;
    lite: boolean;
    privacy: boolean;
    /** Name of a theme. Empty leaves it alone */
    preset: string;
    /** Like 22:30. Empty when it has no schedule */
    from: string;
    to: string;
    /** Turns on by itself while playing or streaming */
    auto: boolean;
}

export const MODES: Record<ModeId, { name: string; icon: string; auto: string | null; }> = {
    gaming: { name: "Gaming", icon: "M7 8h10a5 5 0 0 1 4.8 6.4l-.6 2a2.6 2.6 0 0 1-4.5 1L15 15H9l-1.7 2.4a2.6 2.6 0 0 1-4.5-1l-.6-2A5 5 0 0 1 7 8zM8 10.5v3M6.5 12h3M15.5 11h.01M17.5 13h.01", auto: "While a game is running" },
    sleep: { name: "Sleep", icon: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z", auto: null },
    streaming: { name: "Streaming", icon: "M3 5h18v12H3zM9 21h6M12 14V8M9.5 10.5L12 8l2.5 2.5", auto: "While you share your screen" },
    work: { name: "Work", icon: "M4 8h16v11H4zM9 8V5h6v3M4 13h16", auto: null }
};

const DEFAULTS: Record<ModeId, Mode> = {
    gaming: { status: "", silence: true, lite: true, privacy: false, preset: "", from: "", to: "", auto: false },
    sleep: { status: "dnd", silence: true, lite: false, privacy: false, preset: "midnight", from: "", to: "", auto: false },
    streaming: { status: "", silence: true, lite: false, privacy: true, preset: "", from: "", to: "", auto: false },
    work: { status: "dnd", silence: true, lite: false, privacy: false, preset: "graphite", from: "", to: "", auto: false }
};

interface Before {
    status?: string;
    lite?: boolean;
    preset?: { name: string; enabled: boolean; };
}

export type Source = "you" | "auto" | "schedule";

export const settings = definePluginSettings({
    allowPinned: {
        type: OptionType.BOOLEAN,
        description: "Pinned chats still notify you while notifications are off",
        default: true
    },
    modes: {
        type: OptionType.CUSTOM,
        default: {} as Partial<Record<ModeId, Partial<Mode>>>
    },
    active: {
        type: OptionType.CUSTOM,
        default: null as { id: ModeId; source: Source; before: Before; } | null
    },
    /** Times that were switched off by hand, until they are over */
    skipped: {
        type: OptionType.CUSTOM,
        default: [] as string[]
    }
});

const StatusSetting = getUserSettingLazy<string>("status", "status")!;
const logger = new Logger("FocusModes");

export const getMode = (id: ModeId): Mode => ({ ...DEFAULTS[id], ...settings.store.modes[id] });
export const getActive = () => {
    const { active } = settings.store;
    return active && MODE_IDS.includes(active.id) ? active : null;
};

export function changeMode(id: ModeId, change: Partial<Mode>) {
    settings.store.modes = { ...settings.store.modes, [id]: { ...getMode(id), ...change } };
}

const attempt = (action: () => unknown) => {
    try {
        Promise.resolve(action()).catch(e => logger.error(e));
    } catch (e) {
        logger.error(e);
    }
};

export function turnOff(quiet = false) {
    const active = getActive();
    if (!active) return;
    const { id, before } = active;
    const mode = getMode(id);
    settings.store.active = null;

    // Only undo what is still the way the mode left it
    attempt(() => before.status !== undefined && StatusSetting.getSetting() === mode.status && StatusSetting.updateSetting(before.status));
    attempt(() => {
        if (before.lite !== undefined && Settings.liteMode.enabled) Settings.liteMode.enabled = before.lite;
        const theme = Settings.glassTheme;
        if (before.preset && theme.preset === mode.preset) {
            theme.preset = before.preset.name;
            theme.enabled = before.preset.enabled;
        }
    });
    // Privacy Mode stays on. Showing everything again is never automatic
    if (!quiet) showMoment("moon", `${MODES[id].name} off`);
}

export function turnOn(id: ModeId, source: Source = "you") {
    if (getActive()?.id === id) return;
    turnOff(true);

    const mode = getMode(id);
    const before: Before = {};
    if (mode.privacy) attempt(() => !isPrivate() && setPrivacyMode(true));
    if (mode.lite && !Settings.liteMode.enabled) {
        before.lite = false;
        Settings.liteMode.enabled = true;
    }
    const theme = Settings.glassTheme;
    if (mode.preset && (theme.preset !== mode.preset || !theme.enabled)) {
        before.preset = { name: theme.preset, enabled: theme.enabled };
        theme.preset = mode.preset;
        theme.enabled = true;
    }
    if (mode.status) attempt(() => {
        const current = StatusSetting.getSetting();
        if (current === mode.status) return;
        before.status = current;
        return StatusSetting.updateSetting(mode.status);
    });

    settings.store.active = { id, source, before };
    showMoment("moon", MODES[id].name);
}

/** Someone who switches it off by hand doesn't want it back a minute later */
export function turnOffByHand() {
    const active = getActive();
    if (active) settings.store.skipped = [...new Set([...settings.store.skipped, active.id])];
    turnOff();
}

export function blocksMessage(channelId: string) {
    const active = getActive();
    if (!active || !getMode(active.id).silence) return false;
    return !(settings.store.allowPinned && pins.store.pins.includes(channelId));
}

const toMinutes = (time: string) => {
    const m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(time);
    return m ? +m[1] * 60 + +m[2] : null;
};

/** Also understands times that go past midnight */
export function isScheduled({ from, to }: Pick<Mode, "from" | "to">, now: Date) {
    const start = toMinutes(from), end = toMinutes(to);
    if (start === null || end === null || start === end) return false;
    const time = now.getHours() * 60 + now.getMinutes();
    return start < end ? time >= start && time < end : time >= start || time < end;
}

/** Turns modes on and off by themselves. One that was turned on by hand is left alone */
export function check(state: { gaming: boolean; streaming: boolean; }, now = new Date()) {
    const wanted = MODE_IDS.map(id => {
        const mode = getMode(id);
        if (mode.auto && (id === "gaming" || id === "streaming") && state[id]) return { id, source: "auto" as const };
        if (isScheduled(mode, now)) return { id, source: "schedule" as const };
        return null;
    }).filter(w => w !== null);

    const skipped = settings.store.skipped.filter(id => wanted.some(w => w.id === id));
    if (skipped.length !== settings.store.skipped.length) settings.store.skipped = skipped;

    const active = getActive();
    if (active?.source === "you") return;
    const next = wanted.find(w => !skipped.includes(w.id));
    if (active && active.id !== next?.id) turnOff(!!next);
    if (next && getActive()?.id !== next.id) turnOn(next.id, next.source);
}
