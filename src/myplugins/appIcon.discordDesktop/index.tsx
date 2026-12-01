/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { definePluginSettings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin, { OptionType, PluginNative } from "@utils/types";

import { drawIcon, ICONS } from "./draw";

// Missing until the app was restarted after the update that added it
const Native = VencordNative.pluginHelpers.AppIcon as PluginNative<typeof import("./native")> | undefined;

function Choices() {
    const { icon } = settings.use(["icon"]);
    return (
        <div className="vc-app-icons" role="radiogroup" aria-label="App icon">
            <button type="button" role="radio" aria-checked={icon === ""} onClick={() => settings.store.icon = ""}>
                <span className="vc-app-icons-none" />
                Discord
            </button>
            {Object.entries(ICONS).map(([id, { name }]) => (
                <button key={id} type="button" role="radio" aria-checked={icon === id} onClick={() => settings.store.icon = id}>
                    <img src={drawIcon(id, 128)} alt="" draggable={false} />
                    {name}
                </button>
            ))}
            <p>{Native
                ? "Changes the icon on the window and in the taskbar. If Discord is pinned to your taskbar, Windows may keep showing the pinned icon. Going back to Discord's needs a restart."
                : "Restart Discord once to use this."}</p>
        </div>
    );
}

const settings = definePluginSettings({
    choices: {
        type: OptionType.COMPONENT,
        component: Choices
    },
    icon: {
        type: OptionType.STRING,
        description: "Icon",
        default: "",
        hidden: true,
        onChange: apply
    }
});

function apply() {
    const { icon } = settings.store;
    Native?.setIcon(Object.hasOwn(ICONS, icon) ? drawIcon(icon, 256) : null);
}

export default definePlugin({
    name: "AppIcon",
    description: "Choose an icon for the window and taskbar",
    tags: ["Appearance"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    start() {
        if (settings.store.icon) apply();
    },

    stop() {
        Native?.setIcon(null);
    }
});
