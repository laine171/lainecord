/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { getGlows, getShownPreset } from "@api/GlassThemes/presets";
import { Settings } from "@api/Settings";
import { openSheet } from "@components/GlassSheet";
import { CLIENT_NAME } from "@shared/branding";
import { SelectedChannelStore, useEffect, useRef, UserStore, useState } from "@webpack/common";

import { formatMinutes } from "../home/stats";
import { drawAvatar } from "../lobby/avatar/drawAvatar";
import { getAvatar, getDefault, getMine } from "../lobby/avatar/store";
import { attach } from "../photoMarkup/attach";
import { canSeeUser, usePrivacy } from "../privacyMode/state";
import { getName } from "../voiceIsland/parts";
import { flush, monthKey, settings, summarize, Summary } from "./data";

const SLIDE = 6000;

function AvatarView({ id, size, mood, dancing }: { id: string | null; size: number; mood: "happy" | "party" | "love" | "sleepy" | "normal"; dancing?: boolean; }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const ctx = ref.current?.getContext("2d");
        if (!ctx) return;
        const me = UserStore.getCurrentUser()?.id ?? "0";
        const avatar = id ? getAvatar(id, false) ?? getDefault(id) : getMine() ?? getDefault(me);
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        let frame = 0, last = 0;
        const loop = (now: number) => {
            // 40 pictures a second, also on very fast screens
            if (now - last < 24) {
                frame = requestAnimationFrame(loop);
                return;
            }
            last = now;
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, 300, 360);
            ctx.translate(150, 340);
            ctx.scale(2.9, 2.9);
            drawAvatar(ctx, avatar, { time: still ? 1 : now / 1000, mood, dancing: dancing && !still, waving: mood === "happy" });
            if (!still) frame = requestAnimationFrame(loop);
        };
        frame = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(frame);
    }, [id, mood]);
    return <canvas ref={ref} width={300} height={360} style={{ width: size, height: size * 1.2 }} aria-hidden />;
}

const hourName = (h: number) => new Date(2024, 0, 1, h).toLocaleTimeString([], { hour: "numeric" });

type Slide = { id: string; body: React.ReactNode; };

function makeSlides(s: Summary): Slide[] {
    const slides: Slide[] = [{
        id: "start",
        body: <><AvatarView id={null} size={200} mood="happy" /><h2>Your {s.name}</h2><p>{s.days === 1 ? "One day" : `${s.days} days`} with {CLIENT_NAME}</p></>
    }];
    if (s.totals.messages) slides.push({
        id: "messages",
        body: <><small>You sent</small><strong>{s.totals.messages.toLocaleString()}</strong><h2>messages</h2>{s.busiest && <p>{s.busiest.messages.toLocaleString()} of them on {s.busiest.date.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</p>}</>
    });
    if (s.friends.length) slides.push({
        id: "friends",
        body: <><small>You talked the most with</small><AvatarView id={s.friends[0][0]} size={170} mood="love" /><h2>{getName(s.friends[0][0])}</h2><ol>{s.friends.slice(1).map(([id, n]) => <li key={id}><b>{getName(id)}</b><span>{n.toLocaleString()}</span></li>)}</ol></>
    });
    if (s.totals.voice) slides.push({
        id: "voice",
        body: <><small>In calls for</small><strong>{formatMinutes(s.totals.voice)}</strong>{s.callFriends.length > 0 && <><p>Most of it with</p><h2>{getName(s.callFriends[0][0])}</h2></>}</>
    });
    if (s.totals.music) slides.push({
        id: "music",
        body: <><AvatarView id={null} size={150} mood="party" dancing /><small>You listened to</small><strong>{formatMinutes(s.totals.music)}</strong><h2>of music</h2>{s.songs.length > 0 && <ol>{s.songs.slice(0, 3).map(([t, n]) => <li key={t}><b>{t}</b><span>{formatMinutes(n)}</span></li>)}</ol>}</>
    });
    if (s.hour !== null) slides.push({ id: "hour", body: <><small>You write the most around</small><strong>{hourName(s.hour)}</strong></> });
    slides.push({ id: "kind", body: <><AvatarView id={null} size={210} mood="party" /><small>That makes you</small><h2 className="vc-wrap-kind">{s.kind}</h2></> });
    return slides;
}

/** The picture to share. Friends aren't in it, so nobody is shown without wanting to */
export function drawShare(canvas: HTMLCanvasElement, s: Summary) {
    canvas.width = 720;
    canvas.height = 1080;
    const ctx = canvas.getContext("2d")!;
    const preset = getShownPreset(Settings.glassTheme.preset);
    ctx.fillStyle = preset.dark;
    ctx.fillRect(0, 0, 720, 1080);
    [[60, 80, preset.glows[0]], [690, 200, preset.glows[1]], [620, 1040, preset.glows[2]]].forEach(([x, y, c]) => {
        const g = ctx.createRadialGradient(x as number, y as number, 0, x as number, y as number, 620);
        g.addColorStop(0, `${c}c0`);
        g.addColorStop(1, `${c}00`);
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 720, 1080);
    });
    ctx.textAlign = "center";
    ctx.fillStyle = "#ffffff";
    const font = (weight: number, size: number) => ctx.font = `${weight} ${size}px "Segoe UI Variable", "Segoe UI", sans-serif`;
    font(600, 30);
    ctx.fillText(`${CLIENT_NAME} Wrapped`, 360, 92);
    font(800, 56);
    ctx.fillText(s.name, 360, 160);
    ctx.save();
    ctx.translate(360, 524);
    ctx.scale(2.75, 2.75);
    drawAvatar(ctx, getMine() ?? getDefault(UserStore.getCurrentUser()?.id ?? "0"), { time: 1, mood: "party" });
    ctx.restore();
    font(800, 54);
    ctx.fillText(s.kind, 360, 604);
    const rows: [string, string][] = [["Messages", s.totals.messages.toLocaleString()], ["In calls", formatMinutes(s.totals.voice)], ["Music", formatMinutes(s.totals.music)], ["Focus", formatMinutes(s.totals.focus)]];
    rows.forEach(([label, value], i) => {
        const x = 60 + i % 2 * 310, y = 660 + Math.floor(i / 2) * 150;
        ctx.fillStyle = "rgb(255 255 255 / 0.13)";
        ctx.beginPath();
        ctx.roundRect(x, y, 290, 130, 34);
        ctx.fill();
        ctx.fillStyle = "#ffffff";
        font(800, 48);
        ctx.fillText(value, x + 145, y + 66);
        font(500, 25);
        ctx.fillText(label, x + 145, y + 104);
    });
    if (s.songs[0]) {
        font(500, 26);
        ctx.fillText("Most played", 360, 1000);
        let title = s.songs[0][0];
        font(700, 30);
        while (title.length > 4 && ctx.measureText(title).width > 640) title = title.slice(0, -2);
        ctx.fillText(title === s.songs[0][0] ? title : `${title.trimEnd()}…`, 360, 1040);
    }
}

function Story({ summary, close }: { summary: Summary; close(): void; }) {
    const slides = makeSlides(summary);
    const [at, setAt] = useState(0);
    const [paused, setPaused] = useState(false);
    const last = at === slides.length - 1;
    const preset = getShownPreset(Settings.glassTheme.preset);
    const channelId = SelectedChannelStore.getChannelId();

    useEffect(() => {
        if (paused || last) return;
        const t = setTimeout(() => setAt(a => Math.min(slides.length - 1, a + 1)), SLIDE);
        return () => clearTimeout(t);
    }, [at, paused]);

    return (
        <div
            className="vc-wrap"
            style={{ background: `${getGlows(preset)}, ${preset.dark}` }}
            tabIndex={0}
            data-autofocus
            onPointerDown={() => setPaused(true)}
            onPointerUp={() => setPaused(false)}
            onKeyDown={e => {
                if (e.key === "ArrowRight") setAt(Math.min(slides.length - 1, at + 1));
                else if (e.key === "ArrowLeft") setAt(Math.max(0, at - 1));
            }}
        >
            <div className="vc-wrap-bars" aria-hidden>{slides.map((s, i) => <i key={s.id} data-state={i < at ? "done" : i === at ? "now" : "next"} data-paused={paused || last} />)}</div>
            <div key={slides[at].id} className="vc-wrap-slide" role="status">{slides[at].body}</div>
            <div className="vc-wrap-nav">
                <button type="button" disabled={at === 0} onClick={() => setAt(at - 1)}>Back</button>
                {last
                    ? channelId
                        ? <button type="button" className="vc-wrap-main" onClick={() => {
                            const canvas = document.createElement("canvas");
                            drawShare(canvas, summary);
                            canvas.toBlob(blob => {
                                close();
                                if (blob) attach(new File([blob], "wrapped.png", { type: "image/png" }), channelId);
                            }, "image/png");
                        }}>Put picture in chat box</button>
                        : <button type="button" className="vc-wrap-main" onClick={close}>Done</button>
                    : <button type="button" className="vc-wrap-main" onClick={() => setAt(at + 1)}>Next</button>}
            </div>
        </div>
    );
}

function Chooser({ close }: { close(): void; }) {
    usePrivacy();
    const now = monthKey(new Date());
    const months = [...new Set([now, ...Object.keys(settings.store.months)])].sort().reverse();
    const [key, setKey] = useState(() => new Date().getDate() <= 7 && months[1] ? months[1] : now);
    const summary = summarize(key, canSeeUser);
    return (
        <>
            {months.length > 1 && <div className="vc-focus-chips" role="group" aria-label="Month">{months.slice(0, 6).map(m => <button key={m} type="button" aria-pressed={m === key} onClick={() => setKey(m)}>{summarize(m, canSeeUser).name}</button>)}</div>}
            <Story key={key} summary={summary} close={close} />
        </>
    );
}

export function openWrapped() {
    flush();
    openSheet("Wrapped", "Counted on your PC since you installed it", close => <Chooser close={close} />, undefined, "vc-wrap-sheet");
}
