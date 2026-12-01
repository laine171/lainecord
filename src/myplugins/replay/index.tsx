/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { Menu, SelectedChannelStore } from "@webpack/common";

import { openReplay } from "./Replay";

export function replayHere() {
    const channelId = SelectedChannelStore.getChannelId();
    if (channelId) openReplay(channelId);
}

export default definePlugin({
    name: "Replay",
    description: "Watch a chat you missed as if it were happening live. Right click a message and choose Replay from here, or type /replay",
    tags: ["Chat", "Fun"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,

    contextMenus: {
        message(children, { message }: { message?: { id: string; channel_id: string; }; }) {
            if (!message?.id) return;
            children.push(
                <Menu.MenuGroup key="vc-replay">
                    <Menu.MenuItem id="vc-replay-open" label="Replay from here" action={() => openReplay(message.channel_id, message.id)} />
                </Menu.MenuGroup>
            );
        }
    },

    commands: [{
        name: "replay",
        description: "Watch this chat like it happens live",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => replayHere()
    }]
});
