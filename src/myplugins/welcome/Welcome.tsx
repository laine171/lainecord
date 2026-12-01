/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { getGlows, PRESETS } from "@api/GlassThemes/presets";
import { Settings, useSettings } from "@api/Settings";
import { CLIENT_NAME } from "@shared/branding";
import { classNameFactory } from "@utils/css";
import { relaunch } from "@utils/native";
import { useEffect, useRef, useState } from "@webpack/common";
import type { ReactNode } from "react";

const cl = classNameFactory("vc-welcome-");

const HELLO = ["Hello", "Hola", "Bonjour", "Merhaba", "Ciao", "Hallo", "Olá", "Привет", "こんにちは", "안녕하세요", "مرحبا"];

interface Feature {
    title: string;
    text: string;
    icon: string;
    isOn(): boolean;
    set(on: boolean): void;
    restart?: boolean;
}

const plugin = (...names: string[]) => ({
    isOn: () => names.every(n => Settings.plugins[n]?.enabled),
    set: (on: boolean) => names.forEach(n => Settings.plugins[n].enabled = on),
    restart: true
});

const FEATURES: Feature[] = [
    { title: "Island", text: "Calls, music and messages at the top", icon: "M8 9h8a3 3 0 0 1 0 6H8a3 3 0 0 1 0-6z", ...plugin("Island") },
    { title: "Message bubbles", text: "Chats look like text messages", icon: "M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-7l-5 4v-4a2 2 0 0 1-2-2z", ...plugin("MessageBubbles") },
    { title: "Clean mode", text: "Hides promotions and clutter", icon: "M5 19L15 9M13 7l4 4M18 3.5v3M16.5 5h3", isOn: () => Settings.cleanMode.enabled, set: on => Settings.cleanMode.enabled = on },
    { title: "Message logger", text: "Keeps deleted and edited messages visible to you", icon: "M4 12a8 8 0 1 0 3-6.200M4 4v4h4M12 8v4l3 2", ...plugin("MessageLogger") },
    { title: "Focus and stats", text: "Adds /focus timers and /stats", icon: "M12 7v5l3 2M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM10 2h4", ...plugin("FocusTimer", "SessionStats") },
    { title: "Notifications", text: "Glass cards instead of Windows popups", icon: "M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4", ...plugin("DesktopNotifications") }
];

const TIPS: [title: string, text: string][] = [
    ["Control Center", "Press Ctrl + Shift + Space, or click the Island"],
    ["Privacy Mode", "Press Ctrl + Shift + P to hide everyone you haven't allowed"],
    ["Themes", `Open Settings, then ${CLIENT_NAME}, then Themes`]
];

function Switch({ on, label, onChange }: { on: boolean; label: string; onChange(on: boolean): void; }) {
    return <button type="button" role="switch" aria-checked={on} aria-label={label} className={cl("switch", { on })} onClick={() => onChange(!on)}><span /></button>;
}

function Hello() {
    const [index, setIndex] = useState(0);
    useEffect(() => {
        const timer = setInterval(() => setIndex(i => (i + 1) % HELLO.length), 2200);
        return () => clearInterval(timer);
    }, []);
    return (
        <div className={cl("hello")}>
            <div key={index} className={cl("hello-word")} aria-hidden>{HELLO[index]}</div>
            <h1 className={cl("sub")}>Welcome to {CLIENT_NAME}</h1>
        </div>
    );
}

function Themes() {
    const { preset } = useSettings(["glassTheme.preset"]).glassTheme;
    return (
        <>
            <h1>Pick a look</h1>
            <p>It changes right away. You can switch any time.</p>
            <div className={cl("themes")} role="radiogroup" aria-label="Theme">
                {Object.entries(PRESETS).map(([id, p]) => (
                    <button
                        key={id}
                        type="button"
                        role="radio"
                        aria-checked={id === preset}
                        className={cl("theme")}
                        onClick={() => {
                            Settings.glassTheme.enabled = true;
                            Settings.glassTheme.preset = id;
                        }}
                    >
                        <span style={{ background: `${getGlows(p)}, ${p.dark}` }} />
                        {p.name}
                    </button>
                ))}
            </div>
        </>
    );
}

function Features({ onRestartNeeded }: { onRestartNeeded(): void; }) {
    const [, update] = useState(0);
    return (
        <>
            <h1>Choose your features</h1>
            <p>Everything can be changed later in Settings.</p>
            <div className={cl("features")}>
                {FEATURES.map(f => (
                    <div key={f.title} className={cl("feature")}>
                        <svg viewBox="0 0 24 24" width={24} height={24} fill="none" stroke="currentColor" strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                            <path d={f.icon} />
                        </svg>
                        <div>
                            <b>{f.title}</b>
                            <span>{f.text}</span>
                        </div>
                        <Switch
                            on={f.isOn()}
                            label={f.title}
                            onChange={on => {
                                f.set(on);
                                if (f.restart) onRestartNeeded();
                                update(n => n + 1);
                            }}
                        />
                    </div>
                ))}
            </div>
        </>
    );
}

function Tips() {
    return (
        <>
            <h1>Good to know</h1>
            <p>Three things people love once they find them.</p>
            <div className={cl("features")}>
                {TIPS.map(([title, text]) => (
                    <div key={title} className={cl("feature")}>
                        <div>
                            <b>{title}</b>
                            <span>{text}</span>
                        </div>
                    </div>
                ))}
            </div>
        </>
    );
}

export function Welcome({ onDone }: { onDone(): void; }) {
    const [page, setPage] = useState(0);
    const [needsRestart, setNeedsRestart] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const pages: (() => ReactNode)[] = [
        () => <Hello />,
        () => <Themes />,
        () => <Features onRestartNeeded={() => setNeedsRestart(true)} />,
        () => <Tips />
    ];
    const last = page === pages.length - 1;

    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        const focusable = () => [...ref.current?.querySelectorAll<HTMLElement>("button") ?? []];
        ref.current?.focus();

        // Keep the keyboard in here instead of the chat behind it
        const onKeyDown = (e: KeyboardEvent) => {
            e.stopImmediatePropagation();
            if (e.key === "Escape") return onDone();
            if (e.key === "Tab") {
                const all = focusable(), at = all.indexOf(document.activeElement as HTMLElement);
                e.preventDefault();
                all.at((at + (e.shiftKey ? -1 : 1) + all.length) % all.length)?.focus();
            }
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => {
            window.removeEventListener("keydown", onKeyDown, true);
            previous?.focus?.({ preventScroll: true });
        };
    }, []);

    function next() {
        if (!last) return setPage(page + 1);
        onDone();
        if (needsRestart) relaunch();
    }

    return (
        <div ref={ref} className={cl("screen")} role="dialog" aria-modal aria-label={`Welcome to ${CLIENT_NAME}`} tabIndex={-1}>
            <div key={page} className={cl("page")}>{pages[page]()}</div>

            <div className={cl("footer")}>
                <button type="button" className={cl("next")} onClick={next}>
                    {page === 0 ? "Get started" : !last ? "Continue" : needsRestart ? "Restart and finish" : "Done"}
                </button>
                <div className={cl("dots")} aria-hidden>{pages.map((_, i) => <span key={i} className={cl("dot", { current: i === page })} />)}</div>
                <button type="button" className={cl("skip")} onClick={last && needsRestart ? onDone : page === 0 || last ? onDone : () => setPage(page - 1)}>
                    {last && needsRestart ? "Restart later" : page === 0 || last ? "Skip" : "Back"}
                </button>
            </div>
        </div>
    );
}
