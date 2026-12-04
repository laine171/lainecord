/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings, Settings } from "@api/Settings";
import { closeSheet, openSheet } from "@components/GlassSheet";
import { openPrivateChannel } from "@utils/discord";
import { Logger } from "@utils/Logger";
import { OptionType } from "@utils/types";
import { RelationshipStore, useEffect, useReducer, useRef, UserStore, useState } from "@webpack/common";

import type { Avatar } from "../lobby/avatar/options";
import { getAvatar, getDefault, getMine } from "../lobby/avatar/store";
import { getPicture } from "../lobby/draw";
import { getFlame } from "../lobby/flames";
import { hash } from "../lobby/hash";
import { getLobby } from "../lobby/people";
import { drawRoom, Guest, ROOM_H, ROOM_W } from "../lobby/room/drawRoom";
import { getMyRoom, getRoomOf, openMyRoom } from "../lobby/room/RoomSheet";
import { FLOOR, getFreeSpot, nearestSeat, seatPose, SeatSpot, step } from "../lobby/room/space";
import { canSeeUser, onPrivacyChange } from "../privacyMode/state";
import { getName } from "../voiceIsland/parts";
import { drawMap, drawTown, getCamera, Scene, toWorld } from "./art";
import { getLevel, getLevelStart } from "./data";
import { Emote, Friend, Game, House, SPEED, TOWNSFOLK } from "./game";
import { HEIGHT, HOUSES, WIDTH } from "./map";
import { PanelView } from "./Panels";
import { getQuestsDone, parseSave } from "./save";

const logger = new Logger("Town");

export const settings = definePluginSettings({
    shortcut: {
        type: OptionType.STRING,
        description: "Keyboard shortcut, like Alt+T",
        default: "Alt+T"
    },
    save: {
        type: OptionType.CUSTOM,
        default: ""
    }
});

const MAX_FRIENDS = 14;
const LOOKS = [{ skin: 2, hair: 7, hairColor: 2, eyes: 1, outfit: 4, outfitColor: 11, hat: 8, hatColor: 16, extra: 1 }, { skin: 1, hair: 9, hairColor: 0, eyes: 0, outfit: 2, outfitColor: 13, hat: 1, hatColor: 13, extra: 4 }, { skin: 4, hair: 11, hairColor: 17, eyes: 4, outfit: 6, outfitColor: 10, hat: 0, hatColor: 0, extra: 2 }];
const FOLK = new Map<string, Avatar>(TOWNSFOLK.map((f, i) => [f.id, { mouth: 1, pants: 1, glasses: 0, pet: 0, ...LOOKS[i] }]));

const myId = () => UserStore.getCurrentUser()?.id ?? "0";
const getMyLook = () => getMine() ?? getDefault(myId());

/** Friends whose room you know first. Always the same ones, so nobody moves all the time */
export function getHouses(): House[] {
    const rank = (id: string) => (getRoomOf(id) ? 0 : getAvatar(id, false) ? 1 : getFlame(id) ? 2 : 3) + hash(`${id} house`) * 0.9;
    return RelationshipStore.getFriendIDs()
        .filter(id => canSeeUser(id) && UserStore.getUser(id))
        .sort((a, b) => rank(a) - rank(b))
        .slice(0, HOUSES.length)
        .sort((a, b) => a.localeCompare(b))
        .map((id, slot) => ({ id, name: getName(id), slot, hasRoom: !!getRoomOf(id) }));
}

export const getFriends = (): Friend[] => getLobby().people.filter(p => !p.me).slice(0, MAX_FRIENDS).sort((a, b) => a.id.localeCompare(b.id)).map(({ id, name, place, doing }) => ({ id, name, place, doing }));

const EMOTES: Record<string, Emote> = { 1: "wave", 2: "dance", 3: "heart", 4: "sit" };
const MOVES: Record<string, [number, number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };

function Minimap({ game }: { game: Game; }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const paint = () => ref.current && drawMap(ref.current, game);
        paint();
        const timer = setInterval(paint, 250);
        return () => clearInterval(timer);
    }, []);
    return <canvas ref={ref} className="vc-town-map" width={WIDTH / 3} height={HEIGHT / 3} role="img" aria-label="Map of the town" />;
}

function Town({ close }: { close(): void; }) {
    const [, update] = useReducer((n: number) => n + 1, 0);
    const [showMap, setShowMap] = useState(false);
    const [prompt, setPrompt] = useState<{ label: string; friend: string | null; } | null>(null);
    const canvas = useRef<HTMLCanvasElement>(null);
    const root = useRef<HTMLDivElement>(null);
    const game = useRef<Game>(undefined);
    if (!game.current) {
        game.current = new Game(parseSave(settings.store.save));
        game.current.hasPet = getMyLook().pet > 0;
        if (!settings.store.save) game.current.panel = "help";
    }
    const g = current = game.current;
    /** Where you are in a room */
    const inRoom = useRef({ x: ROOM_W / 2, y: 420, facing: 1, walking: false });
    const seat = useRef<SeatSpot | null>(null);

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const save = () => {
            clearTimeout(timer);
            timer = undefined;
            g.save.x = Math.round(g.me.x);
            g.save.y = Math.round(g.me.y);
            const text = JSON.stringify(g.save);
            if (text !== settings.store.save) settings.store.save = text;
        };
        const off = g.onChange(() => {
            update();
            timer ??= setTimeout(save, 2500);
        });
        const every = setInterval(save, 30_000);
        window.addEventListener("beforeunload", save);
        return () => {
            off();
            clearInterval(every);
            window.removeEventListener("beforeunload", save);
            save();
        };
    }, []);

    useEffect(() => {
        let key = "";
        const refresh = () => {
            try {
                const friends = getFriends(), houses = getHouses();
                const next = JSON.stringify([friends, houses]);
                if (next === key) return;
                key = next;
                g.setFriends(friends, houses);
            } catch (e) {
                logger.error("Failed to find your friends", e);
            }
        };
        refresh();
        const timer = setInterval(refresh, 2000);
        const off = onPrivacyChange(refresh);
        return () => {
            clearInterval(timer);
            off();
        };
    }, []);

    useEffect(() => {
        const held = new Set<string>();
        const set = (run: boolean) => {
            const dirs = [...held].map(c => MOVES[c]);
            const x = Math.sign(dirs.reduce((s, d) => s + d[0], 0)), y = Math.sign(dirs.reduce((s, d) => s + d[1], 0));
            g.input = { x, y, run };
        };
        const onDown = (e: KeyboardEvent) => {
            const el = e.target as HTMLElement;
            if (e.key === "Escape") {
                if (!g.back()) return;
                e.preventDefault();
                e.stopImmediatePropagation();
                root.current?.focus();
                return;
            }
            if (e.ctrlKey || e.altKey || e.metaKey || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName ?? "")) return;
            if (g.panel) return;
            // A button that was picked with the keyboard
            if ((e.code === "Space" || e.code === "Enter") && el?.tagName === "BUTTON") return;
            if (MOVES[e.code]) {
                held.add(e.code);
                set(e.shiftKey);
            } else if (e.key === "Shift") set(true);
            else if (e.repeat) {
                // Nothing else may happen again and again
            } else if (e.code === "KeyE" || e.code === "Space" || e.code === "Enter") {
                if (g.inside) {
                    if (!toggleSeat()) leaveIfAtDoor();
                }
                else g.interact();
            } else if (EMOTES[e.key]) g.doEmote(EMOTES[e.key]);
            else if (e.code === "KeyB") g.panel = "bag";
            else if (e.code === "KeyJ") g.panel = "board";
            else if (e.code === "KeyM") messageNear();
            else if (e.code === "Tab") setShowMap(s => !s);
            else return;
            e.preventDefault();
            e.stopImmediatePropagation();
            g.changed();
        };
        const onUp = (e: KeyboardEvent) => {
            held.delete(e.code);
            set(e.shiftKey);
        };
        const clear = () => {
            held.clear();
            set(false);
        };
        // This runs before the window around it, which would close on Escape
        window.addEventListener("keydown", onDown, true);
        window.addEventListener("keyup", onUp, true);
        window.addEventListener("blur", clear);
        return () => {
            window.removeEventListener("keydown", onDown, true);
            window.removeEventListener("keyup", onUp, true);
            window.removeEventListener("blur", clear);
        };
    }, []);

    function messageNear() {
        const near = g.getNear();
        if (near?.kind !== "person" || near.id.startsWith("town-")) return;
        close();
        openPrivateChannel(near.id);
    }

    /** Sits down on what is close, or gets up again */
    function toggleSeat() {
        const room = g.inside === "home" ? getMyRoom() : g.inside ? getRoomOf(g.inside.id) : null;
        if (!room) return false;
        if (seat.current) {
            Object.assign(inRoom.current, getFreeSpot(room, seat.current));
            seat.current = null;
            return true;
        }
        const near = nearestSeat(room, inRoom.current);
        if (!near) return false;
        seat.current = near;
        return true;
    }

    function leaveIfAtDoor() {
        if (inRoom.current.y > FLOOR.bottom - 40) g.back();
    }

    useEffect(() => {
        const el = canvas.current, ctx = el?.getContext("2d");
        if (!el || !ctx) return;
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        let id = 0, last = performance.now(), width = 0, height = 0, dpr = 1, promptKey = "", wasInside = false, failed = 0;
        const resize = () => {
            dpr = Math.min(2, devicePixelRatio || 1);
            width = el.clientWidth;
            height = el.clientHeight;
            el.width = Math.max(1, Math.round(width * dpr));
            el.height = Math.max(1, Math.round(height * dpr));
        };
        const observer = new ResizeObserver(resize);
        observer.observe(el);
        resize();

        const scene = (now: number): Scene => ({
            time: now / 1000,
            date: new Date(),
            calm: still || Settings.liteMode.enabled,
            getAvatar: who => who === "me" ? getMyLook() : FOLK.get(who) ?? getAvatar(who, false) ?? getDefault(who),
            getPicture(who) {
                if (who === "me" || FOLK.has(who) || getAvatar(who, false)) return undefined;
                return { image: getPicture(UserStore.getUser(who)?.getAvatarURL(null, 64, false)), letter: getName(who).charAt(0).toUpperCase() };
            }
        });

        const drawInside = (now: number, dt: number) => {
            const { inside } = g, at = inRoom.current;
            if (!inside) return;
            const room = inside === "home" ? getMyRoom() : getRoomOf(inside.id);
            if (!room) return void g.back();
            if (!wasInside) {
                Object.assign(at, getFreeSpot(room, { x: ROOM_W / 2, y: FLOOR.bottom - 6 }), { facing: 1 });
                seat.current = null;
            }
            const { x, y, run } = g.input;
            const speed = SPEED[g.save.boots] * (run ? 1.45 : 1) * dt, length = Math.hypot(x, y) || 1;
            at.walking = !!(x || y) && !g.panel;
            if (at.walking) {
                // Getting up first, next to the seat
                if (seat.current) {
                    Object.assign(at, getFreeSpot(room, seat.current));
                    seat.current = null;
                }
                Object.assign(at, step(room, at, { x: at.x + x / length * speed, y: at.y + y / length * speed * 0.7 }));
                if (x) at.facing = x;
            }
            const s = seat.current;
            const guests: Guest[] = [{ avatar: getMyLook(), x: s?.x ?? at.x, y: s?.y ?? at.y, lift: s?.lift, pose: { walking: at.walking, facing: at.facing, waving: g.me.emote === "wave", dancing: g.me.emote === "dance", sitting: g.me.emote === "sit", mood: g.me.emote === "heart" ? "love" : "normal", ...seatPose(s) } }];
            // At home unless they are out in town
            const host = getFreeSpot(room, { x: ROOM_W * 0.38, y: 380 });
            if (inside !== "home" && !g.folk.some(f => f.id === inside.id)) guests.push({ avatar: getAvatar(inside.id, false) ?? getDefault(inside.id), x: host.x, y: host.y, name: inside.name, pose: { mood: "happy", facing: at.x < host.x ? -1 : 1 } });
            ctx.fillStyle = "#14111d";
            ctx.fillRect(0, 0, width, height);
            const k = Math.min((width - 40) / ROOM_W, (height - 130) / ROOM_H);
            ctx.save();
            ctx.translate((width - ROOM_W * k) / 2, (height - ROOM_H * k) / 2);
            ctx.scale(k, k);
            ctx.beginPath();
            ctx.roundRect(0, 0, ROOM_W, ROOM_H, 24);
            ctx.clip();
            drawRoom(ctx, room, still ? 1 : now / 1000, guests);
            ctx.restore();
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        };

        const loop = (now: number) => {
            id = requestAnimationFrame(loop);
            // Half as many pictures are still enough to walk around
            // And no more than 60 on very fast screens
            if (now - last < (Settings.liteMode.enabled ? 30 : 15)) return;
            const dt = Math.min(0.1, (now - last) / 1000);
            last = now;
            try {
                g.update(dt);
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                if (g.inside) drawInside(now, dt);
                if (!g.inside) drawTown(ctx, g, scene(now), width, height);
                wasInside = !!g.inside;
                const near = g.getNear();
                const atDoor = g.inside && inRoom.current.y > FLOOR.bottom - 40;
                const insideRoom = g.inside === "home" ? getMyRoom() : g.inside ? getRoomOf(g.inside.id) : null;
                const seatNear = insideRoom && !seat.current ? nearestSeat(insideRoom, inRoom.current) : null;
                const insideLabel = seat.current ? "Get up" : seatNear ? seatNear.lie ? "Lie down" : "Sit down" : atDoor ? "Leave" : "";
                const label = g.fishing ? g.fishing.phase === "show" ? "Nice" : g.fishing.phase === "bite" ? "Now!" : "Wait for it" : g.inside ? insideLabel : near?.label ?? "";
                const friend = near?.kind === "person" && !near.id.startsWith("town-") ? near.id : null;
                const key = `${label} ${friend}`;
                if (key !== promptKey) {
                    promptKey = key;
                    setPrompt(label ? { label, friend } : null);
                }
                failed = 0;
            } catch (e) {
                // One bad picture isn't worth closing everything
                if (failed++ === 0) logger.error("Failed to draw the town", e);
                if (failed > 30) cancelAnimationFrame(id);
            }
        };
        id = requestAnimationFrame(loop);
        return () => {
            cancelAnimationFrame(id);
            observer.disconnect();
            // Gives back the memory of the picture right away instead of whenever it gets cleaned up
            el.width = el.height = 0;
        };
    }, []);

    // Back to the keyboard once a panel is gone
    useEffect(() => {
        if (!g.panel) root.current?.focus();
    }, [!!g.panel]);

    const level = getLevel(g.save.xp), start = getLevelStart(level), next = getLevelStart(level + 1);
    const done = getQuestsDone(g.save, Date.now(), g.houses.some(h => h.hasRoom));
    const button = (label: string, icon: string, run: () => void, badge = 0) => (
        <button type="button" aria-label={label} title={label} onMouseDown={e => e.preventDefault()} onClick={run}>
            <span aria-hidden>{icon}</span>
            {badge > 0 && <i>{badge}</i>}
        </button>
    );
    const open = (panel: "bag" | "board" | "help") => {
        g.panel = panel;
        g.changed();
    };

    return (
        <div ref={root} className="vc-town" tabIndex={-1} data-autofocus>
            <canvas
                ref={canvas}
                role="application"
                aria-label="Your town. Walk with the arrow keys, and press E to use things"
                onPointerDown={e => {
                    if (e.button !== 0 || g.inside) return;
                    if (g.fishing) return g.interact();
                    const b = e.currentTarget.getBoundingClientRect();
                    const p = toWorld(getCamera(b.width, b.height, g.me), b.width, b.height, e.clientX - b.left, e.clientY - b.top);
                    const thing = g.getAt(p);
                    g.walkTo(p, thing ?? undefined);
                    root.current?.focus();
                }}
            />
            <div className="vc-town-stats">
                <span className="vc-town-level" aria-label={`Level ${level}`}>{level}</span>
                <span className="vc-town-xp" title={`${g.save.xp - start} of ${next - start} to level ${level + 1}`}><i style={{ width: `${(g.save.xp - start) / (next - start) * 100}%` }} /></span>
                <b>🪙 {g.save.coins.toLocaleString()}</b>
                {Date.now() < g.save.luckyUntil && <span title="Lucky: rarer fish for a while">🍀</span>}
            </div>
            <div className="vc-town-tools">
                {g.inside === "home" && button("Decorate", "🛋️", () => {
                    close();
                    setTimeout(() => openMyRoom(toggleTown));
                })}
                {g.inside && button("Leave", "🚪", () => g.back())}
                {button("Bag", "🎒", () => open("bag"))}
                {button("Jobs", "📜", () => open("board"), done)}
                {button("Map", "🗺️", () => setShowMap(!showMap))}
                {button("How to play", "❔", () => open("help"))}
                {button("Close", "✕", close)}
            </div>
            {showMap && !g.inside && <Minimap game={g} />}
            <div className="vc-town-toasts" aria-live="polite">
                {g.toasts.map(t => <span key={t.id}><span aria-hidden>{t.icon}</span> {t.text}</span>)}
            </div>
            {prompt && !g.panel && (
                <div className="vc-town-prompt">
                    <button type="button" data-hot={prompt.label === "Now!"} onMouseDown={e => e.preventDefault()} onClick={() => g.inside ? toggleSeat() || leaveIfAtDoor() : g.interact()}><kbd>E</kbd> {prompt.label}</button>
                    {prompt.friend && <button type="button" onMouseDown={e => e.preventDefault()} onClick={messageNear}><kbd>M</kbd> Message</button>}
                </div>
            )}
            {g.inside && <div className="vc-town-title">{g.inside === "home" ? "Your home" : `${g.inside.name}'s home`}</div>}
            <PanelView game={g} avatar={getMyLook()} />
        </div>
    );
}

let isOpen = false;
/** The one that is open */
let current: Game | null = null;
export const getGame = () => current;

function Full({ close }: { close(): void; }) {
    useEffect(() => {
        isOpen = true;
        return () => {
            isOpen = false;
            current = null;
        };
    }, []);
    return <Town close={close} />;
}

export function toggleTown() {
    if (isOpen) return closeSheet();
    openSheet("Town", undefined, close => <Full close={close} />, "vc-town-sheet");
}

export const closeTown = () => isOpen && closeSheet();
