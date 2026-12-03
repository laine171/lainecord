/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { openSheet, SheetButton } from "@components/GlassSheet";
import type { FluxStore } from "@vencord/discord-types";
import { findStoreLazy } from "@webpack";
import { SelectedChannelStore, showToast, useEffect, useMemo, useReducer, useRef, UserStore, useStateFromStores, VoiceStateStore } from "@webpack/common";

import { getAvatar, getDefault, getMine } from "../lobby/avatar/store";
import { Guest, ROOM_H, ROOM_W } from "../lobby/room/drawRoom";
import { getMyRoom, openMyRoom, RoomView } from "../lobby/room/RoomSheet";
import { seatAt, seatPose, step } from "../lobby/room/space";
import { canSeeChannel, canSeeUser, usePrivacy } from "../privacyMode/state";
import { getName } from "../voiceIsland/parts";
import { getCall, getDistance, getLoudness, getPeople, getSeatOf, getSpot, moveTo, onSpots, resetSpots, sitDown, Spot, startSound, stopSound } from "./sound";

const SpeakingStore: FluxStore & { isSpeaking(userId: string): boolean; } = findStoreLazy("SpeakingStore");
const MAX = 16;
const STEP = 16;
const MOVES: Record<string, [x: number, y: number]> = {
    arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0], arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1]
};

function RoomCall({ channelId }: { channelId: string; }) {
    usePrivacy();
    const [, update] = useReducer((n: number) => n + 1, 0);
    useEffect(() => onSpots(update), []);
    const key = useStateFromStores([VoiceStateStore, SelectedChannelStore], () => SelectedChannelStore.getVoiceChannelId() === channelId ? getPeople(channelId).join() : "", [channelId]);
    const shown = useRef(new Map<string, Spot & { moving: boolean; facing: number; }>()).current;
    const drag = useRef<{ id: string; dx: number; dy: number; } | null>(null);
    const room = useMemo(getMyRoom, []);
    // The room may have new furniture since everyone was placed
    useEffect(() => {
        for (const id of getPeople(channelId)) if (!getSeatOf(id)) moveTo(id, getSpot(id), room);
    }, []);

    if (!key) return <p>You left the call.</p>;

    const me = UserStore.getCurrentUser()?.id ?? "0";
    // Hidden people still sound like they should, they just can't be seen
    const visible = canSeeChannel(channelId);
    const others = visible ? key.split(",").filter(id => id !== me && canSeeUser(id)).slice(0, MAX - 1) : [];
    const ids = [me, ...others];
    const on = getCall() === channelId;

    /** Everyone walks to where they should be instead of jumping there */
    function getGuests(): Guest[] {
        for (const id of shown.keys()) if (!ids.includes(id)) shown.delete(id);
        return ids.map(id => {
            const to = getSpot(id);
            const at = shown.get(id) ?? { ...to, moving: false, facing: to.x > ROOM_W / 2 ? -1 : 1 };
            at.moving = Math.hypot(to.x - at.x, to.y - at.y) > 2;
            if (Math.abs(to.x - at.x) > 1.5) at.facing = to.x > at.x ? 1 : -1;
            const speed = !at.moving || drag.current?.id === id ? 1 : 0.16;
            at.x += (to.x - at.x) * speed;
            at.y += (to.y - at.y) * speed;
            shown.set(id, at);

            const speaking = SpeakingStore.isSpeaking(id);
            const state = VoiceStateStore.getVoiceStateForUser(id);
            // Only once they got there
            const seat = !at.moving ? getSeatOf(id) : null;
            return {
                avatar: (id === me ? getMine() : getAvatar(id, false)) ?? getDefault(id),
                x: at.x,
                y: at.y,
                lift: seat?.lift,
                name: id === me ? "You" : `${state?.selfMute || state?.mute ? "🔇 " : ""}${getName(id)}`,
                glow: speaking,
                fade: id === me || !on ? 1 : 0.4 + 0.6 * getLoudness(id),
                pose: { walking: at.moving, talking: speaking, facing: at.facing, ...seatPose(seat) }
            };
        });
    }

    const toRoom = (e: React.PointerEvent): Spot => {
        const b = e.currentTarget.getBoundingClientRect();
        return { x: (e.clientX - b.left) / b.width * ROOM_W, y: (e.clientY - b.top) / b.height * ROOM_H };
    };
    /** Whoever is in front */
    const personAt = (p: Spot) => [...ids].sort((a, b) => getSpot(b).y - getSpot(a).y).find(id => {
        const s = shown.get(id) ?? getSpot(id);
        return Math.abs(p.x - s.x) < 34 && p.y > s.y - 112 && p.y < s.y + 34;
    });
    /** Next to you, or to the far end of the room */
    function bring(id: string, near: boolean) {
        const my = getSpot(me), n = others.indexOf(id);
        const gap = 72 + (n >> 1) * 20;
        let side = n % 2 ? 1 : -1;
        if (near) return moveTo(id, { x: side * ROOM_W, y: 320 + n * 17 % 60 }, room);
        if (my.x + side * gap < 40 || my.x + side * gap > ROOM_W - 40) side = -side;
        moveTo(id, { x: my.x + side * gap, y: my.y - 6 - (n >> 1) * 8 }, room);
    }

    return (
        <>
            <RoomView
                room={room}
                guests={getGuests}
                className="vc-room vc-roomcall"
                tabIndex={0}
                data-autofocus
                role="application"
                aria-label="The room. Arrow keys move you, and clicking a seat sits you down"
                onPointerDown={e => {
                    const p = toRoom(e), id = personAt(p);
                    // A seat that was clicked gets sat on, anything else is walked around
                    const seat = !id || id === me ? seatAt(room, p) : null;
                    if (seat) return sitDown(me, seat);
                    if (!id) return moveTo(me, p, room);
                    const s = getSpot(id);
                    drag.current = { id, dx: p.x - s.x, dy: p.y - s.y };
                    e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={e => {
                    if (!drag.current) return;
                    const p = toRoom(e);
                    moveTo(drag.current.id, { x: p.x - drag.current.dx, y: p.y - drag.current.dy });
                }}
                onPointerUp={e => {
                    const d = drag.current;
                    drag.current = null;
                    if (!d) return;
                    // Dropped on a seat, or else somewhere free
                    const p = toRoom(e), seat = seatAt(room, p);
                    if (seat) sitDown(d.id, seat);
                    else moveTo(d.id, getSpot(d.id), room);
                }}
                onPointerCancel={() => drag.current = null}
                onKeyDown={e => {
                    const move = MOVES[e.key.toLowerCase()];
                    if (!move || e.ctrlKey || e.altKey || e.metaKey) return;
                    e.preventDefault();
                    const s = getSpot(me);
                    moveTo(me, step(room, s, { x: s.x + move[0] * STEP, y: s.y + move[1] * STEP * 0.6 }), room);
                }}
            />
            <div className="vc-roomcall-people">
                {others.map(id => {
                    const near = getDistance(getSpot(me), getSpot(id)) < 150;
                    const loud = Math.round(getLoudness(id) * 100);
                    return (
                        <button key={id} type="button" aria-label={`${getName(id)}, ${loud}%. ${near ? "Move away" : "Bring close"}`} onClick={() => bring(id, near)}>
                            <span>{getName(id)}</span>
                            <small>{loud}%</small>
                        </button>
                    );
                })}
                {!others.length && <p>{visible ? "Nobody else is here yet." : "Hidden by Privacy Mode."}</p>}
            </div>
            <div className="vc-sheet-row vc-sheet-end">
                <SheetButton onClick={() => openMyRoom(openRoomCall)}>Decorate</SheetButton>
                <SheetButton onClick={resetSpots}>Put everyone back</SheetButton>
                <SheetButton primary aria-pressed={on} onClick={() => on ? stopSound() : startSound(channelId)}>{on ? "Turn room sound off" : "Turn room sound on"}</SheetButton>
            </div>
        </>
    );
}

export function openRoomCall() {
    const channelId = SelectedChannelStore.getVoiceChannelId();
    if (!channelId) return void showToast({ text: "Join a call first" });
    startSound(channelId);
    openSheet("Room call", "Drag people closer to hear them better. Click a seat to sit. Only you hear the difference", () => <RoomCall channelId={channelId} />, undefined, "vc-room-sheet");
}
