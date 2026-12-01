/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { NavContextMenuPatchCallback } from "@api/ContextMenu";
import { Menu, UserStore } from "@webpack/common";

import { AllowKind, isAllowed, setAllowed } from "./state";

function makeItem(kind: AllowKind, id: string) {
    const allowed = isAllowed(kind, id);
    return (
        <Menu.MenuGroup key="vc-privacy">
            <Menu.MenuItem
                id="vc-privacy-toggle"
                label={allowed ? "Hide in Privacy Mode" : "Show in Privacy Mode"}
                action={() => setAllowed(kind, id, !allowed)}
            />
        </Menu.MenuGroup>
    );
}

export const contextMenus: Record<string, NavContextMenuPatchCallback> = {
    "user-context"(children, { user }: { user?: { id: string; }; }) {
        if (user && user.id !== UserStore.getCurrentUser()?.id) children.push(makeItem("users", user.id));
    },
    "gdm-context"(children, { channel }: { channel?: { id: string; }; }) {
        if (channel) children.push(makeItem("channels", channel.id));
    },
    "guild-context"(children, { guild }: { guild?: { id: string; }; }) {
        if (guild) children.push(makeItem("guilds", guild.id));
    }
};
