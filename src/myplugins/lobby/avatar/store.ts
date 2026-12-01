/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

import { hash } from "../hash";
import { Avatar, decode, encode, randomAvatar } from "./options";

export interface Saved {
    code: string;
    /** Whether they made it themselves. That always wins over one you made for them */
    own: boolean;
}

const MAX_PEOPLE = 500;

export const settings = definePluginSettings({
    onHome: {
        type: OptionType.BOOLEAN,
        description: "Show the lobby on the home page",
        default: true
    },
    weather: {
        type: OptionType.BOOLEAN,
        description: "Weather by season, and decorations for Christmas, Halloween and other days",
        default: true
    },
    inCalls: {
        type: OptionType.BOOLEAN,
        description: "Show avatars in the Island during calls. They talk when their person does",
        default: true
    },
    shortcut: {
        type: OptionType.STRING,
        description: "Keyboard shortcut for the big lobby, like Alt+L",
        default: "Alt+L"
    },
    stats: {
        type: OptionType.CUSTOM,
        default: {} as Record<string, number>
    },
    finished: {
        type: OptionType.CUSTOM,
        default: [] as string[]
    },
    auto: {
        type: OptionType.BOOLEAN,
        description: "Friends get your avatar automatically. Others can see that you are playing \"Avatar\" for a few seconds",
        default: false
    },
    told: {
        type: OptionType.CUSTOM,
        default: null as { state: string; at: Record<string, number>; } | null
    },
    asked: {
        type: OptionType.CUSTOM,
        default: false
    },
    mine: {
        type: OptionType.CUSTOM,
        default: ""
    },
    people: {
        type: OptionType.CUSTOM,
        default: {} as Record<string, Saved>
    },
    room: {
        type: OptionType.CUSTOM,
        default: ""
    },
    rooms: {
        type: OptionType.CUSTOM,
        default: {} as Record<string, string>
    },
    flames: {
        type: OptionType.CUSTOM,
        default: {} as Record<string, { count: number; day: string; sent: string; got: string; }>
    }
});

/** Clothes for somebody without an avatar. Always the same ones */
export function getDefault(id: string): Avatar {
    let n = 0;
    return { ...randomAvatar(() => hash(`${id}${n++}`)), pet: 0, hat: 0 };
}

const cache = new Map<string, Avatar | null>();

function parse(code: string) {
    if (!cache.has(code)) {
        if (cache.size > 600) cache.clear();
        cache.set(code, decode(code));
    }
    return cache.get(code)!;
}

export const getMine = () => parse(settings.store.mine);

/** Null if they don't have one, so their picture is used */
export function getAvatar(id: string, me: boolean): Avatar | null {
    if (me) return getMine();
    const saved = Object.hasOwn(settings.store.people, id) ? settings.store.people[id] : null;
    return saved ? parse(saved.code) : null;
}

export function setMine(avatar: Avatar) {
    settings.store.mine = encode(avatar);
}

export function setPerson(id: string, code: string | null, own: boolean) {
    const { [id]: old, ...others } = settings.store.people;
    if (!code) {
        if (old) settings.store.people = others;
        return;
    }
    if (old?.code === code && old.own === own) return;
    if (old?.own && !own) return;
    if (!decode(code)) return;
    const ids = Object.keys(others);
    // The ones you made are kept the longest
    if (ids.length >= MAX_PEOPLE) delete others[ids.find(i => others[i].own) ?? ids[0]];
    settings.store.people = { ...others, [id]: { code, own } };
}

const MAX_ROOMS = 200;

export function setRoomOf(id: string, code: string) {
    const { [id]: old, ...others } = settings.store.rooms;
    if (old === code) return;
    const ids = Object.keys(others);
    if (ids.length >= MAX_ROOMS) delete others[ids[0]];
    settings.store.rooms = { ...others, [id]: code };
}
