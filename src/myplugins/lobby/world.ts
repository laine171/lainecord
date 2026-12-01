/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { hash } from "./hash";
import type { LobbyData, Person, Place } from "./people";

// Always as high, and as wide as there is room
export const HEIGHT = 580;
export const MIN_WIDTH = 1000;
export const MAX_WIDTH = 2400;
const WIDE = 1500;

export interface Spot {
    x: number;
    y: number;
}

export interface Layout {
    width: number;
    wide: boolean;
    arcade: Spot;
    stage: Spot;
    nap: Spot;
    cabin: Spot;
    fires: Spot[];
}

export function getLayout(aspect: number): Layout {
    const width = Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, HEIGHT * (Number.isFinite(aspect) ? aspect : 2))));
    const wide = width > WIDE;
    const at = (x: number, y: number) => ({ x: Math.round(width * x), y });
    return wide
        ? { width, wide, arcade: at(0.12, 235), nap: at(0.285, 400), stage: at(0.715, 225), cabin: at(0.885, 385), fires: [at(0.5, 300), at(0.415, 445), at(0.585, 445), at(0.5, 520)] }
        : { width, wide, arcade: at(0.165, 225), stage: at(0.835, 215), nap: at(0.17, 460), cabin: at(0.83, 460), fires: [at(0.5, 320), at(0.36, 455), at(0.64, 455), at(0.5, 525)] };
}

export interface Walker extends Spot {
    person: Person;
    target: Spot;
    /** Where they look: -1 left, 1 right */
    facing: number;
    walking: boolean;
    /** Seconds until they go for another stroll */
    rest: number;
    /** 0 to 1 while they appear */
    shown: number;
    seed: number;
    place: Place;
    talking: boolean;
    /** What they just sent you, and how long it shows */
    emote: string;
    emoteLeft: number;
}

const SPEED = 70;
const EMOTE_FOR = 7;

/** Rows in front of a place, so nobody stands inside of anybody */
function slot(center: Spot, index: number, count: number, columns: number, gapX: number, gapY: number, offsetY: number): Spot {
    const row = Math.floor(index / columns);
    const inRow = Math.min(columns, count - row * columns);
    return { x: center.x + (index % columns - (inRow - 1) / 2) * gapX, y: center.y + offsetY + row * gapY };
}

function seat(fire: Spot, index: number, count: number): Spot {
    // Around the fire, with the front left open so the flames can be seen
    const perRing = 8;
    const ring = Math.floor(index / perRing);
    const inRing = Math.min(perRing, count - ring * perRing);
    const side = inRing === 1 ? 0.95 : 0;
    const angle = -Math.PI / 2 + side + (index % perRing - (inRing - 1) / 2) * (inRing === 2 ? 2 : Math.min(1.05, 5 / Math.max(1, inRing)));
    return { x: fire.x + Math.cos(angle) * (96 + ring * 52), y: fire.y + Math.sin(angle) * (50 + ring * 30) };
}

/** A place to stroll to. Away from everything that is in the way */
export function stroll(layout: Layout, random: () => number, others: Spot[] = []): Spot {
    const { width, fires, arcade, stage, nap, cabin } = layout;
    let best: Spot | null = null, bestGap = -1;
    for (let i = 0; i < 40; i++) {
        const spot = { x: width * (0.1 + random() * 0.8), y: 165 + random() * 375 };
        const free = fires.every(f => Math.hypot(f.x - spot.x, (f.y - spot.y) * 1.7) > 160)
            && [arcade, stage, nap, cabin].every(p => Math.hypot(p.x - spot.x, (p.y - spot.y) * 1.5) > 185);
        if (!free) continue;
        // Where there is the most room
        const gap = Math.min(130, ...others.map(o => Math.hypot(o.x - spot.x, (o.y - spot.y) * 1.4)));
        if (gap >= 130) return spot;
        if (gap > bestGap) {
            best = spot;
            bestGap = gap;
        }
    }
    return best ?? { x: width / 2 + (random() - 0.5) * 200, y: 150 };
}

/** Where everybody belongs. People on the plaza choose for themselves */
export function getTargets({ people, fires }: LobbyData, layout: Layout) {
    const targets = new Map<string, Spot>();
    const groups = new Map<string, Person[]>();
    for (const p of people) {
        const key = p.place === "fire" ? `fire${fires.findIndex(f => f.channelId === p.channelId)}` : p.place;
        groups.set(key, [...groups.get(key) ?? [], p]);
    }
    for (const [key, group] of groups) {
        group.forEach((p, i) => {
            const n = group.length;
            if (key.startsWith("fire")) targets.set(p.id, seat(layout.fires[Number(key.slice(4))] ?? layout.fires[0], i, n));
            else if (key === "arcade") targets.set(p.id, slot(layout.arcade, i, n, 4, 76, 46, 44));
            else if (key === "stage") targets.set(p.id, slot(layout.stage, i, n, 4, 76, 46, 52));
            else if (key === "nap") targets.set(p.id, slot(layout.nap, i, n, 3, 96, 44, 22));
            else if (key === "cabin") targets.set(p.id, slot(layout.cabin, i, n, 4, 76, 46, 24));
        });
    }
    return targets;
}

export class World {
    walkers = new Map<string, Walker>();
    data: LobbyData = { people: [], fires: [], away: 0, more: 0 };
    layout = getLayout(2);

    /** Everybody is a bit smaller if it gets full */
    get personScale() {
        return Math.max(0.74, Math.min(1, 1.12 - this.walkers.size * 0.011));
    }

    private spot(id: string) {
        // Only campfires that burn are in the way
        const layout = { ...this.layout, fires: this.layout.fires.slice(0, Math.max(1, this.data.fires.length)) };
        return stroll(layout, this.random, [...this.walkers.values()].filter(w => w.person.id !== id).map(w => w.target));
    }

    constructor(private readonly random: () => number = Math.random) { }

    /** Places move when the window gets wider or narrower, and everybody with them */
    setAspect(aspect: number) {
        const layout = getLayout(aspect);
        const old = this.layout;
        if (layout.width === old.width) return;
        this.layout = layout;
        for (const w of this.walkers.values()) {
            w.x *= layout.width / old.width;
            w.target = { x: w.target.x * layout.width / old.width, y: w.target.y };
        }
        this.update(this.data);
        // A resized window isn't a reason to go for a walk
        this.settle();
    }

    update(data: LobbyData) {
        this.data = data;
        const targets = getTargets(data, this.layout);
        const here = new Set(data.people.map(p => p.id));
        for (const id of this.walkers.keys()) if (!here.has(id)) this.walkers.delete(id);

        for (const person of data.people) {
            const target = targets.get(person.id);
            let walker = this.walkers.get(person.id);
            if (!walker) {
                const start = target ?? this.spot(person.id);
                this.walkers.set(person.id, walker = {
                    person, ...start, target: start, facing: hash(person.id) < 0.5 ? -1 : 1, walking: false,
                    rest: 2 + this.random() * 8, shown: 0, seed: hash(person.id), place: person.place, talking: false, emote: "", emoteLeft: 0
                });
            }
            walker.person = person;
            if (target) walker.target = target;
            // Back from somewhere, so they walk over instead of staying there
            else if (walker.place !== person.place) walker.target = this.spot(person.id);
            walker.place = person.place;
        }
    }

    emote(id: string, emote: string) {
        const walker = this.walkers.get(id);
        if (!walker) return;
        walker.emote = emote;
        walker.emoteLeft = EMOTE_FOR;
    }

    /** @param seconds since the last step */
    step(seconds: number) {
        const dt = Math.min(0.1, Math.max(0, seconds)) || 0;
        for (const w of this.walkers.values()) {
            w.shown = Math.min(1, w.shown + dt * 2.5);
            w.emoteLeft = Math.max(0, w.emoteLeft - dt);
            const dx = w.target.x - w.x, dy = w.target.y - w.y;
            const left = Math.hypot(dx, dy);
            w.walking = left > 2;
            if (w.walking) {
                const go = Math.min(left, SPEED * dt);
                w.x += dx / left * go;
                w.y += dy / left * go;
                if (Math.abs(dx) > 1) w.facing = Math.sign(dx);
            } else if (w.place === "plaza") {
                w.rest -= dt;
                if (w.rest <= 0) {
                    w.rest = 5 + this.random() * 14;
                    w.target = this.spot(w.person.id);
                }
            } else if (w.place === "fire") {
                const fire = this.layout.fires[this.data.fires.findIndex(f => f.channelId === w.person.channelId)];
                if (fire) w.facing = Math.sign(fire.x - w.x) || 1;
            }
        }
    }

    /** Everyone where they belong at once, for when things don't move */
    settle() {
        for (const w of this.walkers.values()) {
            w.x = w.target.x;
            w.y = w.target.y;
            w.shown = 1;
            w.walking = false;
        }
    }

    /** Whoever is at this point, the one in front first */
    personAt(x: number, y: number) {
        const s = this.personScale;
        return [...this.walkers.values()]
            .sort((a, b) => b.y - a.y)
            .find(w => Math.abs(x - w.x) < 28 * s && y > w.y - (w.place === "nap" && !w.walking ? 44 : 86) * s && y < w.y + 10) ?? null;
    }

    fireAt(x: number, y: number) {
        const { fires } = this.layout;
        // The flames, or the name below them
        const i = this.data.fires.findIndex((_, n) => Math.hypot(fires[n].x - x, (fires[n].y - 16 - y) * 1.2) < 42
            || (Math.abs(fires[n].x - x) < 90 && Math.abs(fires[n].y + 30 - y) < 16));
        return i < 0 ? null : this.data.fires[i];
    }
}
