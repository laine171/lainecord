/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";

import { toggleLobby } from "../lobby";
import { toggleMission } from "../missionControl";
import { toggle as toggleNotifications } from "../notificationCenter";
import { toggle as toggleSpotlight } from "../spotlight";
import { updateIsland } from "../voiceIsland/store";

const logger = new Logger("HotCorners");
/** How close, and how long the pointer has to stay */
const SIZE = 6, WAIT = 220;

const ACTIONS: Record<string, () => void> = {
    mission: toggleMission,
    spotlight: toggleSpotlight,
    notifications: toggleNotifications,
    lobby: toggleLobby,
    control: () => updateIsland(s => s.controlCenter = true),
    lock: () => updateIsland(s => s.locked = true)
};

const corner = (description: string) => ({
    type: OptionType.SELECT as const,
    description,
    options: [
        { label: "Nothing", value: "", default: true },
        { label: "Mission Control", value: "mission" },
        { label: "Spotlight", value: "spotlight" },
        { label: "Notifications", value: "notifications" },
        { label: "Lobby", value: "lobby" },
        { label: "Control Center", value: "control" },
        { label: "Lock screen", value: "lock" }
    ]
});

const settings = definePluginSettings({
    topLeft: corner("Top left corner"),
    topRight: corner("Top right corner"),
    bottomLeft: corner("Bottom left corner"),
    bottomRight: corner("Bottom right corner")
});

type Corner = "topLeft" | "topRight" | "bottomLeft" | "bottomRight";

export function getCorner(x: number, y: number, width: number, height: number): Corner | null {
    const left = x <= SIZE, right = x >= width - 1 - SIZE, top = y <= SIZE, bottom = y >= height - 1 - SIZE;
    if (top && left) return "topLeft";
    if (top && right) return "topRight";
    if (bottom && left) return "bottomLeft";
    if (bottom && right) return "bottomRight";
    return null;
}

let current: Corner | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function onMove(e: PointerEvent) {
    // Not while something is being dragged
    const next = e.buttons ? null : getCorner(e.clientX, e.clientY, innerWidth, innerHeight);
    if (next === current) return;
    current = next;
    clearTimeout(timer);
    const action = next && ACTIONS[settings.store[next] as string];
    if (!action) return;
    timer = setTimeout(() => {
        try {
            action();
        } catch (e) {
            logger.error("Failed to run", e);
        }
    }, WAIT);
}

const onLeave = () => {
    current = null;
    clearTimeout(timer);
};

export default definePlugin({
    name: "HotCorners",
    description: "Move the pointer into a corner of the window to open Mission Control, Spotlight, notifications, the Lobby and more. Choose what each corner does",
    tags: ["Shortcuts", "Utility"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    start() {
        document.addEventListener("pointermove", onMove, { passive: true });
        document.documentElement.addEventListener("mouseleave", onLeave);
    },

    stop() {
        document.removeEventListener("pointermove", onMove);
        document.documentElement.removeEventListener("mouseleave", onLeave);
        onLeave();
    }
});
