/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import { closeAllModals, NavigationRouter, SelectedChannelStore, SelectedGuildStore } from "@webpack/common";

import { refreshStores } from "./filters";
import { settings } from "./settings";
import { coverPage, updateListShield } from "./shield";
import { canSeeChannel, canSeeGuild, isActive, isRouteAllowed, setActiveState } from "./state";

const SAFE_ROUTE = "/channels/@me";
const logger = new Logger("PrivacyMode");

let intercepting = false;
let interceptorAdded = false;
let autoEnabled = false;

function uncoverIfSafe() {
    if (location.pathname === SAFE_ROUTE && isRouteAllowed(SelectedGuildStore?.getGuildId(), SelectedChannelStore?.getChannelId()))
        coverPage(false);
}

function goToSafePage() {
    try {
        NavigationRouter.transitionTo(SAFE_ROUTE);
        // Usually uncovered by the resulting CHANNEL_SELECT, but that isn't sent if Discord thinks nothing changed
        setTimeout(uncoverIfSafe, 300);
    } catch (e) {
        // The page stays covered
        logger.error("Failed to leave a hidden page", e);
    }
}

export function leaveHiddenPage() {
    if (!isActive() || isRouteAllowed(SelectedGuildStore?.getGuildId(), SelectedChannelStore?.getChannelId())) return;
    coverPage(true);
    goToSafePage();
}

function refresh() {
    updateListShield();
    refreshStores();
}

/** @param closePopups Closes open modals, since they can show hidden people */
export function setPrivacyMode(value: boolean, closePopups = true) {
    if (value === isActive()) return;

    if (value) {
        // Cover first, so nothing shows while everything else updates
        setActiveState(true);
        leaveHiddenPage();
        refresh();
        if (closePopups) closeAllModals?.();
    } else {
        autoEnabled = false;
        setActiveState(false);
        coverPage(false);
        refresh();
    }
}

export const togglePrivacyMode = (closePopups = true) => setPrivacyMode(!isActive(), closePopups);

export function onAllowlistChange() {
    refresh();
    leaveHiddenPage();
}

export function onStreamingChange(streaming: boolean) {
    if (streaming && settings.store.autoEnable && !isActive()) {
        setPrivacyMode(true);
        autoEnabled = true;
    } else if (!streaming && autoEnabled && settings.store.autoDisable) {
        setPrivacyMode(false);
    }
}

export function blocksMessage(channelId: string) {
    if (!isActive()) return false;
    const mode = settings.store.notifications;
    return mode === "all" || (mode === "hidden" && !canSeeChannel(channelId));
}

function blocksNotification({ trackingProps }: any) {
    const mode = settings.store.notifications;
    if (mode !== "hidden") return mode === "all";

    const channelId = trackingProps?.channel_id ?? trackingProps?.channelId;
    if (channelId) return !canSeeChannel(channelId);
    const guildId = trackingProps?.guild_id ?? trackingProps?.guildId;
    if (guildId) return !canSeeGuild(guildId);
    // Friend requests and similar don't say who they are from
    return true;
}

/** Returning true stops an event before any of Discord's stores see it */
export function intercept(event: any): boolean {
    if (!intercepting || !isActive()) return false;

    switch (event.type) {
        case "CHANNEL_SELECT":
            if (isRouteAllowed(event.guildId, event.channelId)) {
                coverPage(false);
                return false;
            }
            // Stopping this also keeps the conversation from being loaded and marked as read
            coverPage(true);
            queueMicrotask(goToSafePage);
            return true;
        case "NOTIFICATION_CREATE":
            return blocksNotification(event);
    }
    return false;
}

export function startIntercepting(dispatcher: { addInterceptor(interceptor: (event: any) => boolean): void; }) {
    intercepting = true;
    if (interceptorAdded) return;
    interceptorAdded = true;
    dispatcher.addInterceptor(intercept);
}

export function stopIntercepting() {
    intercepting = false;
    autoEnabled = false;
}
