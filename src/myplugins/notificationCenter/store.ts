/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useEffect, useReducer } from "@webpack/common";

import { canSeeChannel } from "../privacyMode/state";

export interface Entry {
    /** Id of the message */
    id: string;
    channelId: string;
    authorId: string;
    title: string;
    text: string;
    at: number;
}

const MAX = 80;

// Only in memory, so nothing about your conversations is saved
let entries: Entry[] = [];
let unseen = 0;
const listeners = new Set<() => void>();

function changed() {
    listeners.forEach(l => l());
}

export function push(entry: Entry) {
    entries = [entry, ...entries.filter(e => e.id !== entry.id)].slice(0, MAX);
    unseen++;
    changed();
}

export function removeChannel(channelId: string) {
    const left = entries.filter(e => e.channelId !== channelId);
    if (left.length === entries.length) return;
    entries = left;
    unseen = Math.min(unseen, entries.length);
    changed();
}

export function removeMessage(id: string) {
    if (!entries.some(e => e.id === id)) return;
    entries = entries.filter(e => e.id !== id);
    unseen = Math.min(unseen, entries.length);
    changed();
}

export function clearAll() {
    entries = [];
    unseen = 0;
    changed();
}

export function markSeen() {
    if (!unseen) return;
    unseen = 0;
    changed();
}

/** Newest conversation first */
export function getGroups() {
    const groups = new Map<string, Entry[]>();
    for (const entry of entries) {
        if (!canSeeChannel(entry.channelId)) continue;
        groups.set(entry.channelId, [...groups.get(entry.channelId) ?? [], entry]);
    }
    return [...groups];
}

export const getUnseen = () => entries.slice(0, unseen).filter(e => canSeeChannel(e.channelId)).length;

export function useNotifications() {
    const [, rerender] = useReducer(n => n + 1, 0);
    useEffect(() => {
        listeners.add(rerender);
        return () => void listeners.delete(rerender);
    }, []);
}
