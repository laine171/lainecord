/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export interface Step {
    id: string;
    /** When the dots start, and when the message is there. In milliseconds at normal speed */
    typing: number;
    at: number;
    mentions: boolean;
}

const MIN_TYPING = 350, MAX_TYPING = 2200, MAX_PAUSE = 1600;

interface Input {
    id: string;
    length: number;
    time: number;
    authorId: string;
    mentions: boolean;
}

/** Long breaks become short ones, so it feels like a conversation */
export function makeTimeline(messages: Input[]): Step[] {
    let clock = 400;
    return messages.map((m, i) => {
        const prev = messages[i - 1];
        const gap = prev ? Math.max(0, m.time - prev.time) : 0;
        // A day and a minute shouldn't feel the same, but nobody wants to wait for a day
        const pause = prev ? Math.min(MAX_PAUSE, 150 + Math.log10(1 + gap / 1000) * 320) : 0;
        const typing = clock + pause;
        const at = typing + Math.min(MAX_TYPING, MIN_TYPING + m.length * 22);
        clock = at;
        return { id: m.id, typing, at, mentions: m.mentions };
    });
}

export const getLength = (steps: Step[]) => steps.length ? steps.at(-1)!.at + 900 : 0;

/** How many messages are there, and whose dots are moving */
export function getFrame(steps: Step[], time: number) {
    const shown = steps.filter(s => s.at <= time).length;
    const next = steps[shown];
    return { shown, typing: next && next.typing <= time ? next.id : null };
}

/** The next time somebody talks to you. Null if there is none */
export const getNextMention = (steps: Step[], time: number) => steps.find(s => s.mentions && s.at > time + 50)?.at ?? null;
