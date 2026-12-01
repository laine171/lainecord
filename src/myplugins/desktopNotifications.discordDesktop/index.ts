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
    hideFromCapture: {
        type: OptionType.BOOLEAN,
        description: "Keep notifications out of screen shares and recordings",
        default: true
    }
});

let Original: typeof Notification | undefined;
let nextId = 0;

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
    private readonly id: string;
    private fallback: Notification | undefined;

    constructor(title: string, options: NotificationOptions = {}) {
        super();
        this.title = title;
        this.body = options.body ?? "";
        this.icon = options.icon ?? "";
        this.tag = options.tag ?? "";
        this.id = this.tag ? `tag-${this.tag.replace(/[^\w-]/g, "")}` : `n-${nextId++}`;

        Native.show({
            id: this.id,
            title,
            body: this.body,
            icon: this.icon,
            accent: getAccent(),
            light: document.documentElement.classList.contains("theme-light"),
            corner: settings.store.corner as Corner,
            duration: settings.store.duration * 1000,
            hideFromCapture: settings.store.hideFromCapture
        }).then(
            result => {
                if (result === "click") this.emit("click");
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
