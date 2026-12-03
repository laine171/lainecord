/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

export type NotificationMode = "hidden" | "all" | "none";

export const settings = definePluginSettings({
    active: {
        type: OptionType.BOOLEAN,
        description: "Whether Privacy Mode is on",
        default: false,
        hidden: true
    },
    users: {
        type: OptionType.CUSTOM,
        default: [] as string[]
    },
    channels: {
        type: OptionType.CUSTOM,
        default: [] as string[]
    },
    guilds: {
        type: OptionType.CUSTOM,
        default: [] as string[]
    },
    shortcut: {
        type: OptionType.STRING,
        description: "Keyboard shortcut",
        default: "Ctrl+Shift+P",
        hidden: true
    },
    notifications: {
        type: OptionType.SELECT,
        description: "Notifications to hide while Privacy Mode is on",
        options: [
            { label: "From hidden conversations", value: "hidden", default: true },
            { label: "All notifications", value: "all" },
            { label: "None", value: "none" }
        ],
        hidden: true
    },
    autoEnable: {
        type: OptionType.BOOLEAN,
        description: "Turn on automatically when streaming is detected",
        default: false,
        hidden: true
    },
    /** Turning on by itself used to be the default. It was switched off once for everybody */
    manualSince: {
        type: OptionType.BOOLEAN,
        description: "Turning on by itself was switched off once",
        default: false,
        hidden: true
    },
    autoDisable: {
        type: OptionType.BOOLEAN,
        description: "Turn off again when streaming ends",
        default: false,
        hidden: true
    },
    indicator: {
        type: OptionType.BOOLEAN,
        description: "Show a small indicator while Privacy Mode is on",
        default: false,
        hidden: true
    }
});
