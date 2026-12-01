/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { showToast } from "@webpack/common";

import { settings as home } from "../home/stats";
import { settings } from "./avatar/store";
import type { ItemId } from "./room/room";

/*
 * Things that have to be earned. Everything is counted on this PC only, and nobody checks it.
 */

export interface Goal {
    id: string;
    how: string;
    /** How far along, and how far it is */
    progress(): [have: number, need: number];
}

const stat = (name: string) => Math.max(0, Number(settings.store.stats[name]) || 0);
const total = (key: "messages" | "voice" | "music" | "focus") => Object.values(home.store.days).reduce((sum, d) => sum + (Number(d?.[key]) || 0), 0);
const bestFlame = () => Math.max(0, ...Object.values(settings.store.flames).map(f => Number(f?.count) || 0));

const goal = (id: string, how: string, progress: Goal["progress"]): Goal => ({ id, how, progress });

export const GOALS = {
    trophy: goal("trophy", "Win 3 games", () => [stat("wins"), 3]),
    throne: goal("throne", "Win 10 games", () => [stat("wins"), 10]),
    arcade: goal("arcade", "Play 5 games", () => [stat("games"), 5]),
    disco: goal("disco", "Listen to music for 5 hours", () => [total("music"), 300]),
    fireplace: goal("fireplace", "Spend 5 hours in calls", () => [total("voice"), 300]),
    fish: goal("fish", "Visit 3 rooms", () => [stat("visits"), 3]),
    partyHat: goal("partyHat", "Win a game", () => [stat("wins"), 1]),
    goldCrown: goal("goldCrown", "Win 15 games", () => [stat("wins"), 15]),
    flameHair: goal("flameHair", "Reach a flame of 7 days", () => [bestFlame(), 7]),
    dragon: goal("dragon", "Reach a flame of 14 days", () => [bestFlame(), 14]),
    robot: goal("robot", "Use the focus timer for 5 hours", () => [total("focus"), 300]),
    wings: goal("wings", "Send 2,000 messages", () => [total("messages"), 2000])
};

export const LOCKED_ITEMS: Partial<Record<ItemId, Goal>> = { trophy: GOALS.trophy, throne: GOALS.throne, arcade: GOALS.arcade, disco: GOALS.disco, fireplace: GOALS.fireplace, fish: GOALS.fish };
/** Part, then which of its options */
export const LOCKED_PARTS: Record<string, Record<number, Goal>> = {
    hat: { 10: GOALS.partyHat, 11: GOALS.goldCrown, 12: GOALS.flameHair, 13: GOALS.wings },
    pet: { 7: GOALS.dragon, 8: GOALS.robot }
};

export function isUnlocked(g: Goal | undefined) {
    if (!g) return true;
    const [have, need] = g.progress();
    return have >= need;
}

export function recordStat(name: string, amount = 1) {
    const before = Object.values(GOALS).filter(g => !isUnlocked(g));
    settings.store.stats = { ...settings.store.stats, [name]: stat(name) + amount };
    const now = before.filter(isUnlocked);
    if (now.length) showToast({ text: `Unlocked: ${now.map(g => g.how).join(", ")}`, variant: "success" });
}

const MAX_FINISHED = 200;

/** Every game counts once */
export function recordGame(id: string, won: boolean) {
    const { finished } = settings.store;
    if (finished.includes(id)) return;
    settings.store.finished = [...finished, id].slice(-MAX_FINISHED);
    recordStat("games");
    if (won) recordStat("wins");
}
