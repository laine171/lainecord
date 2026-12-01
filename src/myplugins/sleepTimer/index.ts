/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType, ApplicationCommandOptionType, findOption, sendBotMessage } from "@api/Commands";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";

import { getSleepTimerEnd, isSleepTimerRunning, MAX_MINUTES, settings, startSleepTimer, stopSleepTimer } from "./timer";

export default definePlugin({
    name: "SleepTimer",
    description: "Pauses Spotify and leaves your call after a while. Start it in Control Center, with Spotlight or with /sleep",
    tags: ["Voice", "Utility"],
    authors: [CLIENT_AUTHOR],
    dependencies: ["SpotifyAPI"],
    enabledByDefault: true,
    settings,

    stop: stopSleepTimer,

    commands: [
        {
            name: "sleep",
            description: "Pause Spotify and leave your call after a while",
            inputType: ApplicationCommandInputType.BUILT_IN,
            options: [{
                name: "minutes",
                description: "How long to wait",
                type: ApplicationCommandOptionType.STRING,
                required: false
            }],
            execute(args, ctx) {
                const input = findOption<string>(args, "minutes");
                const reply = (content: string) => void sendBotMessage(ctx.channel.id, { content });

                if (input === undefined && isSleepTimerRunning())
                    return reply(`${Math.ceil((getSleepTimerEnd() - Date.now()) / 60_000)} minute(s) left. Use /sleep-stop to cancel.`);
                const minutes = input === undefined ? 30 : Number(input);
                if (!(minutes >= 1 && minutes <= MAX_MINUTES)) return reply(`Minutes must be a number from 1 to ${MAX_MINUTES}.`);

                startSleepTimer(minutes);
                reply(`Sleep timer set for ${minutes} minute(s).`);
            }
        },
        {
            name: "sleep-stop",
            description: "Cancel the sleep timer",
            inputType: ApplicationCommandInputType.BUILT_IN,
            execute(_, ctx) {
                const content = isSleepTimerRunning() ? "Sleep timer cancelled." : "No sleep timer is running.";
                stopSleepTimer();
                sendBotMessage(ctx.channel.id, { content });
            }
        }
    ]
});
