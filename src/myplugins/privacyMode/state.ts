/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChannelStore, useEffect, useReducer } from "@webpack/common";

import { settings } from "./settings";

export type AllowKind = "users" | "channels" | "guilds";

const DM = 1;
const GROUP_DM = 3;

let active = false;
/** Changes whenever what is visible changes, so that filtered values can be cached */
let version = 0;
const allowed: Record<AllowKind, Set<string>> = { users: new Set(), channels: new Set(), guilds: new Set() };
const listeners = new Set<() => void>();

export const isActive = () => active;
export const getVersion = () => version;
export const isAllowed = (kind: AllowKind, id: string | null | undefined) => id != null && allowed[kind].has(String(id));
export const getAllowed = (kind: AllowKind) => [...allowed[kind]];

/** Everything that can't be identified counts as hidden */
export function isChannelAllowed(channel: any): boolean {
    if (!channel) return false;
    if (channel.guild_id) return isAllowed("guilds", channel.guild_id);
    if (channel.type === DM) return isAllowed("users", channel.recipients?.[0]);
    if (channel.type === GROUP_DM) return isAllowed("channels", channel.id);
    return false;
}

export const canSeeChannel = (channelId: string | null | undefined) => !active || isChannelAllowed(channelId && ChannelStore?.getChannel(channelId));
export const canSeeUser = (userId: string | null | undefined) => !active || isAllowed("users", userId);
export const canSeeGuild = (guildId: string | null | undefined) => !active || isAllowed("guilds", guildId);

/** Whether a location may be shown. No guild and no channel is the friends page, which is filtered itself */
export function isRouteAllowed(guildId: string | null | undefined, channelId: string | null | undefined) {
    if (guildId && guildId !== "@me") return isAllowed("guilds", guildId);
    if (!channelId) return true;
    return isChannelAllowed(ChannelStore?.getChannel(channelId));
}

export function onPrivacyChange(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
}

function changed() {
    version++;
    listeners.forEach(l => l());
}

export function loadState() {
    active = settings.store.active;
    for (const kind of ["users", "channels", "guilds"] as const)
        allowed[kind] = new Set(settings.store[kind]);
    version++;
}

export function setActiveState(value: boolean) {
    if (active === value) return;
    active = value;
    settings.store.active = value;
    changed();
}

export function setAllowed(kind: AllowKind, id: string, allow: boolean) {
    if (allow) allowed[kind].add(id);
    else allowed[kind].delete(id);
    settings.store[kind] = [...allowed[kind]];
    changed();
}

export function usePrivacy() {
    const [, rerender] = useReducer(n => n + 1, 0);
    useEffect(() => onPrivacyChange(rerender), []);
    return active;
}
