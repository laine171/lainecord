/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { IS_SAFE_MODE } from "@api/SafeMode";
import { definePluginSettings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin, { OptionType } from "@utils/types";
import { createRoot, UserStore } from "@webpack/common";
import type { Root } from "react-dom/client";

import { Welcome } from "./Welcome";

let root: Root | null = null;
let container: HTMLElement | null = null;

const settings = definePluginSettings({
    show: {
        type: OptionType.COMPONENT,
        component: () => <button type="button" className="vc-welcome-again" onClick={open}>Show the welcome screen</button>
    }
}).withPrivateSettings<{ done?: boolean; }>();

function close() {
    settings.store.done = true;
    const oldRoot = root;
    container?.remove();
    root = container = null;
    // React can't unmount while it is handling the click that got us here
    setTimeout(() => oldRoot?.unmount());
}

function open() {
    if (container) return;
    container = document.createElement("div");
    document.body.append(container);
    root = createRoot(container);
    root.render(
        <ErrorBoundary noop onError={close}>
            <Welcome onDone={close} />
        </ErrorBoundary>
    );
}

function openOnce() {
    if (settings.store.done || IS_SAFE_MODE || !UserStore.getCurrentUser()) return;
    open();
}

export default definePlugin({
    name: "Welcome",
    description: "Helps new people set up themes and features the first time they start",
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    flux: {
        // Give Discord a moment to show up behind it
        CONNECTION_OPEN: () => void setTimeout(openOnce, 1500)
    },

    start() {
        setTimeout(openOnce, 1500);
    },

    stop() {
        if (container) close();
    }
});
