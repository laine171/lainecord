/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import ErrorBoundary from "@components/ErrorBoundary";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { createRoot, SelectedChannelStore } from "@webpack/common";
import type { Root } from "react-dom/client";

import { isFocusRunning } from "../focusTimer/timer";
import { SpotifyStore } from "../voiceIsland/SpotifyStore";
import { Home } from "./Home";
import { add, Day, settings } from "./stats";

const PAGE = '[class*="peopleColumn_"]';

let container: HTMLElement | undefined;
let root: Root | undefined;
let observer: MutationObserver | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let interval: ReturnType<typeof setInterval> | undefined;

// Discord builds the page anew every time it is opened
function attach() {
    timer = undefined;
    if (!container || container.isConnected) return;
    const page = document.querySelector(PAGE);
    if (!page) return;
    page.prepend(container);
    root ??= createRoot(container);
    root.render(
        <ErrorBoundary noop>
            <Home />
        </ErrorBoundary>
    );
}

function onMutation() {
    // Only the friends page has it, so nothing to look for anywhere else
    if (container?.isConnected || timer || location.pathname !== "/channels/@me") return;
    timer = setTimeout(attach, 80);
}

function isPlaying() {
    try {
        return SpotifyStore.isPlaying;
    } catch {
        return false;
    }
}

function tick() {
    const what: Partial<Day> = {};
    if (document.hasFocus()) what.active = 1;
    if (SelectedChannelStore.getVoiceChannelId()) what.voice = 1;
    if (isPlaying()) what.music = 1;
    if (isFocusRunning()) what.focus = 1;
    if (Object.keys(what).length) add(what);
}

export default definePlugin({
    name: "Home",
    description: "Turns the Friends page into a home page with what you did today, who is in voice, what is coming up and notes. Everything stays on your PC",
    tags: ["Friends", "Appearance"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    onBeforeMessageSend() {
        add({ messages: 1 });
    },

    start() {
        container = document.createElement("div");
        container.className = "vc-home-root";
        attach();
        observer = new MutationObserver(onMutation);
        observer.observe(document.body, { childList: true, subtree: true });
        interval = setInterval(tick, 60_000);
    },

    stop() {
        observer?.disconnect();
        clearTimeout(timer);
        clearInterval(interval);
        root?.unmount();
        container?.remove();
        observer = timer = interval = root = container = undefined;
    }
});
