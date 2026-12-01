/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import ErrorBoundary from "@components/ErrorBoundary";
import { useTimer } from "@utils/react";
import { useEffect, useRef, UserStore, useStateFromStores } from "@webpack/common";

import { formatMinutes, getDay } from "../home/stats";
import { drawAvatar, drawPet } from "../lobby/avatar/drawAvatar";
import { getMine, settings as lobby } from "../lobby/avatar/store";
import { Countdown } from "./parts";
import { SpotifyStore } from "./SpotifyStore";
import { updateIsland, useIsland } from "./store";

const unlock = () => updateIsland(s => s.locked = false);

/** Asleep, with the pet next to it */
function Sleeper() {
    const ref = useRef<HTMLCanvasElement>(null);
    lobby.use(["mine"]);
    const avatar = getMine();
    useEffect(() => {
        const ctx = ref.current?.getContext("2d");
        if (!ctx || !avatar) return;
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        let id = 0, last = 0;
        const loop = (now: number) => {
            // Slow on purpose. This can be on for hours
            if (now - last > 60) {
                last = now;
                const time = now / 1000;
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.clearRect(0, 0, 420, 180);
                ctx.translate(120, 130);
                ctx.scale(1.9, 1.9);
                if (avatar.pet) {
                    ctx.save();
                    ctx.translate(116, 10);
                    drawPet(ctx, avatar.pet, time * 0.25);
                    ctx.restore();
                }
                drawAvatar(ctx, avatar, { time, sleeping: true, facing: 1 });
            }
            if (!still) id = requestAnimationFrame(loop);
        };
        id = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(id);
    }, [lobby.store.mine]);
    return avatar ? <canvas ref={ref} width={420} height={180} aria-hidden /> : null;
}

function StandBy() {
    const track = useStateFromStores([SpotifyStore], () => SpotifyStore.isPlaying ? SpotifyStore.track : null);
    const { activities } = useIsland();
    const day = getDay();
    const timers = [...activities.values()].filter(a => a.endsAt);
    const stats = [day.messages && `${day.messages} ${day.messages === 1 ? "message" : "messages"}`, day.voice && `${formatMinutes(day.voice)} in calls`, day.music && `${formatMinutes(day.music)} of music`].filter(Boolean);
    if (!UserStore.getCurrentUser()) return null;
    return (
        <span className="vc-standby">
            {track && (
                <span className="vc-standby-card">
                    {track.album?.image?.url && <img src={track.album.image.url} alt="" width={64} height={64} />}
                    <span><b>{track.name}</b><small>{track.artists.map(a => a.name).join(", ")}</small></span>
                </span>
            )}
            {timers.map(a => <span key={a.id} className="vc-standby-card"><span><b>{a.title}</b><small><Countdown endsAt={a.endsAt!} /></small></span></span>)}
            {stats.length > 0 && <span className="vc-standby-card"><span><b>Today</b><small>{stats.join(", ")}</small></span></span>}
            <Sleeper />
        </span>
    );
}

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
            {/* Whatever happens in there, the chats stay hidden */}
            <ErrorBoundary noop><StandBy /></ErrorBoundary>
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
