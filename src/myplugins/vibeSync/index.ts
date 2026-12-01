/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType, sendBotMessage } from "@api/Commands";
import { applyVibe } from "@api/GlassThemes";
import { makePalette } from "@api/GlassThemes/palette";
import { parseCustom, Preset } from "@api/GlassThemes/presets";
import { definePluginSettings } from "@api/Settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";

import { SpotifyStore } from "../voiceIsland/SpotifyStore";

const logger = new Logger("VibeSync");
const MAX_CACHE = 60;
/** Skipping through songs shouldn't repaint everything each time */
const DELAY = 900;
/** Music that is paused for a moment keeps its colors */
const KEEP = 25_000;

const settings = definePluginSettings({
    on: {
        type: OptionType.BOOLEAN,
        description: "Give the theme the colors of the song that is playing on Spotify",
        default: false,
        onChange: () => update()
    }
});

const cache = new Map<string, Preset | null>();
let current = "";
let timer: ReturnType<typeof setTimeout> | undefined;
let run = 0;
let startTimer: ReturnType<typeof setTimeout> | undefined;

const isArt = (url: unknown): url is string => typeof url === "string" && /^https:\/\/i\.scdn\.co\/image\/[0-9a-zA-Z]+$/.test(url);

async function getColors(url: string): Promise<Preset | null> {
    if (cache.has(url)) return cache.get(url)!;
    let preset: Preset | null = null;
    try {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.src = url;
        await img.decode();
        const ctx = new OffscreenCanvas(64, 64).getContext("2d", { willReadFrequently: true })!;
        ctx.drawImage(img, 0, 0, 64, 64);
        preset = parseCustom(makePalette(ctx.getImageData(0, 0, 64, 64).data));
        if (preset) preset.name = "Now playing";
    } catch (e) {
        logger.error("Failed to read a cover", e);
    }
    if (cache.size >= MAX_CACHE) cache.delete(cache.keys().next().value!);
    cache.set(url, preset);
    return preset;
}

async function show(url: string) {
    const thisRun = ++run;
    const preset = url ? await getColors(url) : null;
    if (thisRun === run) applyVibe(preset);
}

export function update() {
    const url = settings.store.on && SpotifyStore.isPlaying ? SpotifyStore.track?.album?.image?.url : "";
    const next = isArt(url) ? url : "";
    if (next === current) return;
    const wasOn = current !== "";
    current = next;
    clearTimeout(timer);
    timer = setTimeout(() => show(next), next || !settings.store.on ? DELAY : wasOn ? KEEP : 0);
}

export function toggleVibe() {
    settings.store.on = !settings.store.on;
    if (!settings.store.on) {
        current = "";
        clearTimeout(timer);
        show("");
    } else update();
}

export const isVibeOn = () => settings.store.on;

const listener = () => update();

export default definePlugin({
    name: "VibeSync",
    description: "Your whole theme takes the colors of the song that is playing on Spotify, and goes back when the music stops. Turn it on with /vibe",
    tags: ["Appearance", "Media"],
    authors: [CLIENT_AUTHOR],
    dependencies: ["SpotifyAPI"],
    enabledByDefault: true,
    settings,

    commands: [{
        name: "vibe",
        description: "Turn colors from your music on or off",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute(_, ctx) {
            toggleVibe();
            sendBotMessage(ctx.channel.id, { content: settings.store.on ? "Vibe Sync is on. Your theme follows your music." : "Vibe Sync is off." });
        }
    }],

    flux: {
        CONNECTION_OPEN: () => void setTimeout(update, 2000)
    },

    start() {
        startTimer = setTimeout(() => {
            SpotifyStore.addChangeListener(listener);
            update();
        }, 3000);
    },

    stop() {
        clearTimeout(startTimer);
        SpotifyStore.removeChangeListener(listener);
        clearTimeout(timer);
        current = "";
        run++;
        applyVibe(null);
    }
});
