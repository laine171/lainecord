/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { hash } from "../lobby/hash";
import type { Place } from "../lobby/people";
import { FINDS, FISH, ITEMS, RARITIES } from "./data";
import { ARCADE, BOARD, canFish, Find, FIRE, getFinds, getFree, getWater, HOME, HOUSES, LINKS, MARKET, move, NODES, PETS, PLAZA, PLOT_SPOTS, Point } from "./map";
import { catchFish, checkDay, getDate, getGrowth, greet, harvest, pickUp, Save, visit, water, wish } from "./save";

export type Emote = "wave" | "dance" | "heart" | "sit";

/** Anybody who can be seen. Kept small, so it could come from somewhere else one day */
export interface Actor extends Point {
    id: string;
    name: string;
    facing: number;
    walking: boolean;
    emote: Emote | null;
    asleep: boolean;
    talking: boolean;
    /** What they say, and until when */
    say: string | null;
    sayUntil: number;
}

export interface Friend {
    id: string;
    name: string;
    place: Place;
    doing: string;
}

export interface House {
    id: string;
    name: string;
    slot: number;
    hasRoom: boolean;
}

interface Walker extends Actor {
    place: Place | "shop";
    doing: string;
    node: number;
    /** A step to the side, so that nobody walks through each other */
    off: Point;
    waitUntil: number;
}

export type Fishing =
    | { phase: "wait"; at: Point; biteAt: number; }
    | { phase: "bite"; at: Point; until: number; }
    | { phase: "show"; at: Point; until: number; icon: string; text: string; };

export type Panel = "market" | "board" | "bag" | "pets" | "arcade" | "help" | { plot: number; };

export interface Thing extends Point {
    id: string;
    kind: "home" | "house" | "market" | "board" | "pets" | "arcade" | "fountain" | "plot" | "find" | "person" | "water";
    r: number;
    label: string;
}

export interface Toast {
    id: number;
    icon: string;
    text: string;
    until: number;
}

export const SPEED = [175, 215, 255];
const RUN = 1.45;
const BITE_TIME = [900, 1150, 1400, 1700];

/** The people who are always here */
export const TOWNSFOLK = [
    { id: "town-mabel", name: "Mabel", x: MARKET.x + 4, y: MARKET.y - 14, lines: ["Fresh from the garden?", "I buy anything you can carry.", "Moonflowers sell best, if you are patient."] },
    { id: "town-otto", name: "Otto", x: BOARD.x + 66, y: BOARD.y + 14, lines: ["Three new jobs on the board, every day.", "The forest is full of mushrooms.", "Night squid only bite after dark."] },
    { id: "town-pim", name: "Pim", x: PETS.x + 92, y: PETS.y + 16, lines: ["Pets love fish. Boots, not so much.", "A happy pet finds things for you.", "Isn't it the sweetest?"] }
];

const base = (id: string, name: string, p: Point): Actor => ({ id, name, x: p.x, y: p.y, facing: 1, walking: false, emote: null, asleep: false, talking: false, say: null, sayUntil: 0 });

export class Game {
    readonly me: Actor;
    folk: Walker[] = [];
    houses: House[] = [];
    fishing: Fishing | null = null;
    panel: Panel | null = null;
    /** Inside of somebody's house */
    inside: House | "home" | null = null;
    toasts: Toast[] = [];
    /** What is being walked to with the mouse */
    target: Point & { thing?: string; } | null = null;
    /** Held down, from -1 to 1 */
    input = { x: 0, y: 0, run: false };
    hasPet = false;
    finds: Find[] = [];
    /** Little things that float up, like coins */
    floats: { x: number; y: number; text: string; at: number; }[] = [];

    private listeners = new Set<() => void>();
    private nextToast = 1;
    private stuck = 0;
    private findRound = -1;
    private emoteUntil = 0;

    constructor(readonly save: Save, private now: () => number = Date.now, private random: () => number = Math.random) {
        this.me = base("me", "You", getFree({ x: save.x, y: save.y }));
        checkDay(save, now());
        for (const f of TOWNSFOLK) this.folk.push({ ...base(f.id, f.name, f), place: "shop", doing: "", node: 0, off: { x: 0, y: 0 }, waitUntil: 0 });
        this.refreshFinds();
    }

    onChange(f: () => void) {
        this.listeners.add(f);
        return () => void this.listeners.delete(f);
    }

    changed() {
        this.save.x = Math.round(this.me.x);
        this.save.y = Math.round(this.me.y);
        this.listeners.forEach(f => f());
    }

    toast(icon: string, text: string, ms = 3200) {
        this.toasts = [...this.toasts.slice(-3), { id: this.nextToast++, icon, text, until: this.now() + ms }];
        this.changed();
    }

    levelUp(level: number | null) {
        if (!level) return;
        this.toast("⭐", `Level ${level}`, 4500);
        this.float(this.me, "Level up!");
    }

    float(at: Point, text: string) {
        this.floats = [...this.floats.slice(-8), { x: at.x, y: at.y - 150, text, at: this.now() }];
    }

    private refreshFinds() {
        const round = Math.floor(this.now() / (20 * 60_000));
        if (round === this.findRound) return;
        this.findRound = round;
        this.finds = getFinds(this.now());
    }

    /** Called again whenever something about the friends changes */
    setFriends(friends: Friend[], houses: House[]) {
        const old = new Map(this.folk.map(f => [f.id, f]));
        const shops = this.folk.filter(f => f.place === "shop");
        const perPlace = new Map<Place, number>();
        const out: Walker[] = [];
        for (const f of friends) {
            // They are at home and don't want to be disturbed
            if (f.place === "cabin") continue;
            const n = perPlace.get(f.place) ?? 0;
            perPlace.set(f.place, n + 1);
            const before = old.get(f.id);
            const node = before?.node ?? Math.floor(hash(`${f.id} node`) * NODES.length);
            const off = { x: (hash(`${f.id} ox`) - 0.5) * 26, y: (hash(`${f.id} oy`) - 0.5) * 18 };
            const w: Walker = before ?? { ...base(f.id, f.name, { x: NODES[node].x + off.x, y: NODES[node].y + off.y }), place: f.place, doing: f.doing, node, off, waitUntil: 0 };
            w.name = f.name;
            w.doing = f.doing;
            if (!before || before.place !== f.place || f.place !== "plaza") {
                const spot = this.getSpot(f, n, houses);
                if (spot) Object.assign(w, { x: spot.x, y: spot.y });
                else if (before && before.place !== "plaza") Object.assign(w, { x: NODES[node].x + off.x, y: NODES[node].y + off.y });
            }
            w.place = f.place;
            w.asleep = f.place === "nap";
            w.emote = f.place === "stage" ? "dance" : f.place === "fire" ? "sit" : null;
            w.talking = f.place === "fire";
            if (f.place !== "plaza") w.walking = false;
            w.facing = f.place === "fire" ? w.x < FIRE.x ? 1 : -1 : w.facing;
            out.push(w);
        }
        this.folk = [...shops, ...out];
        this.houses = houses;
        const { inside } = this;
        if (inside && inside !== "home" && !houses.some(h => h.id === inside.id)) this.inside = null;
        this.changed();
    }

    /** Where somebody is who doesn't walk around */
    private getSpot({ id, place }: Friend, n: number, houses: House[]): Point | null {
        if (place === "fire") {
            const a = n * 2.4 + 0.4;
            return { x: FIRE.x + Math.cos(a) * 84, y: FIRE.y + Math.sin(a) * 44 };
        }
        if (place === "arcade") return getFree({ x: ARCADE.x - 70 + n % 4 * 48, y: ARCADE.y + 34 + Math.floor(n / 4) * 30 });
        if (place === "stage") {
            const a = 0.5 + n * 0.75;
            return { x: PLAZA.x + Math.cos(a) * 150, y: PLAZA.y + Math.sin(a) * 96 };
        }
        if (place === "nap") {
            const house = houses.find(h => h.id === id);
            if (house) return getFree({ x: HOUSES[house.slot].x + 62, y: HOUSES[house.slot].y + 26 });
            return getFree({ x: PETS.x - 130 - n % 3 * 62, y: PETS.y + 150 + Math.floor(n / 3) * 44 });
        }
        return null;
    }

    getThings(): Thing[] {
        const now = this.now(), { save } = this;
        const day = checkDay(save, now);
        const things: Thing[] = [
            { id: "home", kind: "home", x: HOME.x, y: HOME.y + 18, r: 46, label: "Go home" },
            { id: "market", kind: "market", x: MARKET.x, y: MARKET.y + 18, r: 70, label: "Market" },
            { id: "board", kind: "board", x: BOARD.x, y: BOARD.y + 14, r: 46, label: "Jobs of today" },
            { id: "pets", kind: "pets", x: PETS.x, y: PETS.y + 16, r: 62, label: "Feed your pet" },
            { id: "arcade", kind: "arcade", x: ARCADE.x, y: ARCADE.y + 18, r: 56, label: "Play at the arcade" },
            { id: "fountain", kind: "fountain", x: PLAZA.x, y: PLAZA.y + 44, r: 64, label: day.wished ? "Make a wish for 10 coins" : "Make a wish" }
        ];
        for (const h of this.houses) things.push({ id: `house ${h.id}`, kind: "house", x: HOUSES[h.slot].x, y: HOUSES[h.slot].y + 18, r: 44, label: h.hasRoom ? `Visit ${h.name}` : `Knock at ${h.name}'s` });
        PLOT_SPOTS.forEach((p, i) => {
            const plot = save.plots[i];
            const label = !plot ? "Plant something" : now >= plot.ready ? `Harvest the ${ITEMS[plot.crop].name.toLowerCase()}` : plot.watered ? "Growing" : "Water";
            things.push({ id: `plot ${i}`, kind: "plot", x: p.x, y: p.y, r: 40, label });
        });
        for (const f of this.finds) if (!save.found.includes(f.key)) things.push({ id: f.key, kind: "find", x: f.x, y: f.y, r: 40, label: `Pick up the ${FINDS[f.id].name.toLowerCase()}` });
        for (const f of this.folk) things.push({ id: f.id, kind: "person", x: f.x, y: f.y, r: 56, label: f.place === "shop" ? `Talk to ${f.name}` : `Wave at ${f.name}` });
        if (canFish(this.me)) things.push({ id: "water", kind: "water", x: this.me.x, y: this.me.y + 30, r: 60, label: "Fish" });
        return things;
    }

    /** The closest thing that can be used from here */
    getNear(): Thing | null {
        if (this.inside || this.fishing || this.panel) return null;
        let best: Thing | null = null, bestScore = 1;
        for (const t of this.getThings()) {
            const score = Math.hypot(t.x - this.me.x, (t.y - this.me.y) * 1.2) / t.r + (t.kind === "person" ? 0.15 : 0);
            if (score < bestScore) {
                best = t;
                bestScore = score;
            }
        }
        return best;
    }

    /** What was clicked. People and things stand taller than where their feet are */
    getAt(p: Point): Thing | null {
        const height: Partial<Record<Thing["kind"], [w: number, h: number]>> = { home: [105, 190], house: [90, 160], market: [90, 130], arcade: [115, 190], pets: [68, 110], board: [44, 80], fountain: [80, 110], person: [28, 110], plot: [38, 36], find: [26, 34] };
        return this.getThings()
            .filter(t => {
                const [w, h] = height[t.kind] ?? [0, 0];
                return Math.abs(p.x - t.x) < w && p.y < t.y + 26 && p.y > t.y - h;
            })
            .sort((a, b) => b.y - a.y)[0] ?? null;
    }

    walkTo(p: Point, thing?: Thing) {
        if (this.inside || this.panel) return;
        if (this.fishing) this.fishing = null;
        this.target = { x: p.x, y: p.y, thing: thing?.id };
        this.stuck = 0;
        if (thing) Object.assign(this.target, { x: thing.x, y: thing.y });
    }

    interact(thing = this.getNear()) {
        if (this.fishing) return this.reel();
        if (!thing) return;
        const now = this.now(), { save } = this;
        this.target = null;
        switch (thing.kind) {
            case "home":
                this.inside = "home";
                break;
            case "house": {
                const house = this.houses.find(h => `house ${h.id}` === thing.id);
                if (!house) return;
                if (!house.hasRoom) return this.toast("🚪", `${house.name} hasn't shared a room with you yet`);
                this.inside = house;
                visit(save, house.id, now);
                break;
            }
            case "market": case "board": case "pets": case "arcade":
                this.panel = thing.kind;
                break;
            case "fountain": {
                const w = wish(save, now);
                if (!w) return this.toast("🪙", "You need 10 coins for another wish");
                this.float(PLAZA, "✨");
                this.toast("⛲", w.free ? "You found 15 coins, and feel lucky for 10 minutes" : "You feel lucky for 10 minutes");
                break;
            }
            case "plot": return this.usePlot(Number(thing.id.slice(5)));
            case "find": {
                const f = this.finds.find(x => x.key === thing.id);
                const got = f && pickUp(save, f.key, f.id, now, this.hasPet, this.random);
                if (!f || !got) return;
                this.float(f, `${ITEMS[f.id].icon} +${got.amount}`);
                this.toast(ITEMS[f.id].icon, got.amount > 1 ? `${ITEMS[f.id].name}, and your pet found another one` : ITEMS[f.id].name, 2200);
                this.levelUp(got.level);
                break;
            }
            case "person": return this.greet(thing.id);
            case "water":
                this.me.emote = null;
                this.me.facing = getWater(this.me).x < this.me.x ? -1 : 1;
                this.fishing = { phase: "wait", at: getWater(this.me), biteAt: now + 1800 + this.random() * 5200 };
        }
        this.changed();
    }

    private usePlot(i: number) {
        const now = this.now(), plot = this.save.plots[i];
        if (!plot) this.panel = { plot: i };
        else if (now >= plot.ready) {
            const got = harvest(this.save, i, now);
            if (got) {
                this.float(PLOT_SPOTS[i], `${ITEMS[got.id].icon} +1`);
                this.toast(ITEMS[got.id].icon, `Harvested a ${ITEMS[got.id].name.toLowerCase()}`);
                this.levelUp(got.level);
            }
        } else if (water(this.save, i, now)) this.float(PLOT_SPOTS[i], "💧");
        else this.toast("🌱", `${Math.round(getGrowth(plot, now) * 100)}% grown, ${formatLeft(plot.ready - now)} left`);
        this.changed();
    }

    private greet(id: string) {
        const now = this.now(), f = this.folk.find(x => x.id === id);
        if (!f) return;
        this.me.facing = f.x < this.me.x ? -1 : 1;
        this.doEmote("wave", 1400);
        const folk = TOWNSFOLK.find(t => t.id === id);
        if (folk) this.talk(f, folk.lines[Math.floor(this.random() * folk.lines.length)]);
        else if (f.asleep) this.talk(f, "Zzz");
        else {
            // Only what Discord shows about them anyway. They don't notice any of this
            this.talk(f, f.doing && f.doing !== "Online" ? f.doing : "👋");
            f.facing = this.me.x < f.x ? -1 : 1;
        }
        const got = greet(this.save, id, now);
        if (got) {
            this.float(f, `+${got.coins} 🪙`);
            this.levelUp(got.level);
        }
        this.changed();
    }

    private talk(f: Actor, text: string) {
        f.say = text;
        f.sayUntil = this.now() + 4200;
    }

    private reel() {
        const now = this.now(), f = this.fishing;
        if (!f) return;
        if (f.phase === "show") this.fishing = null;
        else if (f.phase === "wait") {
            this.fishing = null;
            this.toast("🎣", "Too early", 1600);
        } else {
            const got = catchFish(this.save, this.random, now);
            const { name, icon, rarity } = FISH[got.id];
            this.fishing = { phase: "show", at: f.at, until: now + 2600, icon, text: `${name}, ${got.size} cm${got.isNew ? ". New!" : got.record ? ". New record!" : ""}` };
            if (rarity >= 2) this.toast(icon, `${RARITIES[rarity]}: ${name}`, 4000);
            this.levelUp(got.level);
        }
        this.changed();
    }

    doEmote(emote: Emote, ms = 2600) {
        if (this.fishing || this.panel) return;
        this.me.emote = emote;
        this.emoteUntil = emote === "sit" ? Infinity : this.now() + ms;
        if (emote === "heart") this.float(this.me, "💖");
    }

    /** Closes whatever is on top. False if there was nothing */
    back() {
        if (this.panel) this.panel = null;
        else if (this.fishing) this.fishing = null;
        else if (this.inside) {
            const at = this.inside === "home" ? HOME : HOUSES[this.inside.slot];
            this.inside = null;
            Object.assign(this.me, { x: at.x, y: at.y + 34 });
        } else return false;
        this.changed();
        return true;
    }

    update(dt: number) {
        const now = this.now(), { me } = this;
        dt = dt > 0 ? Math.min(0.1, dt) : 0;
        if (this.toasts.some(t => t.until < now)) {
            this.toasts = this.toasts.filter(t => t.until >= now);
            this.changed();
        }
        if (this.floats.length) this.floats = this.floats.filter(f => now - f.at < 1600);
        if (this.save.day.date !== getDate(now)) {
            checkDay(this.save, now);
            this.toast("📜", "A new day, with new jobs");
        }
        this.refreshFinds();
        this.updateFishing(now);

        if (me.emote && now > this.emoteUntil) me.emote = null;
        let { x: dx, y: dy } = this.input;
        if (this.inside || this.panel) {
            me.walking = false;
            return this.updateFolk(dt, now);
        }
        if (dx || dy) {
            this.target = null;
            if (this.fishing) this.fishing = null;
        } else if (this.target) {
            const { x, y, thing } = this.target;
            const near = thing && this.getNear();
            if (near && near.id === thing) {
                me.walking = false;
                this.interact(near);
                return this.updateFolk(dt, now);
            }
            dx = x - me.x;
            dy = y - me.y;
            if (Math.hypot(dx, dy) < 5) {
                this.target = null;
                dx = dy = 0;
            }
        }
        const length = Math.hypot(dx, dy);
        me.walking = length > 0;
        if (length) {
            me.emote = null;
            const step = Math.min(this.target ? length : Infinity, SPEED[this.save.boots] * (this.input.run || this.target && length > 300 ? RUN : 1) * dt);
            const to = move(me, dx / length * step, dy / length * step);
            const went = Math.hypot(to.x - me.x, to.y - me.y);
            if (Math.abs(dx) > 0.2 * length) me.facing = dx < 0 ? -1 : 1;
            me.x = to.x;
            me.y = to.y;
            // Something is in the way
            this.stuck = went < step * 0.25 ? this.stuck + dt : 0;
            if (this.target && this.stuck > 0.35) this.target = null;
            if (went < 0.05) me.walking = false;
        }
        this.updateFolk(dt, now);
    }

    private updateFishing(now: number) {
        const f = this.fishing;
        if (!f) return;
        if (f.phase === "wait" && now >= f.biteAt) this.fishing = { phase: "bite", at: f.at, until: now + BITE_TIME[this.save.rod] };
        else if (f.phase === "bite" && now >= f.until) {
            this.fishing = null;
            this.toast("💨", "It got away", 2000);
        } else if (f.phase === "show" && now >= f.until) this.fishing = null;
        else return;
        this.changed();
    }

    private updateFolk(dt: number, now: number) {
        for (const f of this.folk) {
            if (f.say && now > f.sayUntil) f.say = null;
            if (f.place !== "plaza") continue;
            if (f.say || now < f.waitUntil) {
                f.walking = false;
                continue;
            }
            const to = { x: NODES[f.node].x + f.off.x, y: NODES[f.node].y + f.off.y };
            const dx = to.x - f.x, dy = to.y - f.y, left = Math.hypot(dx, dy);
            const step = Math.min(left, 72 * dt);
            if (left < 3) {
                const links = LINKS[f.node];
                f.node = links[Math.floor(this.random() * links.length) % links.length];
                f.waitUntil = this.random() < 0.45 ? now + 1500 + this.random() * 5000 : 0;
                continue;
            }
            f.walking = true;
            if (Math.abs(dx) > 2) f.facing = dx < 0 ? -1 : 1;
            // Around the fountain instead of through it
            const next = { x: f.x + dx / left * step, y: f.y + dy / left * step };
            const around = ((next.x - PLAZA.x) / 112) ** 2 + ((next.y - PLAZA.y) / 72) ** 2;
            if (around < 1) {
                const a = Math.atan2((next.y - PLAZA.y) / 72, (next.x - PLAZA.x) / 112) + 0.02;
                next.x = PLAZA.x + Math.cos(a) * 112;
                next.y = PLAZA.y + Math.sin(a) * 72;
                // The middle itself can't be reached
                if (Math.hypot(to.x - PLAZA.x, to.y - PLAZA.y) < 60) {
                    const links = LINKS[f.node];
                    f.node = links[Math.floor(this.random() * links.length) % links.length];
                }
            }
            f.x = next.x;
            f.y = next.y;
        }
    }

}

export function formatLeft(ms: number) {
    const minutes = Math.max(1, Math.ceil(ms / 60_000));
    if (minutes < 60) return `${minutes} min`;
    const h = Math.floor(minutes / 60), m = minutes % 60;
    return m ? `${h} h ${m} min` : `${h} h`;
}
