/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType, ApplicationCommandOptionType, findOption, sendBotMessage } from "@api/Commands";
import { definePluginSettings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin, { OptionType } from "@utils/types";

import { getFocusEnd, isFocusRunning, startFocus, stopFocus } from "./timer";

const settings = definePluginSettings({
    defaultMinutes: {
        type: OptionType.NUMBER,
        description: "Timer length when you don't give /focus a number of minutes",
        default: 25,
        min: 1,
        max: 1440
    }
});

export default definePlugin({
    name: "FocusTimer",
    description: "Adds /focus and /focus-stop, which run a timer and notify you when it ends",
    tags: ["Commands", "Utility"],
    authors: [CLIENT_AUTHOR],
    settings,

    stop: stopFocus,

    commands: [
        {
            name: "focus",
            description: "Start a focus timer, or check the one that is running",
            inputType: ApplicationCommandInputType.BUILT_IN,
            options: [{
                name: "minutes",
                description: "How long to focus for",
                type: ApplicationCommandOptionType.STRING,
                required: false
            }],
            execute(args, ctx) {
                const input = findOption<string>(args, "minutes");
                const reply = (content: string) => void sendBotMessage(ctx.channel.id, { content });

                if (isFocusRunning() && input === undefined)
                    return reply(`${Math.ceil((getFocusEnd() - Date.now()) / 60_000)} minute(s) left. Use /focus-stop to cancel.`);

                const minutes = input === undefined ? settings.store.defaultMinutes : Number(input);
                if (!(minutes >= 1 && minutes <= 1440))
                    return reply("Minutes must be a number from 1 to 1440.");

                startFocus(minutes);
                reply(`Focus timer started for ${minutes} minute(s).`);
            }
        },
        {
            name: "focus-stop",
            description: "Cancel the running focus timer",
            inputType: ApplicationCommandInputType.BUILT_IN,
            execute(_, ctx) {
                const content = isFocusRunning() ? "Focus timer cancelled." : "No focus timer is running.";
                stopFocus();
                sendBotMessage(ctx.channel.id, { content });
            }
        }
    ]
});
