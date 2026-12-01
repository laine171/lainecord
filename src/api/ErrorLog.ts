/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * Keeps the last few errors in memory for reports. Nothing is saved or sent.
 * Messages can end up in error texts, so only what comes from our own code is kept, and it is cleaned up first.
 */

const MAX = 12;
const errors: string[] = [];

/** Removes everything that could say something about a person */
export function clean(text: string) {
    return text
        .replace(/\b(?:https?|wss?|file|data|blob):[^\s)"']*/gi, "<link>")
        .replace(/[a-z]:\\[^\s)"']*/gi, "<path>")
        .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, "<email>")
        .replace(/\b[\w-]{20,30}\.[\w-]{5,8}\.[\w-]{20,}\b/g, "<token>")
        .replace(/(["'`])(?:\\.|(?!\1)[^\\\n]){1,400}\1/g, "<text>")
        .replace(/\d{6,}/g, "<number>")
        .slice(0, 300);
}

export function recordError(where: string, error: unknown) {
    const e = error as Error | undefined;
    const name = typeof e?.name === "string" ? e.name : "Error";
    const message = typeof e?.message === "string" ? e.message : "";
    // Only function names and positions
    const frames = String(e?.stack ?? "").split("\n")
        .map(line => /at (?:async )?([\w.$<>]+)? ?\(?.*?LainecordRenderer:(\d+:\d+)/.exec(line))
        .filter(m => m !== null)
        .slice(0, 4)
        .map(m => `${m[1] ?? "?"} ${m[2]}`);

    const line = `${where}: ${clean(`${name}: ${message.split("\n")[0]}`)}${frames.length ? ` (${frames.join(" < ")})` : ""}`;
    if (errors.at(-1) === line) return;
    errors.push(line);
    if (errors.length > MAX) errors.shift();
}

export const getErrors = () => [...errors];

function isOurs(error: unknown) {
    return String((error as Error | undefined)?.stack ?? "").includes("LainecordRenderer");
}

export function watchErrors() {
    window.addEventListener("error", e => isOurs(e.error) && recordError("Page", e.error));
    window.addEventListener("unhandledrejection", e => isOurs(e.reason) && recordError("Promise", e.reason));
}
