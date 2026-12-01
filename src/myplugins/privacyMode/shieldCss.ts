/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export interface ShieldIds {
    /** DM and group channel ids */
    channels: string[];
    users: string[];
    /** Server ids and ids of folders that contain visible servers */
    guilds: string[];
    voiceHidden: boolean;
}

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const safe = (ids: string[]) => ids.filter(id => /^\d+$/.test(id));
const not = (selectors: string[]) => selectors.length ? `:not(${selectors.join(", ")})` : "";

/**
 * Hides every list entry that isn't allowed, no matter how it got there.
 * This covers loading, entries other plugins add, and filters that stop working after a Discord update.
 */
export function buildShieldCss({ channels, users, guilds, voiceHidden }: ShieldIds) {
    const channelIds = safe(channels);
    const serverBar = [...safe(guilds), ...channelIds];

    const rules = [
        `a[href^="/channels/@me/"]${not(channelIds.map(id => `[href="/channels/@me/${id}"]`))}`,
        ...DIGITS.map(d => `[data-list-item-id^="guildsnav___${d}"]${not(serverBar.map(id => `[data-list-item-id="guildsnav___${id}"]`))}`),
        ...DIGITS.map(d => `[data-list-item-id^="people"][data-list-item-id*="___${d}"]${not(safe(users).map(id => `[data-list-item-id$="___${id}"]`))}`),
        'a[href^="/message-requests"]',
        '[data-list-item-id*="message-requests"]'
    ];
    const css = `${rules.join(",\n")} { display: none !important; }`;

    return voiceHidden
        ? `${css}\n[class*="panels_"] [class*="connection_"] [class*="channel_"] { visibility: hidden !important; }`
        : css;
}

/** Covers the open page until a safe one is open */
export const PAGE_CSS = '[class*="base_"] > [class*="content_"] > [class*="page_"] { visibility: hidden !important; }';
