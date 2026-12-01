/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useTimer } from "@utils/react";
import { useEffect, useRef } from "@webpack/common";

import { updateIsland, useIsland } from "./store";

const unlock = () => updateIsland(s => s.locked = false);

function Screen() {
    const ref = useRef<HTMLButtonElement>(null);
    useTimer({});
    const now = new Date();

    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        ref.current?.focus();

        // Keep typing from reaching the chat behind the lock screen
        const onKeyDown = (e: KeyboardEvent) => {
            e.preventDefault();
            e.stopImmediatePropagation();
            if (["Enter", "Escape", " "].includes(e.key)) unlock();
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => {
            window.removeEventListener("keydown", onKeyDown, true);
            previous?.focus?.({ preventScroll: true });
        };
    }, []);

    return (
        <button ref={ref} type="button" className="vc-island-lock" aria-label="Unlock" onClick={unlock}>
            <span className="vc-island-lock-date">{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</span>
            <span className="vc-island-lock-time">{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</span>
            <span className="vc-island-lock-hint">Click or press Enter to open</span>
        </button>
    );
}

export function LockScreen({ lockAfter }: { lockAfter: number; }) {
    const { locked } = useIsland();

    useEffect(() => {
        if (!lockAfter || locked) return;

        let timeout: ReturnType<typeof setTimeout>;
        const restart = () => {
            clearTimeout(timeout);
            timeout = setTimeout(() => updateIsland(s => s.locked = true), lockAfter * 60_000);
        };
        restart();

        const events = ["pointermove", "pointerdown", "keydown", "wheel"];
        events.forEach(e => document.addEventListener(e, restart, { capture: true, passive: true }));
        return () => {
            clearTimeout(timeout);
            events.forEach(e => document.removeEventListener(e, restart, { capture: true }));
        };
    }, [lockAfter, locked]);

    return locked ? <Screen /> : null;
}
