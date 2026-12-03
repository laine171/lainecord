/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { definePluginSettings, Settings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import type { FluxStore } from "@vencord/discord-types";
import { findStoreLazy } from "@webpack";
import { SelectedChannelStore, VoiceStateStore } from "@webpack/common";

import { COLORS } from "../lobby/avatar/options";
import { getAvatar, getDefault } from "../lobby/avatar/store";
import { canSeeChannel, canSeeUser } from "../privacyMode/state";

const SpeakingStore: FluxStore & { isSpeaking(userId: string): boolean; } = findStoreLazy("SpeakingStore");
const logger = new Logger("LivingCalls");
const MAX = 5;

const settings = definePluginSettings({
    strength: {
        type: OptionType.SLIDER,
        description: "How strong the glow is, in percent",
        markers: [20, 40, 60, 80, 100],
        default: 60,
        stickToMarkers: true
    }
});

let layer: HTMLElement | undefined;
const glows = new Map<string, HTMLElement>();
let lastKey = "";

/** The color of what their avatar wears. Grey and black wouldn't glow */
export function getColor(id: string) {
    const avatar = getAvatar(id, false) ?? getDefault(id);
    return avatar.outfitColor > 7 ? COLORS[avatar.outfitColor] : COLORS[8 + avatar.outfitColor];
}

function getSpeakers() {
    const channelId = SelectedChannelStore.getVoiceChannelId();
    if (!channelId || !canSeeChannel(channelId) || Settings.liteMode.enabled) return [];
    return Object.keys(VoiceStateStore.getVoiceStatesForChannel(channelId) ?? {}).filter(id => canSeeUser(id) && SpeakingStore.isSpeaking(id)).slice(0, MAX);
}

export function update() {
    if (!layer) return;
    let speakers: string[] = [];
    try {
        speakers = getSpeakers();
    } catch (e) {
        logger.error("Failed to find out who is speaking", e);
    }
    // Voice changes in every server come through here, so nothing is touched when nothing changed
    const key = `${speakers.join()}|${settings.store.strength}`;
    if (key === lastKey && speakers.every(id => glows.has(id))) return;
    lastKey = key;
    for (const [id, el] of glows) if (!speakers.includes(id) && el.dataset.on !== "false") el.dataset.on = "false";
    speakers.forEach((id, i) => {
        let el = glows.get(id);
        if (!el) {
            el = document.createElement("i");
            glows.set(id, el);
            layer!.append(el);
            // Whoever spoke the longest ago makes room
            if (glows.size > 12) {
                const [old, oldEl] = [...glows].find(([o]) => !speakers.includes(o)) ?? [];
                if (old) {
                    oldEl!.remove();
                    glows.delete(old);
                }
            }
        }
        el.style.setProperty("--color", getColor(id));
        el.style.left = `${(i + 1) / (speakers.length + 1) * 100}%`;
        el.dataset.on = "true";
    });
    layer.style.setProperty("--strength", String(settings.store.strength / 100));
}

export default definePlugin({
    name: "LivingCalls",
    description: "The bottom of the window glows softly while people talk in your call, each in the color of their avatar",
    tags: ["Voice", "Appearance"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    start() {
        layer = document.createElement("div");
        layer.className = "vc-living";
        layer.setAttribute("aria-hidden", "true");
        document.body.append(layer);
        for (const store of [SpeakingStore, SelectedChannelStore, VoiceStateStore]) store.addChangeListener(update);
    },

    stop() {
        for (const store of [SpeakingStore, SelectedChannelStore, VoiceStateStore]) store.removeChangeListener(update);
        layer?.remove();
        layer = undefined;
        glows.clear();
    }
});
