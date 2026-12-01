/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChannelStore, MessageStore, PresenceStore, TypingStore, UserStore } from "@webpack/common";

import { canSeeChannel, canSeeUser } from "../privacyMode/state";
import { getName } from "../voiceIsland/parts";

export interface Buddy {
    id: string;
    me: boolean;
    name: string;
    picture: string | undefined;
    typing: boolean;
    asleep: boolean;
}

/** Jumps, and typing of your own, which Discord doesn't count as typing */
const jumps = new Map<string, { at: number; emote: string | null; }>();
let ownTyping: { channelId: string; until: number; } | null = null;

export const JUMP = 900;
const FEELING = 2600;

export function jump(id: string, emote: string | null, now = Date.now()) {
    if (jumps.size > 60) jumps.clear();
    jumps.set(id, { at: now, emote });
}
export const getJump = (id: string, now = Date.now()) => {
    const j = jumps.get(id);
    return j && now - j.at < (j.emote ? FEELING : JUMP) ? { progress: (now - j.at) / JUMP, emote: j.emote } : null;
};
export const isJumping = (now = Date.now()) => [...jumps.keys()].some(id => getJump(id, now));

export function setOwnTyping(channelId: string | null, now = Date.now()) {
    ownTyping = channelId ? { channelId, until: now + 6000 } : null;
}

const isAway = (id: string) => ["idle", "offline", "invisible", "unknown"].includes(PresenceStore.getStatus(id));

/** Who sits on the message box of a chat. Friends first, you last */
export function getBuddies(channelId: string, max: number, withMe: boolean, now = Date.now()): Buddy[] {
    const me = UserStore.getCurrentUser()?.id;
    const channel = ChannelStore.getChannel(channelId);
    if (!channel || !canSeeChannel(channelId)) return [];

    const typing = Object.keys(TypingStore.getTypingUsers(channelId) ?? {});
    let ids: string[];
    if (channel.type === 1) ids = [channel.getRecipientId?.() ?? channel.recipients?.[0]];
    else {
        // Whoever wrote last, and whoever is about to
        const recent: string[] = ((MessageStore.getMessages(channelId) as any)?.toArray?.() ?? []).slice(-40).reverse().map((m: any) => m.author?.id);
        ids = [...typing, ...recent];
    }
    const others = [...new Set(ids)]
        .filter(id => id && id !== me && canSeeUser(id) && UserStore.getUser(id) && !UserStore.getUser(id).bot)
        .slice(0, max)
        // Keeps everyone in their seat when somebody else writes
        .sort((a, b) => a.localeCompare(b));

    const buddies = others.map((id): Buddy => ({
        id,
        me: false,
        name: getName(id, channel.guild_id),
        picture: UserStore.getUser(id)?.getAvatarURL(null, 64, false),
        typing: typing.includes(id),
        asleep: isAway(id)
    }));
    if (withMe && me && buddies.length) buddies.push({
        id: me,
        me: true,
        name: "You",
        picture: UserStore.getUser(me)?.getAvatarURL(null, 64, false),
        typing: ownTyping?.channelId === channelId && now < ownTyping.until,
        asleep: false
    });
    return buddies;
}
