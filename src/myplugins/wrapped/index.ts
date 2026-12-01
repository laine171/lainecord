/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { ChannelStore, RelationshipStore, SelectedChannelStore, UserStore, VoiceStateStore } from "@webpack/common";

import { SpotifyStore } from "../voiceIsland/SpotifyStore";
import { countCall, countGot, countSent, countSong, flush, settings } from "./data";
import { openWrapped } from "./Wrapped";

let interval: ReturnType<typeof setInterval> | undefined;

const getFriend = (channelId: string) => {
    const channel = ChannelStore.getChannel(channelId);
    const id = channel?.type === 1 ? channel.getRecipientId?.() : null;
    return id && RelationshipStore.isFriend(id) ? id : null;
};

const onUnload = () => flush();

function tick() {
    try {
        const { track } = SpotifyStore;
        if (SpotifyStore.isPlaying && track) countSong(`${track.name} by ${track.artists.map(a => a.name).join(", ")}`);
        const channelId = SelectedChannelStore.getVoiceChannelId();
        if (!channelId) return;
        const me = UserStore.getCurrentUser()?.id;
        for (const { userId } of Object.values(VoiceStateStore.getVoiceStatesForChannel(channelId) ?? {})) {
            if (userId !== me && RelationshipStore.isFriend(userId)) countCall(userId);
        }
    } catch { }
}

export default definePlugin({
    name: "Wrapped",
    description: "A look back at your month: messages, friends, calls and music, told as a story. Type /wrapped. Everything stays on your PC",
    tags: ["Fun", "Friends"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    commands: [{
        name: "wrapped",
        description: "Look back at your month",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => openWrapped()
    }],

    flux: {
        MESSAGE_CREATE({ message, channelId, optimistic }: { message: any; channelId: string; optimistic?: boolean; }) {
            if (optimistic || !message?.author || message.author.bot) return;
            const friend = getFriend(channelId);
            if (message.author.id === UserStore.getCurrentUser()?.id) countSent(friend, new Date().getHours());
            else if (friend === message.author.id) countGot(friend!);
        }
    },

    start() {
        interval = setInterval(tick, 60_000);
        window.addEventListener("beforeunload", onUnload);
    },

    stop() {
        clearInterval(interval);
        window.removeEventListener("beforeunload", onUnload);
        flush();
    }
});
