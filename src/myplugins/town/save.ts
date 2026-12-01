/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Count, CROPS, FISH, getLevel, getQuests, ITEMS, pickFish, UPGRADES } from "./data";

/*
 * Everything that happens in town, without anything to see. Nothing in here knows about Discord,
 * and all of it only changes the save it is given.
 */

export interface Plot {
    crop: string;
    /** When it can be harvested */
    ready: number;
    planted: number;
    watered: boolean;
}

export interface Day {
    date: string;
    counts: Partial<Record<Count, number>>;
    claimed: string[];
    greeted: string[];
    visited: string[];
    plays: number;
    wished: boolean;
}

export interface Save {
    coins: number;
    xp: number;
    items: Record<string, number>;
    /** How often, and how big the biggest one was */
    fish: Record<string, { n: number; best: number; }>;
    plots: (Plot | null)[];
    rod: number;
    boots: number;
    can: number;
    roof: number;
    petXp: number;
    luckyUntil: number;
    best: number;
    /** What was picked up from the ground, until new things appear */
    found: string[];
    day: Day;
    x: number;
    y: number;
    greetedBefore: boolean;
}

export const PLOTS = 6;
export const PLAYS = 5;
const MAX = 1e9;

export const getDate = (now: number) => {
    const d = new Date(now);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

const newDay = (date: string): Day => ({ date, counts: {}, claimed: [], greeted: [], visited: [], plays: 0, wished: false });

export const newSave = (): Save => ({
    coins: 30, xp: 0, items: {}, fish: {}, plots: Array(PLOTS).fill(null), rod: 0, boots: 0, can: 0, roof: 16,
    petXp: 0, luckyUntil: 0, best: 0, found: [], day: newDay(""), x: 1200, y: 560, greetedBefore: false
});

const num = (v: unknown, max = MAX, fallback = 0) => typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, v)) : fallback;
const whole = (v: unknown, max = MAX, fallback = 0) => Math.floor(num(v, max, fallback));
const texts = (v: unknown, max: number) => Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length < 60).slice(-max) : [];
const obj = (v: unknown): Record<string, any> => typeof v === "object" && v !== null && !Array.isArray(v) ? v as any : {};

/** Saves can come from a backup, so nothing in there is trusted */
export function parseSave(text: string): Save {
    const save = newSave();
    let raw: Record<string, any>;
    try {
        raw = obj(JSON.parse(text));
    } catch {
        return save;
    }
    save.coins = whole(raw.coins, MAX, save.coins);
    save.xp = whole(raw.xp);
    const items = obj(raw.items), caught = obj(raw.fish), day = obj(raw.day), counts = obj(day.counts);
    for (const id of Object.keys(ITEMS)) if (whole(items[id], 99999)) save.items[id] = whole(items[id], 99999);
    for (const id of Object.keys(FISH)) {
        const f = obj(Object.hasOwn(caught, id) ? caught[id] : null);
        if (whole(f.n)) save.fish[id] = { n: whole(f.n), best: num(f.best, 9999) };
    }
    if (Array.isArray(raw.plots)) save.plots = save.plots.map((_, i) => {
        const p = obj(raw.plots[i]);
        return typeof p.crop === "string" && Object.hasOwn(CROPS, p.crop) ? { crop: p.crop, ready: num(p.ready, 1e14), planted: num(p.planted, 1e14), watered: p.watered === true } : null;
    });
    for (const id of ["rod", "boots", "can"] as const) save[id] = whole(raw[id], UPGRADES[id].prices.length);
    save.roof = whole(raw.roof, 17, save.roof);
    save.petXp = whole(raw.petXp);
    save.luckyUntil = num(raw.luckyUntil, 1e14);
    save.best = whole(raw.best, 9999);
    save.found = texts(raw.found, 40);
    save.x = num(raw.x, 9999, save.x);
    save.y = num(raw.y, 9999, save.y);
    save.greetedBefore = raw.greetedBefore === true;
    save.day = newDay(typeof day.date === "string" ? day.date.slice(0, 10) : "");
    for (const id of ["fish", "rare", "harvest", "finds", "greet", "visit", "stars", "earn", "water"] as const) if (whole(counts[id])) save.day.counts[id] = whole(counts[id]);
    save.day.claimed = texts(day.claimed, 20);
    save.day.greeted = texts(day.greeted, 200);
    save.day.visited = texts(day.visited, 200);
    save.day.plays = whole(day.plays, 999);
    save.day.wished = day.wished === true;
    return save;
}

/** Call before anything that counts for a day */
export function checkDay(save: Save, now: number) {
    const date = getDate(now);
    if (save.day.date !== date) save.day = newDay(date);
    return save.day;
}

export function addCount(save: Save, count: Count, now: number, amount = 1, most = false) {
    const { counts } = checkDay(save, now);
    counts[count] = most ? Math.max(counts[count] ?? 0, amount) : (counts[count] ?? 0) + amount;
}

/** Returns the new level, if there is one */
export function addXp(save: Save, amount: number) {
    const before = getLevel(save.xp);
    save.xp = Math.min(MAX, save.xp + Math.round(amount));
    const after = getLevel(save.xp);
    return after > before ? after : null;
}

export const addItem = (save: Save, id: string, amount = 1) => {
    const now = Math.max(0, Math.min(99999, (save.items[id] ?? 0) + amount));
    if (now) save.items[id] = now;
    else delete save.items[id];
};

export function catchFish(save: Save, random: () => number, now: number) {
    const { id, size } = pickFish(random, { rod: save.rod, lucky: now < save.luckyUntil, date: new Date(now) });
    const { rarity, price } = FISH[id];
    const old = save.fish[id];
    const record = !old || size > old.best;
    save.fish[id] = { n: (old?.n ?? 0) + 1, best: Math.max(size, old?.best ?? 0) };
    addItem(save, id);
    addCount(save, "fish", now);
    if (rarity >= 2) addCount(save, "rare", now);
    return { id, size, record, isNew: !old, level: addXp(save, 4 + price * 0.25) };
}

export function plant(save: Save, plot: number, crop: string, now: number) {
    const c = Object.hasOwn(CROPS, crop) ? CROPS[crop] : null;
    if (!c || save.plots[plot] !== null || save.coins < c.seed || getLevel(save.xp) < c.level) return false;
    save.coins -= c.seed;
    save.plots[plot] = { crop, planted: now, ready: now + c.minutes * 60_000, watered: false };
    return true;
}

export const WATER = [0.25, 0.4, 0.55];

export function water(save: Save, plot: number, now: number) {
    const p = save.plots[plot];
    if (!p || p.watered || now >= p.ready) return false;
    p.watered = true;
    p.ready = now + (p.ready - now) * (1 - WATER[save.can]);
    addCount(save, "water", now);
    addXp(save, 1);
    return true;
}

export function harvest(save: Save, plot: number, now: number) {
    const p = save.plots[plot];
    if (!p || now < p.ready) return null;
    save.plots[plot] = null;
    addItem(save, p.crop);
    addCount(save, "harvest", now);
    return { id: p.crop, level: addXp(save, 3 + CROPS[p.crop].price * 0.3) };
}

/** From 0 to 1 */
export const getGrowth = (p: Plot, now: number) => now >= p.ready ? 1 : Math.max(0, Math.min(0.99, (now - p.planted) / Math.max(1, p.ready - p.planted)));

export const getPetLevel = (save: Save) => Math.min(10, 1 + Math.floor(Math.sqrt(save.petXp / 30)));

export function pickUp(save: Save, key: string, id: string, now: number, hasPet: boolean, random: () => number) {
    if (save.found.includes(key)) return null;
    save.found = [...save.found, key].slice(-40);
    // A pet helps to look
    const amount = hasPet && random() < getPetLevel(save) * 0.06 ? 2 : 1;
    addItem(save, id, amount);
    addCount(save, "finds", now);
    return { amount, level: addXp(save, 3) };
}

export function sell(save: Save, id: string, amount: number, now: number) {
    const n = Math.min(save.items[id] ?? 0, Math.max(0, Math.floor(amount)));
    if (!n) return 0;
    const coins = ITEMS[id].price * n;
    addItem(save, id, -n);
    save.coins = Math.min(MAX, save.coins + coins);
    addCount(save, "earn", now, coins);
    return coins;
}

export function buyUpgrade(save: Save, id: keyof typeof UPGRADES) {
    const u = UPGRADES[id], price = u.prices[save[id]];
    if (price === undefined || save.coins < price || getLevel(save.xp) < u.level) return false;
    save.coins -= price;
    save[id]++;
    return true;
}

export const ROOF_PRICE = 50;

export function paintRoof(save: Save, color: number) {
    if (color === save.roof || save.coins < ROOF_PRICE) return false;
    save.coins -= ROOF_PRICE;
    save.roof = color;
    return true;
}

/** Everyone counts once a day */
export function greet(save: Save, who: string, now: number) {
    const day = checkDay(save, now);
    if (day.greeted.includes(who) || day.greeted.length >= 200) return null;
    day.greeted.push(who);
    save.coins += 3;
    addCount(save, "greet", now);
    return { coins: 3, level: addXp(save, 4) };
}

export function visit(save: Save, house: string, now: number) {
    const day = checkDay(save, now);
    if (day.visited.includes(house) || day.visited.length >= 200) return;
    day.visited.push(house);
    addCount(save, "visit", now);
    addXp(save, 5);
}

export const WISH = 10;
const LUCK = 10 * 60_000;

/** The first one of a day is free */
export function wish(save: Save, now: number) {
    const day = checkDay(save, now);
    if (day.wished && save.coins < WISH) return null;
    const free = !day.wished;
    if (!free) save.coins -= WISH;
    day.wished = true;
    save.luckyUntil = now + LUCK;
    if (free) save.coins += 15;
    return { free };
}

export function finishArcade(save: Save, stars: number, now: number) {
    const day = checkDay(save, now);
    const score = whole(stars, 999);
    const record = score > save.best;
    save.best = Math.max(save.best, score);
    addCount(save, "stars", now, score, true);
    const coins = day.plays < PLAYS ? Math.floor(score * 0.6) : 0;
    day.plays++;
    save.coins += coins;
    return { coins, record, level: addXp(save, coins * 0.5) };
}

export function feedPet(save: Save, id: string) {
    if (!save.items[id] || ITEMS[id].kind !== "fish" || id === "boot") return false;
    addItem(save, id, -1);
    const before = getPetLevel(save);
    save.petXp = Math.min(MAX, save.petXp + Math.max(2, Math.round(ITEMS[id].price * 0.6)));
    return { level: getPetLevel(save) > before ? getPetLevel(save) : null };
}

/** How many are finished, but not paid yet */
export function getQuestsDone(save: Save, now: number, hasHouses: boolean) {
    const day = checkDay(save, now);
    return getQuests(day.date, hasHouses).filter(q => !day.claimed.includes(q.id) && (day.counts[q.count] ?? 0) >= q.need).length;
}

export function claim(save: Save, questId: string, now: number, hasHouses: boolean) {
    const day = checkDay(save, now);
    const quest = getQuests(day.date, hasHouses).find(q => q.id === questId);
    if (!quest || day.claimed.includes(questId) || (day.counts[quest.count] ?? 0) < quest.need) return null;
    day.claimed.push(questId);
    save.coins = Math.min(MAX, save.coins + quest.coins);
    return { quest, level: addXp(save, quest.xp) };
}
