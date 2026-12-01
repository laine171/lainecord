/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import * as DataStore from "@api/DataStore";
import { getErrors } from "@api/ErrorLog";
import { isPluginEnabled } from "@api/PluginManager";
import { IS_SAFE_MODE } from "@api/SafeMode";
import { getUserSettingLazy } from "@api/UserSettings";
import ErrorBoundary from "@components/ErrorBoundary";
import { CLIENT_VERSION } from "@shared/branding";
import { findByPropsLazy } from "@webpack";
import * as Common from "@webpack/common";
import { patches } from "@webpack/patcher";
import type { ReactNode } from "react";

import { Picker as FocusPicker } from "../focusModes";
import { Home } from "../home/Home";
import { Lobby } from "../lobby/Lobby";
import { Mission } from "../missionControl";
import { Center } from "../notificationCenter";
import { Editor } from "../photoMarkup/Editor";
import { PopoutChat } from "../popoutChat/Chat";
import { Reactions } from "../quickReactions";
import { Panel as SpotifyPanel } from "../spotifyPanel/Panel";
import { Spotlight } from "../spotlight";
import { ControlCenter } from "../voiceIsland/ControlCenter";

export interface Result {
    name: string;
    state: "good" | "bad" | "skip";
    detail?: string;
}

const AudioActions = findByPropsLazy("toggleSelfMute", "toggleSelfDeaf");
const VoiceActions = findByPropsLazy("selectVoiceChannel", "selectPrivateChannel");
const SpotifySocket = findByPropsLazy("getActiveSocketAndDevice");
const SpotifyAPI = findByPropsLazy("vcSpotifyMarker");
const StatusSetting = getUserSettingLazy<string>("status", "status")!;

/** What each feature needs from Discord. Nothing here is called, it only has to exist */
const NEEDS: [feature: string, plugin: string | null, parts: () => Record<string, unknown>][] = [
    ["Sending replies", null, () => ({ send: Common.MessageActions.sendMessage, load: Common.MessageActions.fetchMessages })],
    ["Opening chats", null, () => ({ channel: Common.ChannelRouter.transitionToChannel, server: Common.NavigationRouter.transitionToGuild, friend: Common.ChannelActionCreators.getOrEnsurePrivateChannel })],
    ["Call controls", "Island", () => ({ mute: AudioActions.toggleSelfMute, volume: AudioActions.setLocalVolume, person: AudioActions.toggleLocalMute, leave: VoiceActions.selectVoiceChannel })],
    ["Lower music while others talk", "SpotifyPanel", () => ({ attenuation: AudioActions.setAttenuation })],
    ["Spotify", "SpotifyPanel", () => ({ account: SpotifySocket.getActiveSocketAndDevice, requests: SpotifyAPI.put })],
    ["Quick reactions", "QuickReactions", () => ({ add: Reactions.add, remove: Reactions.remove })],
    ["Pop-out chat", "PopoutChat", () => ({ open: Common.PopoutActions.open, close: Common.PopoutActions.close, top: Common.PopoutActions.setAlwaysOnTop, windows: Common.PopoutWindowStore?.getWindowKeys })],
    ["Photo markup", "PhotoMarkup", () => ({ add: Common.UploadManager.addFile, remove: Common.UploadManager.remove, list: Common.UploadAttachmentStore?.getUploads })],
    ["Focus modes", "FocusModes", () => ({ status: StatusSetting.updateSetting, games: Common.RunningGameStore?.getVisibleGame, streams: Common.ApplicationStreamingStore?.getCurrentUserActiveStream })],
    ["Home page", "Home", () => ({ voice: Common.VoiceStateStore?.getVoiceStateForUser, friends: Common.RelationshipStore?.getFriendIDs })],
    ["Lobby", "Lobby", () => ({ status: Common.PresenceStore?.getStatus, doing: Common.PresenceStore?.getActivities, typing: Common.TypingStore?.getTypingUsers, voice: Common.VoiceStateStore?.getVoiceStateForUser })],
    ["Cards and games", "CodeCards", () => ({ messages: Common.MessageStore?.getMessages, one: Common.MessageStore?.getMessage })],
    ["Room calls", "RoomCalls", () => ({ engine: Common.MediaEngineStore.getMediaEngine?.()?.eachConnection, volume: Common.MediaEngineStore.getLocalVolume, sides: Common.MediaEngineStore.getLocalPan })],
    ["Chat buddies", "ChatBuddies", () => ({ typing: Common.TypingStore?.getTypingUsers, status: Common.PresenceStore?.getStatus, attach: Common.ReactDOM?.createPortal })],
    ["Jump to unread", "JumpToUnread", () => ({ unread: Common.ReadStateStore?.hasUnread, channels: Common.GuildChannelStore?.getChannels })]
];

const attempt = <T,>(get: () => T): T | undefined => {
    try {
        return get();
    } catch {
        return undefined;
    }
};

function checkNeeds(): Result[] {
    return NEEDS.filter(([, plugin]) => !plugin || isPluginEnabled(plugin)).map(([name, , parts]) => {
        const all = attempt(parts);
        // Parts are looked up one by one, so one that is missing doesn't hide the others
        const missing = all ? Object.entries(all).filter(([, value]) => typeof value !== "function").map(([key]) => key) : ["all"];
        return { name, state: missing.length ? "bad" : "good", detail: missing.length ? `Discord changed: ${missing.join(", ")}` : undefined };
    });
}

/** Draws something where nobody sees it, to find out whether it crashes */
function tryRender(name: string, element: () => ReactNode): Promise<Result> {
    return new Promise(resolve => {
        const container = document.createElement("div");
        container.setAttribute("inert", "");
        container.style.cssText = "position:fixed;left:-5000px;top:0;width:800px;height:600px;visibility:hidden;pointer-events:none";
        document.body.append(container);
        const root = Common.createRoot(container);
        let problem = "";
        const finish = () => {
            try {
                root.unmount();
            } catch (e) {
                problem ||= String((e as Error)?.message ?? e);
            }
            container.remove();
            resolve({ name, state: problem ? "bad" : "good", detail: problem || undefined });
        };
        try {
            root.render(<ErrorBoundary noop onError={({ error }: any) => problem = String(error?.message ?? error ?? "crashed")}>{element()}</ErrorBoundary>);
        } catch (e) {
            problem = String((e as Error)?.message ?? e);
        }
        setTimeout(finish, 250);
    });
}

function checkPage(): Result[] {
    const { document: d } = window;
    const has = (selector: string) => d.querySelector(selector) !== null;
    const results: Result[] = [];
    const add = (name: string, when: boolean, selector: string) => results.push({ name, state: !when ? "skip" : has(selector) ? "good" : "bad", detail: !when ? "Not on this page" : has(selector) ? undefined : "Discord moved something" });
    const path = location.pathname;
    add("Server list", true, 'nav[class*="guilds_"]');
    add("Pinned chats place", path.startsWith("/channels/@me"), '[class*="privateChannels_"] > [class*="searchBar_"]');
    add("Home page place", path === "/channels/@me", '[class*="peopleColumn_"]');
    const inChat = /^\/channels\/(@me|\d+)\/\d+/.test(path) && has('[id^="chat-messages-"]');
    add("Chat wallpaper place", inChat, '[class*="chat_"]:has(> [class*="content_"] [class*="chatContent_"])');
    add("Message bubbles", inChat, "[data-author-id]");
    add("Messages for quick reactions", inChat, '[id^="chat-messages-"] [id^="message-content-"]');
    return results;
}

async function checkApp(): Promise<Result[]> {
    const results: Result[] = [];
    const running = VencordNative.boot?.version;
    results.push({
        name: "Version",
        state: running === CLIENT_VERSION ? "good" : "bad",
        detail: running === CLIENT_VERSION ? CLIENT_VERSION : `Quit Discord from the tray and open it again. ${running ? `${running} is still running` : "An older version is still running"}`
    });
    results.push({ name: "Safe mode", state: IS_SAFE_MODE ? "bad" : "good", detail: IS_SAFE_MODE ? "Features are off until you restart" : undefined });

    const key = "HealthCheck";
    const stored = await DataStore.set(key, 1).then(() => DataStore.get(key)).then(v => DataStore.del(key).then(() => v === 1)).catch(() => false);
    results.push({ name: "Saving", state: stored ? "good" : "bad", detail: stored ? undefined : "Nothing can be saved" });

    const own = ["PrivacyMode", "FocusModes", "Island", "SpotifyAPI", "OwnerBadge", "MessageBubbles", "PhotoViewer"];
    const waiting = [...new Set(patches.filter(p => !p.all && own.includes(p.plugin)).map(p => p.plugin))];
    results.push({ name: "Changes to Discord", state: waiting.length ? "skip" : "good", detail: waiting.length ? `Not needed yet, or not found: ${waiting.join(", ")}` : undefined });

    if (!IS_UPDATER_DISABLED) {
        const updates = await VencordNative.updater.getUpdates().catch(() => null);
        results.push({ name: "Updates", state: updates?.ok ? "good" : "bad", detail: updates?.ok ? undefined : "The update server didn't answer" });
    }
    return results;
}

export async function runChecks(onProgress: (results: Result[]) => void) {
    const results: Result[] = [];
    const add = (more: Result[]) => {
        results.push(...more);
        onProgress([...results]);
    };

    const errorsBefore = getErrors().length;
    add(await checkApp());
    add(checkNeeds());
    add(checkPage());

    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 32;
    const channelId = Common.SelectedChannelStore.getChannelId();
    const screens: [string, string, () => ReactNode][] = [
        ["Spotlight", "Spotlight", () => <Spotlight close={() => { }} />],
        ["Control Center", "Island", () => <ControlCenter position="titlebar" music={null} activity={null} />],
        ["Notification center", "NotificationCenter", () => <Center close={() => { }} />],
        ["Focus modes screen", "FocusModes", () => <FocusPicker />],
        ["Lobby screen", "Lobby", () => <Lobby />],
        ["Mission Control screen", "MissionControl", () => <Mission close={() => { }} />],
        ["Home page screen", "Home", () => <Home />],
        ["Spotify player", "SpotifyPanel", () => <SpotifyPanel onClose={() => { }} />],
        ["Photo markup screen", "PhotoMarkup", () => <Editor image={canvas} onDone={() => { }} onCancel={() => { }} />]
    ];
    if (channelId) screens.push(["Pop-out chat screen", "PopoutChat", () => <PopoutChat channelId={channelId} windowKey="none" />]);
    for (const [name, plugin, element] of screens) if (isPluginEnabled(plugin)) add([await tryRender(name, element)]);

    const errors = getErrors();
    add([{ name: "Errors since Discord started", state: errorsBefore ? "bad" : "good", detail: errorsBefore ? errors.slice(0, errorsBefore).at(-1) : "None" }]);
    return results;
}
