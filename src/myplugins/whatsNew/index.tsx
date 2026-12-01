/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { IS_SAFE_MODE } from "@api/SafeMode";
import { definePluginSettings, Settings } from "@api/Settings";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_AUTHOR, CLIENT_VERSION } from "@shared/branding";
import definePlugin, { OptionType } from "@utils/types";
import { UserStore } from "@webpack/common";
import notes from "file://../../../installer/notes.txt";

const settings = definePluginSettings({
    show: {
        type: OptionType.COMPONENT,
        component: () => <button type="button" className="vc-welcome-again" onClick={open}>Show what's new</button>
    }
}).withPrivateSettings<{ seen?: string; }>();

/** Lines look like "Title: what it does" */
const entries = notes.split("\n").map(line => line.trim()).filter(Boolean).map(line => {
    const at = line.indexOf(": ");
    return at < 0 ? { title: line, text: "" } : { title: line.slice(0, at), text: line.slice(at + 2) };
});

function open() {
    openSheet(`What's new in ${CLIENT_VERSION}`, undefined, close => (
        <>
            <div className="vc-sheet-list">
                {entries.map(({ title, text }) => (
                    <div key={title} className="vc-sheet-item">
                        <div>
                            <b>{title}</b>
                            {text && <span>{text[0].toUpperCase() + text.slice(1)}</span>}
                        </div>
                    </div>
                ))}
            </div>
            <div className="vc-sheet-row vc-sheet-end">
                <SheetButton primary data-autofocus onClick={close}>Continue</SheetButton>
            </div>
        </>
    ));
}

function openOnce() {
    const { store } = settings;
    if (store.seen === CLIENT_VERSION || IS_SAFE_MODE || !UserStore.getCurrentUser() || !document.hasFocus()) return;

    // New people get the welcome screen instead
    const isNew = !Settings.plugins.Welcome?.done;
    store.seen = CLIENT_VERSION;
    if (!isNew) open();
}

export default definePlugin({
    name: "WhatsNew",
    description: "Shows what changed after an update",
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    flux: {
        CONNECTION_OPEN: () => void setTimeout(openOnce, 2500)
    },

    start() {
        setTimeout(openOnce, 2500);
        window.addEventListener("focus", openOnce);
    },

    stop() {
        window.removeEventListener("focus", openOnce);
    }
});
