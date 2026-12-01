/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { definePluginSettings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelStore, Menu, PopoutActions, PopoutWindowStore, SelectedChannelStore, showToast, UserStore } from "@webpack/common";

import { matchesShortcut } from "../privacyMode/shortcut";
import { canSeeChannel, onPrivacyChange } from "../privacyMode/state";
import { PopoutChat } from "./Chat";

const PREFIX = "DISCORD_LAINECORD_CHAT_";
const logger = new Logger("PopoutChat");
let removePrivacyListener: (() => void) | undefined;

const settings = definePluginSettings({
    shortcut: {
        type: OptionType.STRING,
        description: "Keyboard shortcut, like Alt+P",
        default: "Alt+P"
    },
    onTop: {
        type: OptionType.BOOLEAN,
        description: "Keep new windows on top of other apps",
        default: true
    }
});

export function popOut(channelId: string | null | undefined) {
    if (!channelId || !ChannelStore.getChannel(channelId) || !canSeeChannel(channelId)) return;
    const key = PREFIX + channelId;
    try {
        PopoutActions.open(key, () => (
            <ErrorBoundary message="This chat couldn't be shown.">
                <PopoutChat channelId={channelId} windowKey={key} />
            </ErrorBoundary>
        ), { defaultWidth: 360, defaultHeight: 540, defaultAlwaysOnTop: settings.store.onTop, minWidth: 280, minHeight: 320 } as any);
    } catch (e) {
        logger.error("Failed to open", e);
        showToast({ text: "Discord couldn't open a window", variant: "critical" });
    }
}

export const popOutHere = () => popOut(SelectedChannelStore.getChannelId());

const getOpen = () => (PopoutWindowStore?.getWindowKeys() ?? []).filter(k => k.startsWith(PREFIX));

function closeHidden() {
    for (const key of getOpen()) if (!canSeeChannel(key.slice(PREFIX.length))) PopoutActions.close(key);
}

function onKeyDown(e: KeyboardEvent) {
    if (e.repeat || !matchesShortcut(e, settings.store.shortcut)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    popOutHere();
}

const menuItem = (id: string) => (
    <Menu.MenuGroup key="vc-pop">
        <Menu.MenuItem id="vc-pop-open" label="Pop out chat" action={() => popOut(id)} />
    </Menu.MenuGroup>
);

export default definePlugin({
    name: "PopoutChat",
    description: "Open a chat in a small window that stays on top, for while you play or watch something. Press Alt+P or right click a chat",
    tags: ["Chat", "Utility"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    contextMenus: {
        "user-context"(children, { user }: { user?: { id: string; }; }) {
            const id = user && user.id !== UserStore.getCurrentUser()?.id && ChannelStore.getDMFromUserId(user.id);
            if (id) children.push(menuItem(id));
        },
        "gdm-context"(children, { channel }: { channel?: { id: string; }; }) {
            if (channel) children.push(menuItem(channel.id));
        },
        "channel-context"(children, { channel }: { channel?: { id: string; type: number; }; }) {
            // Text and announcement channels
            if (channel && (channel.type === 0 || channel.type === 5)) children.push(menuItem(channel.id));
        }
    },

    commands: [{
        name: "popout",
        description: "Open this chat in a small window",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => popOutHere()
    }],

    start() {
        document.addEventListener("keydown", onKeyDown, true);
        removePrivacyListener = onPrivacyChange(closeHidden);
    },

    stop() {
        document.removeEventListener("keydown", onKeyDown, true);
        removePrivacyListener?.();
        for (const key of getOpen()) PopoutActions.close(key);
    }
});
