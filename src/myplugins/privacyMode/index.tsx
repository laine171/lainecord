/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType } from "@api/Commands";
import { SettingsStore } from "@api/Settings";
import SettingsPlugin from "@plugins/_core/settings";
import { CLIENT_AUTHOR } from "@shared/branding";
import { removeFromArray } from "@utils/misc";
import definePlugin, { IconProps, StartAt } from "@utils/types";
import { onceReady, waitFor } from "@webpack";
import { showToast, UserStore } from "@webpack/common";

import { contextMenus } from "./contextMenus";
import { blocksMessage, onAllowlistChange, onStreamingChange, setPrivacyMode, startIntercepting, stopIntercepting, togglePrivacyMode } from "./control";
import { attachRemaining, filterResults, installFilters, isResultVisible, uninstallFilters } from "./filters";
import { settings } from "./settings";
import SettingsPage from "./SettingsPage";
import { removeShields, updateListShield } from "./shield";
import { matchesShortcut } from "./shortcut";
import { isActive, loadState, onPrivacyChange, setActiveState } from "./state";
import style from "./style.css?managed";

const ENTRY_KEY = "lainecord_privacy";

let indicator: HTMLElement | undefined;
let removeListener: (() => void) | undefined;
let lastVersionActive = false;
let streamerTools = false;
let ownStream = false;

function ShieldIcon(props: IconProps) {
    return (
        <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...props as any}>
            <path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z" />
        </svg>
    );
}

function updateIndicator() {
    const show = isActive() && settings.store.indicator;
    if (!show) {
        indicator?.remove();
        indicator = undefined;
    } else if (!indicator) {
        indicator = document.createElement("div");
        indicator.id = "vc-privacy-indicator";
        indicator.textContent = "Privacy Mode";
        document.body?.append(indicator);
    }
}

function onStateChange() {
    updateIndicator();
    // Turning it on or off refreshes everything itself
    if (lastVersionActive === isActive()) onAllowlistChange();
    lastVersionActive = isActive();
}

function onKeyDown(e: KeyboardEvent) {
    if (e.repeat || !matchesShortcut(e, settings.store.shortcut)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    togglePrivacyMode();
}

const isOwnStream = (streamKey?: string) => !!streamKey && streamKey.split(":").at(-1) === UserStore.getCurrentUser()?.id;
const updateStreaming = () => onStreamingChange(streamerTools || ownStream);

export default definePlugin({
    name: "PrivacyMode",
    description: "Hides every conversation, person and server you haven't allowed, for streaming and screen sharing",
    tags: ["Privacy", "Utility"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,
    managedStyle: style,
    contextMenus,

    // As early as possible, so nothing shows while Discord loads
    startAt: StartAt.Init,

    patches: [
        {
            // Message notifications and their sounds
            find: ".SUPPRESS_NOTIFICATIONS))return!1",
            replacement: {
                match: /if\(null!=(\i)\.flags&&\(0,\i\.\i\)\(\1\.flags,\i\.\i\.SUPPRESS_NOTIFICATIONS\)\)return!1/,
                replace: "if($self.blocksMessage(arguments[1]))return!1;$&"
            }
        },
        {
            // Shared search used by Quick Switcher, forwarding and invites
            find: "_refetchForSingleCategoryLimit",
            replacement: {
                match: /this\.onResultsChange=(\i),(?=this\.setOptions)/,
                replace: "this.onResultsChange=$self.wrapResults($1),"
            }
        },
        {
            // Recent destinations in forward and share windows
            find: "pinnedDestinations:",
            all: true,
            noWarn: true,
            replacement: {
                match: /\.filter\((\i)=>\(0,\i\.\i\)\(\1\)&&(?=\(\1\.type===\i\.\i\.HEADER)/,
                replace: "$&$self.isDestinationVisible($1)&&"
            }
        }
    ],

    blocksMessage,

    isDestinationVisible: (result: any) => !isActive() || isResultVisible(result),

    wrapResults: (callback: (results: any[], ...rest: any[]) => any) => (results: any[], ...rest: any[]) =>
        callback(isActive() && Array.isArray(results) ? filterResults(results) : results, ...rest),

    start() {
        // Only by hand from now on. It can still be turned back on in the Privacy Mode settings
        if (!settings.store.manualSince) {
            settings.store.autoEnable = false;
            settings.store.manualSince = true;
        }
        loadState();
        lastVersionActive = isActive();
        updateListShield();
        installFilters();
        waitFor(["dispatch", "subscribe"], startIntercepting);
        onceReady.then(attachRemaining);
        removeListener = onPrivacyChange(onStateChange);

        window.addEventListener("keydown", onKeyDown, true);
        SettingsStore.addChangeListener("plugins.PrivacyMode.indicator", updateIndicator);
        SettingsPlugin.customEntries.push({ key: ENTRY_KEY, title: "Privacy Mode", Component: SettingsPage, Icon: ShieldIcon });
    },

    stop() {
        // Turning off the plugin shouldn't leave anything hidden
        setPrivacyMode(false);
        setActiveState(false);
        removeListener?.();
        stopIntercepting();
        uninstallFilters();
        removeShields();
        updateIndicator();

        window.removeEventListener("keydown", onKeyDown, true);
        SettingsStore.removeChangeListener("plugins.PrivacyMode.indicator", updateIndicator);
        removeFromArray(SettingsPlugin.customEntries, e => e.key === ENTRY_KEY);
    },

    commands: [{
        name: "privacy",
        description: "Turn Privacy Mode on or off",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute() {
            togglePrivacyMode();
            showToast({ text: `Privacy Mode is ${isActive() ? "on" : "off"}` });
        }
    }],

    flux: {
        CONNECTION_OPEN() {
            attachRemaining();
            updateListShield();
            updateIndicator();
            if (isActive()) onAllowlistChange();
        },
        // Windows that load their data when opened
        MODAL_PUSH: attachRemaining,
        CHANNEL_CREATE: updateListShield,
        USER_SETTINGS_PROTO_UPDATE: updateListShield,
        VOICE_CHANNEL_SELECT: updateListShield,

        RUNNING_STREAMER_TOOLS_CHANGE({ count }: { count: number; }) {
            streamerTools = count > 0;
            updateStreaming();
        },
        STREAM_CREATE({ streamKey }: { streamKey: string; }) {
            if (!isOwnStream(streamKey)) return;
            ownStream = true;
            updateStreaming();
        },
        STREAM_DELETE({ streamKey }: { streamKey: string; }) {
            if (!isOwnStream(streamKey)) return;
            ownStream = false;
            updateStreaming();
        }
    }
});
