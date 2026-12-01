/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { hash } from "../lobby/hash";

export type Season = "winter" | "spring" | "summer" | "autumn";

export interface Item {
    name: string;
    icon: string;
    /** What the market pays */
    price: number;
    kind: "fish" | "crop" | "find";
}

export interface Fish extends Item {
    /** 0 is common, 3 is legendary */
    rarity: number;
    /** In centimeters */
    size: [min: number, max: number];
    when?: "day" | "night";
    season?: Season;
}

const fish = (name: string, icon: string, price: number, rarity: number, size: [number, number], more: Pick<Fish, "when" | "season"> = {}): Fish => ({ name, icon, price, rarity, size, kind: "fish", ...more });

export const FISH: Record<string, Fish> = {
    boot: fish("Old boot", "🥾", 1, 0, [26, 31]),
    minnow: fish("Minnow", "🐟", 5, 0, [4, 10]),
    perch: fish("Perch", "🐟", 8, 0, [14, 32]),
    carp: fish("Pond carp", "🐟", 10, 0, [24, 60]),
    crab: fish("Shore crab", "🦀", 12, 0, [6, 18]),
    trout: fish("Brook trout", "🐟", 18, 1, [22, 55]),
    sunfish: fish("Sunfish", "🐠", 22, 1, [12, 28], { when: "day" }),
    catfish: fish("Catfish", "🐟", 26, 1, [40, 110], { when: "night" }),
    shrimp: fish("River shrimp", "🦐", 20, 1, [4, 12]),
    puffer: fish("Puffer", "🐡", 48, 2, [10, 30]),
    squid: fish("Night squid", "🦑", 60, 2, [20, 70], { when: "night" }),
    icefish: fish("Frostfin", "🐟", 55, 2, [18, 46], { season: "winter" }),
    petalfish: fish("Petalfin", "🐠", 55, 2, [14, 36], { season: "spring" }),
    emberfish: fish("Emberfin", "🐠", 55, 2, [16, 40], { season: "autumn" }),
    coralfish: fish("Coralfin", "🐠", 55, 2, [12, 34], { season: "summer" }),
    turtle: fish("Old turtle", "🐢", 140, 3, [40, 90]),
    goldcarp: fish("Golden carp", "🐠", 180, 3, [50, 95], { when: "day" }),
    starray: fish("Star ray", "🌟", 220, 3, [70, 160], { when: "night" })
};

export interface Crop extends Item {
    minutes: number;
    seed: number;
    level: number;
    color: string;
}

const crop = (name: string, icon: string, seed: number, price: number, minutes: number, level: number, color: string): Crop => ({ name, icon, seed, price, minutes, level, color, kind: "crop" });

export const CROPS: Record<string, Crop> = {
    radish: crop("Radish", "🌱", 4, 8, 3, 1, "#e64a7b"),
    carrot: crop("Carrot", "🥕", 8, 18, 15, 1, "#ff8a3d"),
    tulip: crop("Tulip", "🌷", 14, 36, 45, 2, "#ff6fa8"),
    berry: crop("Strawberry", "🍓", 22, 66, 120, 3, "#ff3b4e"),
    pumpkin: crop("Pumpkin", "🎃", 40, 140, 360, 4, "#ff9a2e"),
    moonflower: crop("Moonflower", "🌼", 80, 300, 720, 6, "#b9a5ff")
};

const find = (name: string, icon: string, price: number): Item => ({ name, icon, price, kind: "find" });

export const FINDS: Record<string, Item> = {
    mushroom: find("Mushroom", "🍄", 9),
    shell: find("Shell", "🐚", 8),
    flower: find("Wildflower", "🌸", 7),
    acorn: find("Acorn", "🌰", 6),
    feather: find("Feather", "🪶", 10),
    gem: find("Gem", "💎", 45)
};

export const ITEMS: Record<string, Item> = { ...FISH, ...CROPS, ...FINDS };

export const RARITIES = ["Common", "Uncommon", "Rare", "Legendary"];

export interface Upgrade {
    name: string;
    detail: string;
    icon: string;
    prices: number[];
    level: number;
}

export const UPGRADES: Record<"rod" | "boots" | "can", Upgrade> = {
    rod: { name: "Fishing rod", detail: "Rarer fish, and more time to react", icon: "🎣", prices: [150, 600, 1800], level: 1 },
    boots: { name: "Boots", detail: "Walk faster", icon: "👟", prices: [200, 700], level: 1 },
    can: { name: "Watering can", detail: "Watering saves more time", icon: "🚿", prices: [120, 500], level: 2 }
};

export function getSeason(date: Date): Season {
    const m = date.getMonth();
    return m === 11 || m < 2 ? "winter" : m < 5 ? "spring" : m < 8 ? "summer" : "autumn";
}

export const isNight = (date: Date) => date.getHours() < 7 || date.getHours() >= 20;

export interface FishingLuck {
    rod: number;
    lucky: boolean;
    date: Date;
}

const WEIGHTS = [60, 28, 10, 1.5];

export function getFishWeights({ rod, lucky, date }: FishingLuck) {
    const season = getSeason(date), when = isNight(date) ? "night" : "day";
    const all = Object.entries(FISH).filter(([, f]) => (!f.when || f.when === when) && (!f.season || f.season === season));
    return all.map(([id, f]): [string, number] => {
        const alike = all.filter(([, o]) => o.rarity === f.rarity).length;
        const better = f.rarity === 0 ? 1 : 1 + rod * 0.35 * f.rarity * (lucky ? 1.6 : 1) + (lucky ? 0.5 : 0);
        return [id, WEIGHTS[f.rarity] * better / alike * (id === "boot" ? Math.max(0.2, 1 - rod * 0.3) : 1)];
    });
}

export function pickFish(random: () => number, luck: FishingLuck) {
    const weights = getFishWeights(luck);
    let at = random() * weights.reduce((s, [, w]) => s + w, 0);
    const id = weights.find(([, w]) => (at -= w) < 0)?.[0] ?? "minnow";
    const [min, max] = FISH[id].size;
    // Big ones are rare
    return { id, size: Math.round((min + (max - min) * random() ** 1.8) * 10) / 10 };
}

/** Experience in total that a level starts at */
export const getLevelStart = (level: number) => 20 * (level - 1) * (level + 2);
export function getLevel(xp: number) {
    let level = 1;
    while (level < 99 && xp >= getLevelStart(level + 1)) level++;
    return level;
}

export type Count = "fish" | "rare" | "harvest" | "finds" | "greet" | "visit" | "stars" | "earn" | "water";

export interface Quest {
    id: string;
    text: string;
    count: Count;
    need: number;
    coins: number;
    xp: number;
}

const POOL: [Count, number[], (n: number) => string, coins: number][] = [
    ["fish", [3, 4, 5, 6], n => `Catch ${n} fish`, 11],
    ["rare", [1], () => "Catch something rare", 60],
    ["harvest", [2, 3, 4], n => `Harvest ${n} plants`, 14],
    ["finds", [4, 5, 6, 8], n => `Find ${n} things on the ground`, 7],
    ["greet", [2, 3], n => `Greet ${n} people`, 14],
    ["visit", [1, 2], n => n === 1 ? "Visit a house" : `Visit ${n} houses`, 20],
    ["stars", [15, 20, 25], n => `Catch ${n} stars in one game at the arcade`, 2.4],
    ["earn", [60, 100, 150], n => `Earn ${n} coins at the market`, 0.45],
    ["water", [3, 4], n => `Water ${n} plants`, 9]
];

/** The same three for the whole day */
export function getQuests(day: string, hasHouses: boolean): Quest[] {
    const pool = POOL.filter(([count]) => hasHouses || count !== "visit")
        .map(p => ({ p, at: hash(`${day} ${p[0]}`) }))
        .sort((a, b) => a.at - b.at)
        .slice(0, 3);
    return pool.map(({ p: [count, needs, text, coins] }) => {
        const need = needs[Math.floor(hash(`${day} ${count} need`) * needs.length) % needs.length];
        return { id: count, text: text(need), count, need, coins: Math.round(20 + need * coins), xp: Math.round(15 + need * coins * 0.4) };
    });
}
