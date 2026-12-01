/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";

import { matchesShortcut } from "../privacyMode/shortcut";
import { closeTown, settings, toggleTown } from "./Town";

function onKeyDown(e: KeyboardEvent) {
    if (e.repeat || !matchesShortcut(e, settings.store.shortcut)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    toggleTown();
}

export default definePlugin({
    name: "Town",
    description: "A little game to walk around in with your avatar. Fish, grow a garden, do jobs, play at the arcade and visit your friends' rooms. Open it with Alt+T or /town",
    tags: ["Friends", "Fun"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    commands: [{
        name: "town",
        description: "Walk around in your town",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => toggleTown()
    }],

    start() {
        document.addEventListener("keydown", onKeyDown, true);
    },

    stop() {
        document.removeEventListener("keydown", onKeyDown, true);
        closeTown();
    }
});
