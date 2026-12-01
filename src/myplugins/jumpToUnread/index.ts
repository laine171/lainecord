/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType } from "@api/Commands";
import { definePluginSettings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelRouter, ChannelStore, GuildChannelStore, GuildStore, ReadStateStore, SelectedChannelStore, showToast, UserGuildSettingsStore } from "@webpack/common";

import { matchesShortcut } from "../privacyMode/shortcut";
import { canSeeChannel } from "../privacyMode/state";

const settings = definePluginSettings({
    shortcut: {
        type: OptionType.STRING,
        description: "Keyboard shortcut, like Alt+U",
        default: "Alt+U"
    }
});

/** Direct messages first, then channels where someone mentioned you. Muted ones are skipped */
export function findUnread(): string | null {
    const current = SelectedChannelStore.getChannelId();
    const isWanted = (id: string) => id !== current && canSeeChannel(id);

    const dms = ChannelStore.getSortedPrivateChannels().map(c => c.id);
    const dm = dms.find(id => isWanted(id) && !UserGuildSettingsStore.isChannelMuted(null as any, id) && ReadStateStore.hasUnread(id));
    if (dm) return dm;

    for (const guildId of GuildStore.getGuildIds()) {
        if (UserGuildSettingsStore.isMuted(guildId)) continue;
        const { SELECTABLE } = GuildChannelStore.getChannels(guildId);
        const found = SELECTABLE.find(({ channel: { id } }) => isWanted(id) && ReadStateStore.getMentionCount(id) > 0 && !UserGuildSettingsStore.isChannelMuted(guildId, id));
        if (found) return found.channel.id;
    }
    return null;
}

export function jump() {
    const id = findUnread();
    if (id) ChannelRouter.transitionToChannel(id);
    else showToast({ text: "You're all caught up", variant: "success" });
}

function onKeyDown(e: KeyboardEvent) {
    if (e.repeat || !matchesShortcut(e, settings.store.shortcut)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    jump();
}

export default definePlugin({
    name: "JumpToUnread",
    description: "Press Alt+U to go to your next unread conversation: direct messages first, then channels where you were mentioned",
    tags: ["Shortcuts", "Utility"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    commands: [{
        name: "unread",
        description: "Go to your next unread conversation",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => jump()
    }],

    start() {
        document.addEventListener("keydown", onKeyDown, true);
    },

    stop() {
        document.removeEventListener("keydown", onKeyDown, true);
    }
});
