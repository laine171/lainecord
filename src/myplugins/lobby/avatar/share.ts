/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChannelStore, RelationshipStore, UserStore } from "@webpack/common";

import { findCode } from "./options";
import { setPerson } from "./store";

/*
 * There is no server. A code is only ever taken from something the person themself wrote:
 * a message, their custom status or their profile. Discord makes sure who wrote it.
 */

const isFriend = (id: unknown): id is string => typeof id === "string" && id !== UserStore.getCurrentUser()?.id && RelationshipStore.isFriend(id);

export function readText(authorId: unknown, text: unknown) {
    if (typeof text !== "string" || !text.includes("lainecord:") || !isFriend(authorId)) return;
    const code = findCode(text);
    if (code) setPerson(authorId, code, true);
}

const readMessage = (message: any) => {
    // Forwarded and quoted codes aren't theirs
    if (message?.author?.bot || message?.webhookId || message?.webhook_id) return;
    readText(message?.author?.id, message?.content);
};

export const shareFlux = {
    MESSAGE_CREATE({ message, optimistic }: { message: any; optimistic?: boolean; }) {
        if (!optimistic) readMessage(message);
    },
    LOAD_MESSAGES_SUCCESS({ messages }: { messages?: any[]; }) {
        // Newest first
        if (Array.isArray(messages)) for (let i = messages.length - 1; i >= 0; i--) readMessage(messages[i]);
    },
    PRESENCE_UPDATES({ updates }: { updates?: any[]; }) {
        if (!Array.isArray(updates)) return;
        for (const { user, activities } of updates) {
            const custom = Array.isArray(activities) ? activities.find((a: any) => a?.type === 4) : null;
            if (custom?.state) readText(user?.id, custom.state);
        }
    },
    USER_PROFILE_FETCH_SUCCESS({ userProfile }: { userProfile?: any; }) {
        readText(userProfile?.user?.id, userProfile?.user_profile?.bio ?? userProfile?.user?.bio);
    }
};

export const isPrivateChannel = (id: string) => {
    const channel = ChannelStore.getChannel(id);
    return channel?.type === 1 ? channel.getRecipientId?.() ?? null : null;
};
