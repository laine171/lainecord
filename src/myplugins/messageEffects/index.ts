/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType, ApplicationCommandOptionType, findOption, sendBotMessage } from "@api/Commands";
import { definePluginSettings, Settings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin, { OptionType } from "@utils/types";
import { SelectedChannelStore } from "@webpack/common";

import { canSeeChannel } from "../privacyMode/state";
import { Effect, EFFECTS, findEffect, play, stopEffects } from "./engine";

const PAUSE = 8000;
let lastPlayed = 0;

const settings = definePluginSettings({
    automatic: {
        type: OptionType.BOOLEAN,
        description: "Play an effect when someone says something like happy birthday or congrats in the chat you have open",
        default: true
    }
});

const isAllowed = () => !Settings.liteMode.enabled && !matchMedia("(prefers-reduced-motion: reduce)").matches;

export default definePlugin({
    name: "MessageEffects",
    description: "Confetti, hearts, balloons, fireworks and snow when a message calls for it, like in iMessage. Only you see them. Try /effect",
    tags: ["Fun", "Chat"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    flux: {
        MESSAGE_CREATE({ message, channelId, optimistic }: { message: { content?: string; author?: { bot?: boolean; }; }; channelId: string; optimistic?: boolean; }) {
            if (optimistic || !settings.store.automatic || message.author?.bot || channelId !== SelectedChannelStore.getChannelId()) return;
            if (!document.hasFocus() || !isAllowed() || !canSeeChannel(channelId) || Date.now() - lastPlayed < PAUSE) return;
            const effect = findEffect(message.content ?? "");
            if (!effect) return;
            lastPlayed = Date.now();
            play(effect);
        }
    },

    commands: [{
        name: "effect",
        description: "Play an effect that only you see",
        inputType: ApplicationCommandInputType.BUILT_IN,
        options: [{
            name: "name",
            description: EFFECTS.join(", "),
            type: ApplicationCommandOptionType.STRING,
            required: false,
            choices: EFFECTS.map(e => ({ label: e, name: e, value: e }))
        }],
        execute(args, ctx) {
            const name = findOption<string>(args, "name", "confetti") as Effect;
            if (!EFFECTS.includes(name)) return void sendBotMessage(ctx.channel.id, { content: `Choose one of ${EFFECTS.join(", ")}.` });
            if (!isAllowed()) return void sendBotMessage(ctx.channel.id, { content: "Effects are off while Lite mode or reduced motion is on." });
            play(name);
        }
    }],

    stop: stopEffects
});
