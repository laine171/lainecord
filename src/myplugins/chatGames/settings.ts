/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

export const settings = definePluginSettings({
    /** What you chose in games that aren't over */
    secrets: {
        type: OptionType.CUSTOM,
        default: {} as Record<string, string>
    }
});
