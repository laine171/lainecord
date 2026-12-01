/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChannelStore, MessageStore, ReadStateStore, SelectedChannelStore } from "@webpack/common";

import { canSeeChannel } from "../privacyMode/state";

/** Newest first. Only in memory */
let visited: string[] = [];
const MAX_VISITED = 20;
export const MAX_CARDS = 9;

export function visit(channelId: string) {
    visited = [channelId, ...visited.filter(id => id !== channelId)].slice(0, MAX_VISITED);
}

export const resetVisited = () => void (visited = []);

const TEXT_TYPES = [0, 1, 3, 5, 10, 11, 12];

export interface Card {
    channelId: string;
    unread: boolean;
    messages: any[];
}

/** Where you were, then whoever wrote to you. The chat that is open is left out */
export function getCards(): Card[] {
    const current = SelectedChannelStore.getChannelId();
    const dms = ChannelStore.getSortedPrivateChannels().map(c => c.id);
    const unread = dms.filter(id => ReadStateStore.hasUnread(id));
    const ids = [...new Set([...unread.slice(0, 4), ...visited, ...dms])];
    return ids
        .filter(id => {
            const channel = ChannelStore.getChannel(id);
            return id !== current && channel && TEXT_TYPES.includes(channel.type) && canSeeChannel(id);
        })
        .slice(0, MAX_CARDS)
        .map(channelId => ({
            channelId,
            unread: ReadStateStore.hasUnread(channelId),
            // Whatever is there already. Nothing is requested
            messages: ((MessageStore.getMessages(channelId) as any)?.toArray?.() ?? []).filter((m: any) => m.author).slice(-4)
        }));
}
