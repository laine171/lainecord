/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { managedStyleRootNode } from "@api/Styles";
import { createAndAppendStyle } from "@utils/css";
import { findStoreLazy } from "@webpack";
import { ChannelStore, SelectedChannelStore } from "@webpack/common";

import { buildShieldCss, PAGE_CSS } from "./shieldCss";
import { canSeeChannel, getAllowed, isActive } from "./state";

const SortedGuildStore = findStoreLazy("SortedGuildStore");

let listStyle: HTMLStyleElement | undefined;
let pageStyle: HTMLStyleElement | undefined;

/** Discord's data isn't available yet while loading. Until it is, only ids from the allowlist itself are shown */
function tryGet<T>(get: () => T, fallback: T): T {
    try {
        return get() ?? fallback;
    } catch {
        return fallback;
    }
}

export function updateListShield() {
    listStyle ??= createAndAppendStyle("vc-privacy-lists", managedStyleRootNode);
    if (!isActive()) {
        listStyle.textContent = "";
        return;
    }

    const users = getAllowed("users");
    const guilds = getAllowed("guilds");
    const dms = ChannelStore ? users.map(id => tryGet(() => ChannelStore.getDMFromUserId(id), null)).filter(id => id != null) as string[] : [];
    const folders = ChannelStore
        ? tryGet(() => SortedGuildStore.getGuildsTree().getRoots().filter((n: any) => n.type === "folder").map((n: any) => String(n.id)), [] as string[])
        : [];
    const voiceChannel = SelectedChannelStore && tryGet(() => SelectedChannelStore.getVoiceChannelId(), undefined);

    listStyle.textContent = buildShieldCss({
        users,
        channels: [...getAllowed("channels"), ...dms],
        guilds: [...guilds, ...folders],
        voiceHidden: !!voiceChannel && !canSeeChannel(voiceChannel)
    });
}

export function coverPage(cover: boolean) {
    pageStyle ??= createAndAppendStyle("vc-privacy-page", managedStyleRootNode);
    pageStyle.textContent = cover ? PAGE_CSS : "";
}

export function removeShields() {
    listStyle?.remove();
    pageStyle?.remove();
    listStyle = pageStyle = undefined;
}
