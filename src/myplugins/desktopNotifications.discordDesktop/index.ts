/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { isColor } from "@api/GlassThemes/css";
import { getPreset } from "@api/GlassThemes/presets";
import { definePluginSettings, Settings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType, PluginNative, StartAt } from "@utils/types";
import { ChannelRouter, ChannelStore } from "@webpack/common";

import { canReply, sendReply } from "../voiceIsland/reply";
import { bundle } from "./bundle";
import type { Corner } from "./native";

const Native = VencordNative.pluginHelpers.DesktopNotifications as PluginNative<typeof import("./native")>;
const logger = new Logger("DesktopNotifications");

const settings = definePluginSettings({
    corner: {
        type: OptionType.SELECT,
        description: "Where notifications show up",
        options: [
            { label: "Top right", value: "top-right", default: true },
            { label: "Top center", value: "top-center" },
            { label: "Bottom right", value: "bottom-right" }
        ]
    },
    duration: {
        type: OptionType.SLIDER,
        description: "Seconds before a notification goes away",
        markers: [3, 5, 6, 8, 10, 15],
        default: 6,
        stickToMarkers: true
    },
    quickReply: {
        type: OptionType.BOOLEAN,
        description: "Answer messages right from the notification",
        default: true
    },
    bundle: {
        type: OptionType.BOOLEAN,
        description: "Turn many messages from one group or channel into a single notification",
        default: true
    },
    hideFromCapture: {
        type: OptionType.BOOLEAN,
        description: "Keep notifications out of screen shares and recordings",
        default: true
    }
});

let Original: typeof Notification | undefined;
let nextId = 0;

/** Discord tags notifications with the id of the message. Remembers where recent ones were sent */
const channels = new Map<string, string>();
const MAX_CHANNELS = 50;

function getReplyChannel(tag: string) {
    try {
        const channelId = settings.store.quickReply && channels.get(tag);
        return channelId && canReply(channelId) ? channelId : null;
    } catch (e) {
        logger.error("Failed to check whether replying is possible", e);
        return null;
    }
}

function isDirect(channelId: string) {
    try {
        return ChannelStore.getChannel(channelId)?.type === 1;
    } catch {
        return true;
    }
}

async function reply(channelId: string, title: string, content: string) {
    try {
        await sendReply(channelId, content);
    } catch (e) {
        logger.error("Failed to send a reply", e);
        const notification = new GlassNotification("Your reply wasn't sent", { body: `To ${title}: ${content}` });
        notification.onclick = () => ChannelRouter.transitionToChannel(channelId);
    }
}

function getAccent() {
    const { preset, customAccent } = Settings.glassTheme;
    return isColor(customAccent) ? customAccent : getPreset(preset).accent;
}

// Behaves like the browser's Notification, which is all Discord knows about
class GlassNotification extends EventTarget {
    static readonly permission = "granted";

    static requestPermission(callback?: (permission: NotificationPermission) => void) {
        callback?.("granted");
        return Promise.resolve("granted" as NotificationPermission);
    }

    onclick: ((event: Event) => void) | null = null;
    onshow: ((event: Event) => void) | null = null;
    onclose: ((event: Event) => void) | null = null;
    onerror: ((event: Event) => void) | null = null;

    readonly title: string;
    readonly body: string;
    readonly icon: string;
    readonly tag: string;
    private id: string;
    private fallback: Notification | undefined;

    constructor(title: string, options: NotificationOptions = {}) {
        super();
        this.title = title;
        this.body = options.body ?? "";
        this.icon = options.icon ?? "";
        this.tag = options.tag ?? "";
        this.id = this.tag ? `tag-${this.tag.replace(/[^\w-]/g, "")}` : `n-${nextId++}`;

        const replyTo = getReplyChannel(this.tag);
        const channelId = settings.store.bundle ? channels.get(this.tag) : undefined;
        const many = channelId && !isDirect(channelId) ? bundle(channelId) : null;
        if (many) {
            this.id = `bundle-${channelId}`;
            many.ids.forEach(id => Native.dismiss(id));
        } else if (channelId) bundle.remember(channelId, this.id);

        Native.show({
            id: this.id,
            title: many ? `${many.count} new messages` : title,
            canReply: !!replyTo && !many,
            body: many ? `${title}: ${this.body}` : this.body,
            icon: this.icon,
            accent: getAccent(),
            light: document.documentElement.classList.contains("theme-light"),
            corner: settings.store.corner as Corner,
            duration: settings.store.duration * 1000,
            hideFromCapture: settings.store.hideFromCapture
        }).then(
            result => {
                if (result === "click") this.emit("click");
                else if (typeof result === "object" && replyTo) reply(replyTo, title, result.reply);
                this.emit("close");
            },
            error => {
                logger.error("Failed to show, using the system notification instead", error);
                if (!Original) return;
                this.fallback = new Original(title, options);
                this.fallback.onclick = () => this.emit("click");
                this.fallback.onclose = () => this.emit("close");
            }
        );

        // Handlers are only assigned after construction
        setTimeout(() => this.emit("show"), 0);
    }

    private emit(type: "click" | "show" | "close") {
        const event = new Event(type);
        this[`on${type}`]?.(event);
        this.dispatchEvent(event);
    }

    close() {
        this.fallback?.close();
        Native.dismiss(this.id);
    }
}

export default definePlugin({
    name: "DesktopNotifications",
    description: "Replaces Windows notifications with glass ones that match your theme",
    tags: ["Notifications", "Appearance"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    // Discord keeps the notification class it finds while loading
    requiresRestart: true,
    settings,

    startAt: StartAt.Init,

    flux: {
        // Sent by Discord right before it shows the notification
        RPC_NOTIFICATION_CREATE({ channelId, message }: { channelId: string; message?: { id: string; }; }) {
            if (!message?.id) return;
            channels.set(message.id, channelId);
            if (channels.size > MAX_CHANNELS) channels.delete(channels.keys().next().value!);
        }
    },

    start() {
        if (IS_WEB || !Native) return;
        Original = window.Notification;
        window.Notification = GlassNotification as any;
    },

    stop() {
        if (!Original) return;
        window.Notification = Original;
        Original = undefined;
        Native.dismissAll();
    }
});
