/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { definePluginSettings } from "@api/Settings";
import { closeSheet, openSheet } from "@components/GlassSheet";
import { CLIENT_AUTHOR } from "@shared/branding";
import { Logger } from "@utils/Logger";
import definePlugin, { OptionType } from "@utils/types";
import { showToast, useEffect, useMemo, useRef, useState } from "@webpack/common";

import { matchesShortcut } from "../privacyMode/shortcut";
import { onPrivacyChange } from "../privacyMode/state";
import { getChats, getCommands, getTyped } from "./items";
import { Item, search } from "./search";

const logger = new Logger("Spotlight");
let isOpen = false;
let removePrivacyListener: (() => void) | undefined;

const settings = definePluginSettings({
    shortcut: {
        type: OptionType.STRING,
        description: "Keyboard shortcut, like Ctrl+Space",
        default: "Ctrl+Space"
    }
});

function Picture({ item }: { item: Item; }) {
    const [failed, setFailed] = useState(false);
    if (item.image && !failed) return <img className="vc-spotlight-picture" src={item.image} alt="" onError={() => setFailed(true)} />;
    return (
        <span className="vc-spotlight-picture">
            <svg viewBox="0 0 24 24" width={18} height={18} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={item.icon} /></svg>
        </span>
    );
}

export function Spotlight({ close }: { close(): void; }) {
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    const list = useRef<HTMLDivElement>(null);
    const items = useMemo(() => [...getChats(), ...getCommands()], []);

    const results = useMemo(() => {
        const typed = getTyped(query);
        const found = search(items, query);
        return typed ? [typed, ...found].slice(0, 8) : found;
    }, [query]);

    useEffect(() => {
        isOpen = true;
        return () => void (isOpen = false);
    }, []);
    useEffect(() => {
        // Newer Chromium returns a promise, which React would take for a cleanup function
        list.current?.children[active]?.scrollIntoView({ block: "nearest" });
    }, [active, results]);

    function run(item: Item) {
        close();
        // Some of these open a window of their own, which has to come after this one is gone
        setTimeout(() => {
            try {
                item.run();
            } catch (e) {
                logger.error("Failed to run", item.id, e);
                showToast({ text: "That didn't work.", variant: "critical" });
            }
        }, 20);
    }

    return (
        <>
            <div className="vc-spotlight-bar">
                <svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" aria-hidden><path d="M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM16 16l5 5" /></svg>
                <input
                    data-autofocus
                    role="combobox"
                    aria-label="Spotlight"
                    aria-expanded={results.length > 0}
                    aria-controls="vc-spotlight-list"
                    aria-activedescendant={results[active] ? `vc-spotlight-${active}` : undefined}
                    placeholder="Search chats and commands"
                    maxLength={100}
                    spellCheck={false}
                    value={query}
                    onChange={e => {
                        setQuery(e.currentTarget.value);
                        setActive(0);
                    }}
                    onKeyDown={e => {
                        const count = results.length;
                        if (e.nativeEvent.isComposing) return;
                        if (e.key === "ArrowDown" && count) setActive((active + 1) % count);
                        else if (e.key === "ArrowUp" && count) setActive((active - 1 + count) % count);
                        else if (e.key === "Enter" && results[active]) run(results[active]);
                        else return;
                        e.preventDefault();
                    }}
                />
            </div>
            {results.length > 0 && (
                <div id="vc-spotlight-list" className="vc-spotlight-list" role="listbox" aria-label="Results" ref={list}>
                    {results.map((item, i) => (
                        <div
                            key={item.id}
                            id={`vc-spotlight-${i}`}
                            className="vc-spotlight-item"
                            role="option"
                            aria-selected={i === active}
                            onMouseMove={() => i !== active && setActive(i)}
                            onClick={() => run(item)}
                        >
                            <Picture item={item} />
                            <span className="vc-spotlight-title">{item.title}</span>
                            <span className="vc-spotlight-detail">{item.detail}</span>
                        </div>
                    ))}
                </div>
            )}
            {!results.length && <p className="vc-spotlight-empty">Nothing found</p>}
        </>
    );
}

export function toggle() {
    if (isOpen) return closeSheet();
    openSheet("Spotlight", undefined, close => <Spotlight close={close} />, "vc-spotlight");
}

function onKeyDown(e: KeyboardEvent) {
    if (e.repeat || !matchesShortcut(e, settings.store.shortcut)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    toggle();
}

export default definePlugin({
    name: "Spotlight",
    description: "Press Ctrl+Space to jump to any chat, start timers, control Spotify, switch themes and more from one search bar",
    tags: ["Shortcuts", "Utility"],
    authors: [CLIENT_AUTHOR],
    dependencies: ["UserSettingsAPI", "SpotifyAPI"],
    enabledByDefault: true,
    settings,

    commands: [{
        name: "spotlight",
        description: "Search chats and commands",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => toggle()
    }],

    start() {
        document.addEventListener("keydown", onKeyDown, true);
        // What was found before may be hidden now
        removePrivacyListener = onPrivacyChange(() => isOpen && closeSheet());
    },

    stop() {
        document.removeEventListener("keydown", onKeyDown, true);
        removePrivacyListener?.();
        if (isOpen) closeSheet();
    }
});
