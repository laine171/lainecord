/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

export const MAX_PINS = 9;

export const settings = definePluginSettings({
    pins: {
        type: OptionType.CUSTOM,
        default: [] as string[]
    }
});

export const isPinned = (id: string) => settings.store.pins.includes(id);

export function setPinned(id: string, pinned: boolean) {
    const others = settings.store.pins.filter(p => p !== id);
    settings.store.pins = pinned ? [...others, id].slice(0, MAX_PINS) : others;
}

/** Moves a pin to where another one is now */
export function movePin(id: string, target: string | undefined) {
    const pins = [...settings.store.pins];
    const from = pins.indexOf(id), to = pins.indexOf(target!);
    if (from < 0 || to < 0 || from === to) return;
    pins.splice(to, 0, pins.splice(from, 1)[0]);
    settings.store.pins = pins;
}
