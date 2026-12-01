/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType, sendBotMessage } from "@api/Commands";
import { CLIENT_AUTHOR, CLIENT_NAME } from "@shared/branding";
import definePlugin from "@utils/types";
import { AuthenticationStore, SelectedChannelStore } from "@webpack/common";

interface VoiceState {
    userId: string;
    sessionId: string;
    channelId?: string | null;
}

let startedAt = 0;
let messagesSent = 0;
let voiceMs = 0;
let voiceSince: number | null = null;

const getVoiceMs = () => voiceMs + (voiceSince === null ? 0 : Date.now() - voiceSince);

function setInVoice(inVoice: boolean) {
    if (inVoice) {
        voiceSince ??= Date.now();
    } else {
        voiceMs = getVoiceMs();
        voiceSince = null;
    }
}

function formatDuration(ms: number) {
    const minutes = Math.floor(ms / 60_000);
    return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export default definePlugin({
    name: "SessionStats",
    description: "Adds /stats, which shows this session's uptime, sent messages and voice time. Nothing is saved or uploaded",
    tags: ["Commands", "Fun"],
    authors: [CLIENT_AUTHOR],

    start() {
        startedAt = Date.now();
        messagesSent = 0;
        voiceMs = 0;
        voiceSince = SelectedChannelStore.getVoiceChannelId() ? Date.now() : null;
    },

    onBeforeMessageSend() {
        messagesSent++;
    },

    flux: {
        VOICE_STATE_UPDATES({ voiceStates }: { voiceStates: VoiceState[]; }) {
            for (const state of voiceStates) {
                if (state.userId !== AuthenticationStore.getId()) continue;
                if (state.sessionId !== AuthenticationStore.getSessionId()) continue;
                setInVoice(!!state.channelId);
            }
        }
    },

    commands: [{
        name: "stats",
        description: "Show your stats for this session (only you can see them)",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute(_, ctx) {
            sendBotMessage(ctx.channel.id, {
                content: [
                    `**${CLIENT_NAME} session**`,
                    `Uptime: ${formatDuration(Date.now() - startedAt)}`,
                    `Messages sent: ${messagesSent}`,
                    `Voice time: ${formatDuration(getVoiceMs())}`
                ].join("\n")
            });
        }
    }]
});
