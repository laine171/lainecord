/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType, ApplicationCommandOptionType, findOption, sendBotMessage } from "@api/Commands";
import { showNotification } from "@api/Notifications";
import { definePluginSettings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin, { OptionType } from "@utils/types";

import { removeActivity, setActivity } from "../voiceIsland/store";

let timer: ReturnType<typeof setTimeout> | undefined;
let endsAt = 0;

function cancelTimer() {
    clearTimeout(timer);
    timer = undefined;
    removeActivity("focus");
}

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

    stop: cancelTimer,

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

                if (timer && input === undefined)
                    return reply(`${Math.ceil((endsAt - Date.now()) / 60_000)} minute(s) left. Use /focus-stop to cancel.`);

                const minutes = input === undefined ? settings.store.defaultMinutes : Number(input);
                if (!(minutes >= 1 && minutes <= 1440))
                    return reply("Minutes must be a number from 1 to 1440.");

                cancelTimer();
                endsAt = Date.now() + minutes * 60_000;
                setActivity({ id: "focus", icon: "timer", title: "Focus", endsAt, action: { label: "Stop", run: cancelTimer } });
                timer = setTimeout(() => {
                    cancelTimer();
                    showNotification({
                        title: "Focus timer finished",
                        body: `Your ${minutes} minute timer is done.`,
                        permanent: true
                    });
                }, minutes * 60_000);

                reply(`Focus timer started for ${minutes} minute(s).`);
            }
        },
        {
            name: "focus-stop",
            description: "Cancel the running focus timer",
            inputType: ApplicationCommandInputType.BUILT_IN,
            execute(_, ctx) {
                const content = timer ? "Focus timer cancelled." : "No focus timer is running.";
                cancelTimer();
                sendBotMessage(ctx.channel.id, { content });
            }
        }
    ]
});
