/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * What an avatar is made of. The order of the parts is also the order in the code people share,
 * so only add to the end of PARTS and of the lists.
 */

export const SKINS = ["#ffe0c7", "#f8cfae", "#eab48a", "#d29a6c", "#b07a4f", "#8a5a38", "#643f28", "#b9d8ff", "#c9f2c7", "#e2c7ff"];
export const COLORS = ["#1d1b22", "#4a3426", "#7a4b2a", "#b5793f", "#e3b768", "#f4e3b2", "#d8d8e0", "#ffffff", "#e5383b", "#ff7a3d", "#ffc53d", "#30b65a", "#17b5a6", "#2f8dff", "#5e5ce6", "#a05bff", "#f0447c", "#ff9ec2"];

export const PARTS = [
    { id: "skin", label: "Skin", colors: SKINS, count: SKINS.length },
    { id: "hair", label: "Hair", names: ["None", "Short", "Buzz cut", "Bob", "Long", "Ponytail", "Curly", "Bun", "Mohawk", "Swept", "Spiky", "Two tails"], count: 12 },
    { id: "hairColor", label: "Hair color", colors: COLORS, count: COLORS.length },
    { id: "eyes", label: "Eyes", names: ["Round", "Happy", "Sleepy", "Wink", "Sparkle", "Dots", "Lashes"], count: 7 },
    { id: "mouth", label: "Mouth", names: ["Smile", "Grin", "Flat", "Small", "Tongue", "Cat"], count: 6 },
    { id: "outfit", label: "Outfit", names: ["T-shirt", "Hoodie", "Jacket", "Dress", "Overalls", "Suit", "Stripes"], count: 7 },
    { id: "outfitColor", label: "Outfit color", colors: COLORS, count: COLORS.length },
    { id: "pants", label: "Pants", colors: COLORS, count: COLORS.length },
    { id: "hat", label: "On the head", names: ["Nothing", "Cap", "Beanie", "Crown", "Cat ears", "Bunny ears", "Headphones", "Halo", "Bow", "Horns", "Party hat", "Royal crown", "Flame", "Wings"], count: 14 },
    { id: "hatColor", label: "Its color", colors: COLORS, count: COLORS.length },
    { id: "glasses", label: "Glasses", names: ["None", "Round", "Square", "Sunglasses", "Hearts"], count: 5 },
    { id: "extra", label: "Face", names: ["Nothing", "Blush", "Freckles", "Beard", "Mustache", "Star", "Plaster"], count: 7 },
    { id: "pet", label: "Pet", names: ["None", "Cat", "Dog", "Bunny", "Ghost", "Slime", "Bird", "Dragon", "Robot"], count: 9 }
] as const;

export type PartId = typeof PARTS[number]["id"];
export type Avatar = Record<PartId, number>;

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const PREFIX = "lainecord:";
const CODE = new RegExp(`${PREFIX}([0-9a-z]{${PARTS.length + 1}})(?![0-9a-z])`, "i");

const checksum = (digits: string) => DIGITS[[...digits].reduce((sum, c, i) => (sum * 7 + DIGITS.indexOf(c) + i) % 36, 11)];

export function encode(avatar: Avatar) {
    const digits = PARTS.map(p => DIGITS[avatar[p.id]]).join("");
    return PREFIX + digits + checksum(digits);
}

/** Codes come from other people. Anything that isn't exactly right counts as none */
export function decode(code: string): Avatar | null {
    const m = CODE.exec(code);
    if (!m) return null;
    const digits = m[1].toLowerCase();
    if (checksum(digits.slice(0, -1)) !== digits.at(-1)) return null;
    const avatar = {} as Avatar;
    for (const [i, part] of PARTS.entries()) {
        const value = DIGITS.indexOf(digits[i]);
        if (value >= part.count) return null;
        avatar[part.id] = value;
    }
    return avatar;
}

/** Avatars that come along with an activity */
export const AUTO_NAME = "Avatar";
export const AUTO_SIGN = "✦ ";

export function findAuto(activities: unknown) {
    if (!Array.isArray(activities)) return null;
    const found = activities.find(isAuto);
    const avatar = found && decode(PREFIX + found.state.slice(AUTO_SIGN.length));
    return avatar ? encode(avatar) : null;
}

/** Not a game, even though Discord shows it like one */
export const isAuto = (a: any) => a?.type === 0 && a.name === AUTO_NAME && typeof a.state === "string" && a.state.length === AUTO_SIGN.length + PARTS.length + 1 && a.state.startsWith(AUTO_SIGN);

/** The code in a longer text */
export function findCode(text: unknown) {
    if (typeof text !== "string" || text.length > 4000) return null;
    const m = CODE.exec(text);
    const avatar = m && decode(m[0]);
    return avatar ? encode(avatar) : null;
}

export function randomAvatar(random: () => number = Math.random): Avatar {
    const pick = (n: number) => Math.floor(random() * n) % n;
    const avatar = {} as Avatar;
    for (const part of PARTS) avatar[part.id] = pick(part.count);
    // Most people look like people
    avatar.skin = pick(7);
    avatar.hat = pick(10);
    avatar.pet = pick(7);
    if (random() < 0.5) avatar.hat = 0;
    if (random() < 0.6) avatar.glasses = 0;
    if (random() < 0.5) avatar.extra = 0;
    if (random() < 0.5) avatar.pet = 0;
    return avatar;
}
