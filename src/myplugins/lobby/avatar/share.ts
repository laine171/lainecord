/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChannelStore, MessageStore, RelationshipStore, SelectedChannelStore, UserProfileStore, UserStore } from "@webpack/common";

import { findRoomCode } from "../room/room";
import { getAllActivities, onFriendAvatar, onPresence } from "./auto";
import { findAuto, findCode } from "./options";
import { setPerson, setRoomOf, settings } from "./store";

/*
 * There is no server. A code is only ever taken from something the person themself wrote:
 * a message, their custom status or their profile. Discord makes sure who wrote it.
 */

const isFriend = (id: unknown): id is string => typeof id === "string" && id !== UserStore.getCurrentUser()?.id && RelationshipStore.isFriend(id);

/** Old things only fill gaps, so they don't replace something newer */
export function readText(authorId: unknown, text: unknown, old = false) {
    if (typeof text !== "string" || !/laine(?:cord|room2?):/i.test(text) || !isFriend(authorId)) return;
    const code = findCode(text);
    if (code && !(old && settings.store.people[authorId]?.own)) setPerson(authorId, code, true);
    const room = findRoomCode(text);
    if (room && !(old && settings.store.rooms[authorId])) setRoomOf(authorId, room);
}

const readMessage = (message: any, old = false) => {
    // Forwarded and quoted codes aren't theirs
    if (message?.author?.bot || message?.webhookId || message?.webhook_id) return;
    readText(message?.author?.id, message?.content, old);
};

const readActivities = (id: unknown, activities: unknown, old = false) => {
    const auto = isFriend(id) && findAuto(activities);
    // That one is always what they wear now
    if (auto) {
        onFriendAvatar(id);
        return setPerson(id, auto, true);
    }
    const custom = Array.isArray(activities) ? activities.find((a: any) => a?.type === 4) : null;
    if (custom?.state) readText(id, custom.state, old);
};

/** Messages of a chat that Discord already has, so it won't load them again */
function readCached(channelId: string | null | undefined) {
    if (!channelId) return;
    // Newest first, as only the first one counts
    for (const message of [...(MessageStore.getMessages(channelId) as any)?.toArray?.() ?? []].reverse()) readMessage(message, true);
}

/** Everything that was there before we could listen */
export function readKnown() {
    for (const id of RelationshipStore.getFriendIDs()) {
        readActivities(id, getAllActivities(id), true);
        readText(id, (UserProfileStore.getUserProfile(id) as any)?.bio, true);
    }
    readCached(SelectedChannelStore.getChannelId());
}

export const shareFlux = {
    // Friends who were already online aren't updates
    CONNECTION_OPEN_SUPPLEMENTAL({ presences }: { presences?: any[]; }) {
        if (Array.isArray(presences)) for (const p of presences) readActivities(p?.user?.id ?? p?.user_id, p?.activities, true);
    },
    CHANNEL_SELECT({ channelId }: { channelId?: string | null; }) {
        readCached(channelId);
    },
    LOAD_MESSAGES_AROUND_SUCCESS({ messages }: { messages?: any[]; }) {
        if (Array.isArray(messages)) for (let i = messages.length - 1; i >= 0; i--) readMessage(messages[i], true);
    },
    MESSAGE_UPDATE({ message }: { message?: any; }) {
        if (message?.author) readMessage(message);
    },
    MESSAGE_CREATE({ message, optimistic }: { message: any; optimistic?: boolean; }) {
        if (!optimistic) readMessage(message);
    },
    LOAD_MESSAGES_SUCCESS({ messages }: { messages?: any[]; }) {
        // Newest first
        if (Array.isArray(messages)) for (let i = messages.length - 1; i >= 0; i--) readMessage(messages[i]);
    },
    PRESENCE_UPDATES({ updates }: { updates?: any[]; }) {
        if (!Array.isArray(updates)) return;
        onPresence(updates);
        for (const update of updates) readActivities(update?.user?.id, update?.activities);
    },
    USER_PROFILE_FETCH_SUCCESS({ userProfile }: { userProfile?: any; }) {
        readText(userProfile?.user?.id, userProfile?.user_profile?.bio ?? userProfile?.user?.bio);
    }
};

export const isPrivateChannel = (id: string) => {
    const channel = ChannelStore.getChannel(id);
    return channel?.type === 1 ? channel.getRecipientId?.() ?? null : null;
};
