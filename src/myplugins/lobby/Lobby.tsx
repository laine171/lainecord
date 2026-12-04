/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { onVibeChange } from "@api/GlassThemes";
import { getShownPreset } from "@api/GlassThemes/presets";
import { Settings } from "@api/Settings";
import { openPrivateChannel } from "@utils/discord";
import { Logger } from "@utils/Logger";
import type { FluxStore } from "@vencord/discord-types";
import { findStoreLazy } from "@webpack";
import { ChannelActionCreators, ChannelRouter, ChannelStore, PresenceStore, ReadStateStore, RelationshipStore, showToast, TypingStore, useEffect, useRef, UserStore, useState, useStateFromStores, VoiceStateStore } from "@webpack/common";

import { usePrivacy } from "../privacyMode/state";
import { sendReply } from "../voiceIsland/reply";
import { drawAvatar, drawPet } from "./avatar/drawAvatar";
import { openAvatarFor, openMyAvatar } from "./avatar/Editor";
import { getAvatar, settings } from "./avatar/store";
import { Camera, draw, getDaylight, getSeason, getView, MAX_ZOOM } from "./draw";
import { onEmote } from "./emotes";
import { getEvent } from "./events";
import { getKey, getLobby, LobbyData, Person } from "./people";
import { getRoomOf, openMyRoom, openRoomOf } from "./room/RoomSheet";
import { HEIGHT, World } from "./world";

const SpeakingStore: FluxStore & { isSpeaking(userId: string): boolean; } = findStoreLazy("SpeakingStore");
const logger = new Logger("Lobby");

const FRAME = 1000 / 40;
const isStill = () => Settings.liteMode.enabled || matchMedia("(prefers-reduced-motion: reduce)").matches;

function useLobby() {
    const privacy = usePrivacy();
    const cache = useRef<{ key: string; data: LobbyData; } | null>(null);
    return useStateFromStores([RelationshipStore, PresenceStore, VoiceStateStore, UserStore, TypingStore, ReadStateStore, ChannelStore], () => {
        const data = getLobby();
        const key = getKey(data);
        // The same object as long as nothing changed, so nothing is done again
        if (cache.current?.key !== key) cache.current = { key, data };
        return cache.current!.data;
    }, [privacy]);
}

function message(id: string) {
    openPrivateChannel(id).catch(e => {
        logger.error("Failed to open a chat", e);
        showToast({ text: "That chat couldn't be opened", variant: "critical" });
    });
}

function Portrait({ person }: { person: Person; }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const ctx = ref.current?.getContext("2d");
        const avatar = getAvatar(person.id, person.me);
        if (!ctx || !avatar) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, 180, 240);
        ctx.translate(90, 226);
        ctx.scale(1.9, 1.9);
        if (avatar.pet) {
            ctx.save();
            ctx.translate(33, 2);
            ctx.scale(0.8, 0.8);
            drawPet(ctx, avatar.pet, 1);
            ctx.restore();
        }
        drawAvatar(ctx, avatar, { time: 1, waving: true, mood: "happy" });
    });
    return getAvatar(person.id, person.me)
        ? <canvas ref={ref} width={180} height={240} aria-hidden />
        : <img src={person.avatar} alt="" />;
}

async function wave(person: Person) {
    try {
        const channelId = ChannelStore.getDMFromUserId(person.id) ?? await ChannelActionCreators.getOrEnsurePrivateChannel(person.id);
        await sendReply(channelId, "👋");
        showToast({ text: `You waved at ${person.name}`, variant: "success" });
    } catch (e) {
        logger.error("Failed to wave", e);
        showToast({ text: "Your wave wasn't sent", variant: "critical" });
    }
}

function Info({ person, left, top, onClose, onLeave }: { person: Person; left: number; top: number; onClose(): void; onLeave(): void; }) {
    const ref = useRef<HTMLDivElement>(null);
    const [waved, setWaved] = useState(false);
    settings.use(["people", "mine"]);
    useEffect(() => ref.current?.querySelector("button")?.focus({ preventScroll: true }), []);
    const leave = (action: () => void) => () => {
        onClose();
        onLeave();
        // Windows of its own come after this one is gone
        setTimeout(action, 30);
    };
    return (
        <div ref={ref} className="vc-lobby-info" role="dialog" aria-label={person.name} style={{ left, top }} onKeyDown={e => {
            if (e.key !== "Escape") return;
            e.stopPropagation();
            onClose();
        }}>
            <div className="vc-lobby-who">
                <Portrait person={person} />
                <div>
                    <b>{person.me ? "You" : person.name}</b>
                    <span>{person.doing}</span>
                    {person.flame > 1 && <span>🔥 {person.flame} days in a row</span>}
                </div>
                <button type="button" className="vc-lobby-x" aria-label="Close" onClick={onClose}>✕</button>
            </div>
            <div className="vc-lobby-actions">
                {person.me
                    ? <button type="button" className="vc-lobby-main" onClick={leave(openMyAvatar)}>{getAvatar(person.id, true) ? "Change avatar" : "Make your avatar"}</button>
                    : <>
                        <button type="button" className="vc-lobby-main" onClick={leave(() => message(person.id))}>Message</button>
                        <button type="button" disabled={waved} onClick={() => {
                            setWaved(true);
                            wave(person);
                        }}>Wave 👋</button>
                        {!settings.store.people[person.id]?.own && <button type="button" onClick={leave(() => openAvatarFor(person.id))}>Dress up</button>}
                    </>}
                {person.me ? <button type="button" onClick={leave(openMyRoom)}>My room</button> : getRoomOf(person.id) && <button type="button" onClick={leave(() => openRoomOf(person.id))}>Visit room</button>}
                {person.channelId && <button type="button" onClick={leave(() => ChannelRouter.transitionToChannel(person.channelId!))}>Open call</button>}
            </div>
        </div>
    );
}

export function Lobby({ full, onLeave = () => { }, onExpand }: { full?: boolean; onLeave?(): void; onExpand?(): void; }) {
    const data = useLobby();
    const canvas = useRef<HTMLCanvasElement>(null);
    const frame = useRef<HTMLDivElement>(null);
    const world = useRef<World>(null as any);
    world.current ??= new World();
    const hovered = useRef<string | null>(null);
    const redraw = useRef<() => void>(() => { });
    const [selected, setSelected] = useState<{ id: string; left: number; top: number; } | null>(null);
    const person = selected && data.people.find(p => p.id === selected.id);
    const camera = useRef<Camera>({ zoom: 1, x: 0.5, y: 0.5 });
    const dragging = useRef<{ x: number; y: number; moved: boolean; } | null>(null);
    const { mine } = settings.use(["mine", "people", "weather"]);

    useEffect(() => {
        world.current.update(data);
        if (isStill()) world.current.settle();
        redraw.current();
    }, [data]);

    useEffect(() => redraw.current(), [mine, settings.store.people, settings.store.weather]);
    useEffect(() => onVibeChange(() => redraw.current()), []);
    useEffect(() => onEmote((id, emote) => {
        world.current.emote(id, emote);
        redraw.current();
    }), []);

    useEffect(() => {
        const el = canvas.current;
        if (!el) return;
        let id = 0, last = 0, time = 0, visible = true, stopped = false, light = false, lightAt = -1;

        const paint = () => {
            const w = world.current;
            for (const walker of w.walkers.values()) walker.talking = !!walker.person.channelId && !walker.person.muted && isSpeaking(walker.person.id);
            const preset = getShownPreset(Settings.glassTheme.preset);
            // Looking through the whole page every frame adds up, and the theme rarely changes
            const now = performance.now();
            if (now - lightAt > 1000) {
                light = !!document.querySelector(".theme-light");
                lightAt = now;
            }
            draw(el, w, {
                time,
                look: { accent: preset.accent, glows: preset.glows, base: light ? preset.light : preset.dark, light, day: getDaylight(new Date()), season: settings.store.weather ? getSeason(new Date()) : null, still: isStill(), event: settings.store.weather ? getEvent(new Date()) : null },
                active: hovered.current,
                camera: camera.current
            });
        };
        const isRunning = () => !stopped && visible && !document.hidden && document.hasFocus() && !isStill();
        const loop = (now: number) => {
            id = 0;
            if (!isRunning()) return;
            if (now - last >= FRAME - 2) {
                const seconds = Math.min(0.1, (now - last) / 1000);
                last = now;
                time += seconds;
                world.current.step(seconds);
                paint();
            }
            id = requestAnimationFrame(loop);
        };
        const wake = () => {
            if (id || !isRunning()) return;
            last = performance.now();
            id = requestAnimationFrame(loop);
        };
        const resize = () => {
            const ratio = Math.min(2, devicePixelRatio);
            const width = Math.round(el.clientWidth * ratio), height = Math.round(el.clientHeight * ratio);
            if (!width || !height) return;
            if (el.width !== width || el.height !== height) {
                el.width = width;
                el.height = height;
            }
            world.current.setAspect(el.clientWidth / el.clientHeight);
            paint();
        };
        redraw.current = () => {
            if (stopped) return;
            if (!id) paint();
            wake();
        };

        const onWheel = (e: WheelEvent) => {
            if (!full) return;
            e.preventDefault();
            zoomTo(camera.current.zoom * (e.deltaY < 0 ? 1.18 : 1 / 1.18), e);
        };
        el.addEventListener("wheel", onWheel, { passive: false });
        const size = new ResizeObserver(resize);
        size.observe(el);
        // Scrolled away
        const seen = new IntersectionObserver(([entry]) => {
            visible = entry.isIntersecting;
            wake();
        });
        seen.observe(el);
        // Pictures arrive later, and Lite mode doesn't draw by itself
        const slow = setInterval(() => !id && visible && !document.hidden && paint(), 2000);
        window.addEventListener("focus", wake);
        document.addEventListener("visibilitychange", wake);
        resize();
        wake();
        return () => {
            stopped = true;
            cancelAnimationFrame(id);
            clearInterval(slow);
            el.removeEventListener("wheel", onWheel);
            size.disconnect();
            seen.disconnect();
            window.removeEventListener("focus", wake);
            document.removeEventListener("visibilitychange", wake);
            // Gives back the memory of the picture right away instead of whenever it gets cleaned up
            el.width = el.height = 0;
        };
    }, []);

    const viewNow = () => {
        const el = canvas.current!;
        return getView(el.clientWidth, el.clientHeight, world.current.layout.width, camera.current);
    };

    function toWorld(e: { clientX: number; clientY: number; }) {
        const box = canvas.current!.getBoundingClientRect(), view = viewNow();
        return { x: (e.clientX - box.left - view.x) / view.scale, y: (e.clientY - box.top - view.y) / view.scale };
    }

    /** Whatever is under the pointer stays there */
    function zoomTo(zoom: number, e?: { clientX: number; clientY: number; }) {
        const el = canvas.current;
        if (!el) return;
        const next = Math.min(MAX_ZOOM, Math.max(1, zoom));
        const box = el.getBoundingClientRect();
        const at = e ?? { clientX: box.left + box.width / 2, clientY: box.top + box.height / 2 };
        const point = toWorld(at);
        const { width } = world.current.layout;
        camera.current = { ...camera.current, zoom: next };
        const { scale } = viewNow();
        camera.current.x = (point.x + (box.width / 2 - (at.clientX - box.left)) / scale) / width;
        camera.current.y = (point.y + (box.height / 2 - (at.clientY - box.top)) / scale) / HEIGHT;
        setSelected(null);
        redraw.current();
    }

    function hover(id: string | null) {
        if (hovered.current === id) return;
        hovered.current = id;
        redraw.current();
    }

    function select(id: string) {
        const w = world.current.walkers.get(id), el = canvas.current;
        if (!w || !el) return;
        const view = viewNow();
        const left = Math.max(8, Math.min(el.clientWidth - 308, view.x + w.x * view.scale - 150));
        const y = view.y + w.y * view.scale;
        const top = y > el.clientHeight - 190 ? Math.max(8, y - 92 * view.scale - 172) : y + 34;
        setSelected({ id, left, top });
    }

    function onClick(e: React.MouseEvent) {
        // The end of moving the map around
        if (dragging.current?.moved) return;
        const { x, y } = toWorld(e);
        const at = world.current.personAt(x, y);
        if (at) return select(at.person.id);
        const fire = world.current.fireAt(x, y);
        if (fire) {
            onLeave();
            return ChannelRouter.transitionToChannel(fire.channelId);
        }
        setSelected(null);
    }

    const others = data.people.filter(p => !p.me).length;
    return (
        <div ref={frame} className="vc-lobby" data-full={full} role="group" aria-label={`Lobby, ${others} ${others === 1 ? "friend" : "friends"} here`}>
            <canvas
                ref={canvas}
                aria-hidden
                onPointerDown={e => dragging.current = full && e.button === 0 ? { x: e.clientX, y: e.clientY, moved: false } : null}
                onDoubleClick={e => full && zoomTo(camera.current.zoom > 1.6 ? 1 : 2.2, e)}
                onPointerMove={e => {
                    const drag = dragging.current;
                    if (drag && e.buttons && camera.current.zoom > 1) {
                        if (drag.moved || Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 5) {
                            const view = viewNow();
                            // From what is really in the middle, so it doesn't stick at the edges
                            const el = e.currentTarget;
                            camera.current.x = ((el.clientWidth / 2 - view.x) - (e.clientX - drag.x)) / view.scale / world.current.layout.width;
                            camera.current.y = ((el.clientHeight / 2 - view.y) - (e.clientY - drag.y)) / view.scale / HEIGHT;
                            dragging.current = { x: e.clientX, y: e.clientY, moved: true };
                            setSelected(null);
                            redraw.current();
                            return;
                        }
                    }
                    const { x, y } = toWorld(e);
                    const at = world.current.personAt(x, y);
                    e.currentTarget.style.cursor = at || world.current.fireAt(x, y) ? "pointer" : "";
                    hover(at?.person.id ?? null);
                }}
                onPointerLeave={() => hover(null)}
                onClick={onClick}
            />
            {/* The same people for the keyboard and screen readers */}
            <div className="vc-lobby-list">
                {data.people.filter(p => !p.me).map(p => (
                    <button key={p.id} type="button" onFocus={() => hover(p.id)} onBlur={() => hover(null)} onClick={() => select(p.id)}>{`${p.name}, ${p.doing}${p.unread ? ", unread message" : ""}`}</button>
                ))}
            </div>
            <div className="vc-lobby-note">
                {others === 0 ? "Nobody is here right now" : `${others} here`}
                {data.away > 0 && `, ${data.away} offline`}
                {data.more > 0 && `, ${data.more} more`}
            </div>
            <div className="vc-lobby-tools">
                <button type="button" onClick={() => {
                    onLeave();
                    setTimeout(openMyAvatar, 30);
                }}>{mine ? "My avatar" : "Make your avatar"}</button>
                {full
                    ? <>
                        <button type="button" aria-label="Zoom out" onClick={() => zoomTo(camera.current.zoom / 1.4)}>−</button>
                        <button type="button" aria-label="Zoom in" onClick={() => zoomTo(camera.current.zoom * 1.4)}>+</button>
                    </>
                    : onExpand && <button type="button" aria-label="Make it big" onClick={onExpand}>⤢</button>}
            </div>
            {person && <Info key={person.id} person={person} left={selected.left} top={selected.top} onClose={() => setSelected(null)} onLeave={onLeave} />}
        </div>
    );
}

function isSpeaking(id: string) {
    try {
        return SpeakingStore.isSpeaking(id);
    } catch {
        return false;
    }
}
