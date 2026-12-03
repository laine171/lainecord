/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import { OptionType } from "@utils/types";
import { MediaEngineStore, RTCConnectionStore, SelectedChannelStore, UserStore, VoiceStateStore } from "@webpack/common";

import { ROOM_H, ROOM_W } from "../lobby/room/drawRoom";
import type { Room } from "../lobby/room/room";
import { FLOOR, getFreeSpot, SeatSpot } from "../lobby/room/space";

/*
 * Moves people around in what you hear. This goes straight to the running call, next to the volume Discord saves
 * for everyone. So nothing is stored, nobody else notices, and all of it is gone when the call ends.
 */

export interface Spot {
    x: number;
    y: number;
}

const logger = new Logger("RoomCalls");

export const settings = definePluginSettings({
    sides: {
        type: OptionType.BOOLEAN,
        description: "People on your left sound from the left, and people on your right from the right",
        default: true,
        onChange: () => apply()
    },
    quietest: {
        type: OptionType.SLIDER,
        description: "How loud people at the other end of the room still are, in percent",
        markers: [0, 10, 20, 30, 50],
        default: 10,
        stickToMarkers: true,
        onChange: () => apply()
    }
});

// The same floor as everywhere else in rooms
export { FLOOR };
const NEAR = 110, FAR = 560;

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Number.isFinite(n) ? n : min));
export const clampSpot = ({ x, y }: Spot): Spot => ({ x: clamp(x, FLOOR.left, FLOOR.right), y: clamp(y, FLOOR.top, FLOOR.bottom) });

/** The floor is seen from the side, so a step back counts for more than a step sideways */
export const getDistance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, (a.y - b.y) * 2.2);

/** How somebody sounds from where you are. All from 0 to 1 */
export function getSound(me: Spot, them: Spot, quietest: number, sides: boolean) {
    const far = clamp((getDistance(me, them) - NEAR) / (FAR - NEAR), 0, 1);
    const loud = 1 - far * (1 - clamp(quietest, 0, 1));
    const pan = sides ? clamp((them.x - me.x) / 320, -1, 1) * 0.8 : 0;
    // What is heard as half as loud is a lot less than half of the amplitude
    return { loud, volume: loud ** 2.8, left: Math.min(1, 1 - pan), right: Math.min(1, 1 + pan) };
}

const spots = new Map<string, Spot>();
const applied = new Map<string, string>();
const listeners = new Set<() => void>();
/** The call this is on for */
let call: string | null = null;
let lastState = "";
let timer: ReturnType<typeof setTimeout> | undefined;

export const getCall = () => call;
export const onSpots = (f: () => void) => {
    listeners.add(f);
    return () => void listeners.delete(f);
};

const myId = () => UserStore.getCurrentUser()?.id ?? "0";
export const getPeople = (channelId: string) => Object.keys(VoiceStateStore.getVoiceStatesForChannel(channelId) ?? {});

/** Everyone starts around the middle, close enough to hear well */
export function getSpot(id: string): Spot {
    let spot = spots.get(id);
    if (!spot) {
        const n = spots.size;
        spot = id === myId()
            ? { x: ROOM_W / 2, y: 400 }
            : clampSpot({ x: ROOM_W / 2 + (n % 2 ? 1 : -1) * (80 + (n >> 1) % 4 * 62), y: 372 + n * 23 % 48 });
        spots.set(id, spot);
    }
    return spot;
}

const getSoundOf = (id: string) => getSound(getSpot(myId()), getSpot(id), settings.store.quietest / 100, settings.store.sides);
export const getLoudness = (id: string) => getSoundOf(id).loud;

function setSound(id: string, volume: number, left: number, right: number) {
    try {
        MediaEngineStore.getMediaEngine()?.eachConnection((c: any) => {
            c.setLocalVolume(id, volume);
            c.setLocalPan(id, left, right);
        }, "default" as any);
    } catch (e) {
        logger.error("Failed to change how someone sounds", e);
    }
}

function setSaved(id: string) {
    const pan = MediaEngineStore.getLocalPan(id);
    setSound(id, MediaEngineStore.getLocalVolume(id), pan?.left ?? 1, pan?.right ?? 1);
}

/** Only what changed is sent. Force it when Discord may have set something itself */
export function apply(force = false) {
    if (!call) return;
    if (force) applied.clear();
    const me = myId();
    const here = getPeople(call).filter(id => id !== me);
    for (const id of here) {
        const s = getSoundOf(id);
        // The volume you gave somebody still counts
        const volume = Math.round(MediaEngineStore.getLocalVolume(id) * s.volume * 10) / 10;
        const key = `${volume} ${s.left.toFixed(2)} ${s.right.toFixed(2)}`;
        if (applied.get(id) === key) continue;
        applied.set(id, key);
        setSound(id, volume, s.left, s.right);
    }
    for (const id of applied.keys()) if (!here.includes(id)) applied.delete(id);
}

const changed = () => listeners.forEach(f => f());

/** Who sits on what. Moving gets them up again */
const seats = new Map<string, SeatSpot>();
export const getSeatOf = (id: string) => seats.get(id) ?? null;

export function sitDown(id: string, seat: SeatSpot) {
    seats.set(id, seat);
    spots.set(id, { x: seat.x, y: seat.y });
    changed();
    timer ??= setTimeout(() => {
        timer = undefined;
        apply();
    }, 60);
}

/** With a room, nobody ends up inside of its furniture */
export function moveTo(id: string, spot: Spot, room?: Room) {
    seats.delete(id);
    spots.set(id, room ? getFreeSpot(room, spot) : clampSpot(spot));
    changed();
    // Dragging moves a lot of times each second
    timer ??= setTimeout(() => {
        timer = undefined;
        apply();
    }, 60);
}

/** What Discord could have changed by itself */
const getState = () => `${RTCConnectionStore.isConnected()} ${call && getPeople(call).map(id => `${id}:${MediaEngineStore.getLocalVolume(id)}`).join()}`;

export function startSound(channelId: string) {
    if (call === channelId) return;
    if (call) endCall();
    call = channelId;
    lastState = getState();
    apply(true);
    changed();
}

/** Everyone sounds like before again */
export function stopSound() {
    clearTimeout(timer);
    timer = undefined;
    if (!call) return;
    call = null;
    for (const id of applied.keys()) setSaved(id);
    applied.clear();
    changed();
}

/** Back to where everyone stands at first */
export function resetSpots() {
    spots.clear();
    seats.clear();
    apply();
    changed();
}

function endCall() {
    stopSound();
    spots.clear();
    seats.clear();
}

export function onCallChange() {
    if (!call) return;
    if (SelectedChannelStore.getVoiceChannelId() !== call) return endCall();
    const state = getState();
    if (state === lastState) return;
    lastState = state;
    apply(true);
    changed();
}
