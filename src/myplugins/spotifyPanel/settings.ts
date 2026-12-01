/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

export const settings = definePluginSettings({
    shortcut: {
        type: OptionType.STRING,
        description: "Keyboard shortcut to open and close it",
        default: "Ctrl+Shift+J"
    },
    showButton: {
        type: OptionType.BOOLEAN,
        description: "Show a button above the server list",
        default: true
    },
    open: {
        type: OptionType.BOOLEAN,
        description: "Whether it is open",
        default: false,
        hidden: true
    },
    mini: {
        type: OptionType.BOOLEAN,
        description: "Whether it is small",
        default: false,
        hidden: true
    },
    x: {
        type: OptionType.CUSTOM,
        default: null as number | null
    },
    y: {
        type: OptionType.CUSTOM,
        default: null as number | null
    }
});

export const togglePanel = () => settings.store.open = !settings.store.open;
