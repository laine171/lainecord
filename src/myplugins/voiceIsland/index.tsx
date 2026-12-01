/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { getPreset } from "@api/GlassThemes/presets";
import { definePluginSettings, Settings, SettingsStore } from "@api/Settings";
import { disableStyle, enableStyle } from "@api/Styles";
import ErrorBoundary from "@components/ErrorBoundary";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType, StartAt } from "@utils/types";
import type { Message } from "@vencord/discord-types";
import { findByCodeLazy } from "@webpack";
import { ChannelStore, createRoot, GuildStore, MediaEngineStore, SelectedChannelStore, StreamerModeStore, UserStore } from "@webpack/common";
import type { Root } from "react-dom/client";

import { blocksMessage } from "../privacyMode/control";
import { canSeeChannel, onPrivacyChange } from "../privacyMode/state";
import callScreenStyle from "./callScreen.css?managed";
import { Island } from "./Island";
import islandStyle from "./island.css?managed";
import { getName } from "./parts";
import { pushBanner, removeActivity, resetIsland, setActivity, showMoment, updateIsland } from "./store";

const shouldNotify: (message: Message, channelId: string) => boolean = findByCodeLazy(".SUPPRESS_NOTIFICATIONS))return!1");
const logger = new Logger("Island");

let root: Root | undefined;
let container: HTMLElement | undefined;
let lastPreset: string;
let removePrivacyListener: (() => void) | undefined;

const settings = definePluginSettings({
    position: {
        type: OptionType.SELECT,
        description: "Where the island sits",
        options: [
            { label: "In the title bar", value: "titlebar", default: true },
            { label: "Below the title bar", value: "below" }
        ],
        onChange: render
    },
    alwaysShow: {
        type: OptionType.BOOLEAN,
        description: "Show a small clock when nothing is going on. Click it to open Control Center",
        default: true,
        onChange: render
    },
    music: {
        type: OptionType.BOOLEAN,
        description: "Show music from your connected Spotify account",
        default: true,
        onChange: render
    },
    messages: {
        type: OptionType.BOOLEAN,
        description: "Show new messages that would notify you, with quick reply",
        default: true
    },
    moments: {
        type: OptionType.BOOLEAN,
        description: "Show little moments like muting, copying and theme changes",
        default: true
    },
    joinToasts: {
        type: OptionType.BOOLEAN,
        description: "Briefly show who joined or left your call",
        default: true,
        onChange: render
    },
    replaceCallPopup: {
        type: OptionType.BOOLEAN,
        description: "Show incoming calls only in the island instead of Discord's popup",
        default: true
    },
    restyleCalls: {
        type: OptionType.BOOLEAN,
        description: "Give Discord's call screen rounded tiles and glass controls",
        default: true,
        onChange: (value: boolean) => value ? enableStyle(callScreenStyle) : disableStyle(callScreenStyle)
    },
    lockAfter: {
        type: OptionType.SLIDER,
        description: "Show the lock screen after this many minutes without activity. 0 turns it off. It only hides your chats, it is not a password",
        markers: [0, 5, 10, 15, 20, 30],
        default: 0,
        stickToMarkers: true,
        onChange: render
    }
});

function render() {
    const { position, joinToasts, music, alwaysShow, lockAfter } = settings.store;
    root?.render(
        <ErrorBoundary noop>
            <Island position={position} joinToasts={joinToasts} music={music} alwaysShow={alwaysShow} lockAfter={lockAfter} />
        </ErrorBoundary>
    );
}

function onKeyDown(e: KeyboardEvent) {
    if (!e.ctrlKey || !e.shiftKey || e.code !== "Space") return;
    e.preventDefault();
    updateIsland(s => s.controlCenter = !s.controlCenter);
}

const onCopy = () => settings.store.moments && showMoment("copy", "Copied");

function onSettingsChange(_: unknown, path: string) {
    if (path !== "glassTheme.preset" || Settings.glassTheme.preset === lastPreset) return;
    lastPreset = Settings.glassTheme.preset;
    if (settings.store.moments) showMoment("palette", getPreset(lastPreset).name);
}

function getBannerText(message: Message) {
    const text = message.content
        .replace(/<@!?(\d+)>/g, (_, id) => `@${getName(id)}`)
        .replace(/<#(\d+)>/g, (_, id) => `#${ChannelStore.getChannel(id)?.name ?? "channel"}`)
        .replace(/<@&\d+>/g, "@role")
        .replace(/<a?(:\w+:)\d+>/g, "$1")
        .replace(/\|\|.+?\|\|/gs, "[spoiler]")
        .trim();
    if (text) return text;
    return message.attachments?.length ? "Sent an attachment" : "Sent a message";
}

// Upload ids whose progress is being shown
const uploadId = (file: any) => `upload-${file?.id ?? "file"}`;

function onUpload({ file }: { file: any; }) {
    setActivity({
        id: uploadId(file),
        icon: "upload",
        title: "Uploading",
        progress: typeof file?.progress === "number" ? Math.min(1, file.progress > 1 ? file.progress / 100 : file.progress) : undefined
    });
}

const onUploadEnd = ({ file }: { file: any; }) => removeActivity(uploadId(file));

export default definePlugin({
    name: "Island",
    description: "A floating island for calls, music, messages and activities, with Control Center (Ctrl+Shift+Space) and a lock screen",
    tags: ["Voice", "Appearance"],
    authors: [CLIENT_AUTHOR],
    dependencies: ["UserSettingsAPI"],
    enabledByDefault: true,
    settings,
    managedStyle: islandStyle,

    startAt: StartAt.WebpackReady,

    patches: [
        {
            // Adds POST, which playback controls need, and a marker to find the Spotify API by
            find: ".PLAYER_DEVICES",
            replacement: [
                {
                    match: /get:(\i)\.bind\(null,(\i\.\i)\.get\)/,
                    replace: "post:$1.bind(null,$2.post),vcSpotifyMarker:1,$&"
                },
                {
                    match: /202===\i\.status/,
                    replace: "false"
                }
            ]
        },
        {
            // Incoming call popup
            find: '"IncomingCallStore"',
            replacement: {
                match: /\i\.getIncomingCalls\(\)(?=\.filter\(\i=>\{let\{channel:\i\}=\i)/,
                replace: "($self.replacesCallPopup()?[]:$&)"
            }
        }
    ],

    // Falls back to Discord's popup if the island isn't running
    replacesCallPopup: () => settings.store.replaceCallPopup && !!container?.isConnected,

    start() {
        container = document.createElement("div");
        container.id = "vc-island-root";
        document.body.append(container);
        root = createRoot(container);
        render();

        // Banners that are already open may be from someone who is hidden now
        removePrivacyListener = onPrivacyChange(() => updateIsland(s => s.banners = s.banners.filter(b => canSeeChannel(b.channelId))));

        lastPreset = Settings.glassTheme.preset;
        document.addEventListener("keydown", onKeyDown, true);
        document.addEventListener("copy", onCopy);
        SettingsStore.addGlobalChangeListener(onSettingsChange);
        if (settings.store.restyleCalls) enableStyle(callScreenStyle);
    },

    stop() {
        document.removeEventListener("keydown", onKeyDown, true);
        document.removeEventListener("copy", onCopy);
        SettingsStore.removeGlobalChangeListener(onSettingsChange);
        removePrivacyListener?.();

        root?.unmount();
        container?.remove();
        root = container = undefined;
        resetIsland();
        disableStyle(callScreenStyle);
    },

    flux: {
        MESSAGE_CREATE({ message, channelId, optimistic }: { message: Message; channelId: string; optimistic: boolean; }) {
            try {
                // Discord shows its own notifications while the window isn't focused
                if (optimistic || !settings.store.messages || !document.hasFocus() || StreamerModeStore.enabled) return;
                if (message.author?.id === UserStore.getCurrentUser()?.id) return;
                if (channelId === SelectedChannelStore.getChannelId()) return;
                if (blocksMessage(channelId) || !shouldNotify(message, channelId)) return;

                const channel = ChannelStore.getChannel(channelId);
                const author = message.author as any;
                const name = UserStore.getUser(author.id)
                    ? getName(author.id, channel?.guild_id)
                    : author.global_name || author.globalName || author.username;
                const guild = channel?.guild_id ? GuildStore.getGuild(channel.guild_id)?.name : null;

                pushBanner({
                    id: message.id,
                    channelId,
                    authorId: message.author.id,
                    title: guild ? `${name} in #${channel.name}, ${guild}` : name,
                    text: getBannerText(message)
                });
            } catch (e) {
                logger.error("Failed to show message", e);
            }
        },

        AUDIO_TOGGLE_SELF_MUTE() {
            if (!settings.store.moments) return;
            const muted = MediaEngineStore.isSelfMute();
            showMoment(muted ? "micOff" : "mic", muted ? "Muted" : "Unmuted");
        },

        AUDIO_TOGGLE_SELF_DEAF() {
            if (!settings.store.moments) return;
            const deaf = MediaEngineStore.isSelfDeaf();
            showMoment(deaf ? "deaf" : "headphones", deaf ? "Deafened" : "Undeafened");
        },

        UPLOAD_START: onUpload,
        UPLOAD_PROGRESS: onUpload,
        UPLOAD_COMPLETE: onUploadEnd,
        UPLOAD_FAIL: onUploadEnd
    }
});
