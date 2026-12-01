/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { addServerListElement, removeServerListElement, ServerListRenderPosition } from "@api/ServerList";
import ErrorBoundary from "@components/ErrorBoundary";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { createRoot } from "@webpack/common";
import type { Root } from "react-dom/client";

import { matchesShortcut } from "../privacyMode/shortcut";
import { Panel } from "./Panel";
import { settings, togglePanel } from "./settings";

let root: Root | undefined;
let container: HTMLElement | undefined;

function Host() {
    const { open } = settings.use(["open"]);
    if (!open) return null;
    return (
        <ErrorBoundary noop onError={() => settings.store.open = false}>
            <Panel onClose={() => settings.store.open = false} />
        </ErrorBoundary>
    );
}

function ServerListButton() {
    const { showButton, open } = settings.use(["showButton", "open"]);
    if (!showButton) return null;
    return (
        <button type="button" className="vc-spot-launch" aria-label="Spotify" title="Spotify" aria-pressed={open} onClick={togglePanel}>
            <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z" />
            </svg>
        </button>
    );
}

function onKeyDown(e: KeyboardEvent) {
    if (e.repeat || !matchesShortcut(e, settings.store.shortcut)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    togglePanel();
}

export default definePlugin({
    name: "SpotifyPanel",
    description: "A glass Spotify player inside Discord, with search, queue, playlists and a mini player. Press Ctrl+Shift+J. Needs Spotify connected to Discord, and Premium for most controls",
    tags: ["Media", "Appearance"],
    authors: [CLIENT_AUTHOR],
    dependencies: ["SpotifyAPI", "ServerListAPI"],
    enabledByDefault: true,
    settings,

    start() {
        container = document.createElement("div");
        container.className = "vc-spot-root";
        // Keeps typing in the search box from reaching Discord. Added before React's own listeners would matter, on the outside
        document.body.append(container);
        root = createRoot(container);
        for (const type of ["keydown", "keyup", "keypress", "paste"]) container.addEventListener(type, e => e.stopPropagation());
        root.render(<Host />);
        document.addEventListener("keydown", onKeyDown, true);
        addServerListElement(ServerListRenderPosition.Above, ServerListButton);
    },

    stop() {
        document.removeEventListener("keydown", onKeyDown, true);
        removeServerListElement(ServerListRenderPosition.Above, ServerListButton);
        root?.unmount();
        container?.remove();
        root = container = undefined;
    }
});
