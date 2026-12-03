/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import ErrorBoundary from "@components/ErrorBoundary";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { ChannelStore, createRoot, Menu, UserStore } from "@webpack/common";
import type { Root } from "react-dom/client";

import { Pins } from "./Pins";
import { isPinned, MAX_PINS, setPinned, settings } from "./settings";

const LIST = '[class*="privateChannels_"] > [class*="searchBar_"]';

let container: HTMLElement | undefined;
let root: Root | undefined;
let observer: MutationObserver | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;

// Discord builds the list anew when you come back from a server
function attach() {
    timer = undefined;
    if (!container || container.isConnected) return;
    document.querySelector(LIST)?.after(container);
}

function onMutation() {
    // The list of direct messages only shows outside of servers
    if (container?.isConnected || timer || !location.pathname.startsWith("/channels/@me")) return;
    timer = setTimeout(attach, 100);
}

function pinItem(id: string | undefined) {
    if (!id) return null;
    const pinned = isPinned(id);
    const full = !pinned && settings.store.pins.length >= MAX_PINS;
    return (
        <Menu.MenuGroup key="vc-pins">
            <Menu.MenuItem
                id="vc-pins-toggle"
                label={pinned ? "Unpin chat" : "Pin chat"}
                subtext={full ? `You can pin up to ${MAX_PINS} chats` : undefined}
                disabled={full}
                action={() => setPinned(id, !pinned)}
            />
        </Menu.MenuGroup>
    );
}

export default definePlugin({
    name: "PinnedChats",
    description: "Keeps your favorite conversations as round bubbles above your direct messages. Right click one to pin it",
    tags: ["Friends", "Utility"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    contextMenus: {
        "user-context"(children, { user }: { user?: { id: string; }; }) {
            if (!user || user.id === UserStore.getCurrentUser()?.id) return;
            const item = pinItem(ChannelStore.getDMFromUserId(user.id));
            if (item) children.push(item);
        },
        "gdm-context"(children, { channel }: { channel?: { id: string; }; }) {
            const item = pinItem(channel?.id);
            if (item) children.push(item);
        }
    },

    start() {
        container = document.createElement("div");
        container.className = "vc-pins-root";
        root = createRoot(container);
        root.render(
            <ErrorBoundary noop>
                <Pins />
            </ErrorBoundary>
        );
        attach();
        observer = new MutationObserver(onMutation);
        observer.observe(document.body, { childList: true, subtree: true });
    },

    stop() {
        observer?.disconnect();
        clearTimeout(timer);
        root?.unmount();
        container?.remove();
        observer = timer = root = container = undefined;
    }
});
