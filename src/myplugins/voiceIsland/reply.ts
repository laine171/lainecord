/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { sendMessage } from "@utils/discord";
import { ChannelStore, PermissionsBits, PermissionStore } from "@webpack/common";

import { canSeeChannel } from "../privacyMode/state";

export function canReply(channelId: string) {
    const channel = ChannelStore.getChannel(channelId);
    if (!channel || !canSeeChannel(channelId)) return false;
    if (!channel.guild_id) return !channel.isSystemDM?.();
    return PermissionStore.can(channel.isThread?.() ? PermissionsBits.SEND_MESSAGES_IN_THREADS : PermissionsBits.SEND_MESSAGES, channel);
}

/** Sends right away. By default Discord waits until the channel has been opened once */
export const sendReply = (channelId: string, content: string) => sendMessage(channelId, { content }, false);
