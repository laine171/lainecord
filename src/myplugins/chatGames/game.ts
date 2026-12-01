/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { apply, getKey, getResult, legalMoves, Move, Position, startPosition } from "./chess";

/*
 * A message carries the whole game as a list of moves. The one who was invited moves first, then they take turns,
 * so the number of moves says who has to have written it.
 */

export type GameType = "t" | "c" | "r" | "x";

export const GAMES: Record<GameType, { name: string; hint: string; }> = {
    t: { name: "Tic-tac-toe", hint: "Three in a row" },
    c: { name: "Connect 4", hint: "Four in a row" },
    r: { name: "Rock paper scissors", hint: "Nobody can peek" },
    x: { name: "Chess", hint: "You know this one" }
};

export interface Game {
    type: GameType;
    id: string;
    moves: string;
}

const DIGITS = "0123456789abcdefghijklmnopqrstuvwxyz";
const CODE = /lainegame:([tcrx])([0-9a-z]{5})-([0-9a-z]{0,1500})-([0-9a-z]{2})(?![0-9a-z])/i;

function checksum(text: string) {
    let a = 5, b = 11;
    for (const c of text) {
        a = (a * 29 + c.charCodeAt(0)) % 1297;
        b = (b * 13 + a) % 1291;
    }
    return DIGITS[a % 36] + DIGITS[b % 36];
}

export function encodeGame({ type, id, moves }: Game) {
    return `lainegame:${type}${id}-${moves}-${checksum(type + id + moves)}`;
}

export function findGame(text: unknown): Game | null {
    if (typeof text !== "string" || text.length > 4000 || !/lainegame:/i.test(text)) return null;
    const m = CODE.exec(text);
    if (!m) return null;
    const [type, id, moves, sum] = m.slice(1).map(s => s.toLowerCase());
    return checksum(type + id + moves) === sum ? { type: type as GameType, id, moves } : null;
}

export const newId = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), n => DIGITS[n % 36]).join("");

/** Giving up instead of moving */
const RESIGN: Record<GameType, string> = { t: "z", c: "z", r: "", x: "zzz" };
const LENGTH: Record<GameType, number> = { t: 1, c: 1, r: 0, x: 3 };

/** 0 is the one who was invited, 1 the one who started */
export type Side = 0 | 1;

export interface State {
    /** How many moves were made */
    count: number;
    turn: Side;
    winner: Side | "draw" | null;
    resigned: boolean;
    cells: string[];
    /** The cells that won */
    line: number[];
    chess?: Position;
    last?: Move;
}

function splitMoves(moves: string, length: number) {
    if (moves.length % length) return null;
    return Array.from({ length: moves.length / length }, (_, i) => moves.slice(i * length, (i + 1) * length));
}

const TTT_LINES = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
export const C4_W = 7, C4_H = 6;

function c4Line(cells: string[], at: number) {
    const x = at % C4_W, y = Math.floor(at / C4_W), who = cells[at];
    for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
        const line = [at];
        for (const s of [1, -1]) {
            for (let i = 1; ; i++) {
                const nx = x + dx * i * s, ny = y + dy * i * s;
                if (nx < 0 || ny < 0 || nx >= C4_W || ny >= C4_H || cells[ny * C4_W + nx] !== who) break;
                line.push(ny * C4_W + nx);
            }
        }
        if (line.length >= 4) return line;
    }
    return null;
}

/** Where a piece in this column ends up, or -1 if it is full */
export function c4Drop(cells: string[], column: number) {
    for (let y = C4_H - 1; y >= 0; y--) if (cells[y * C4_W + column] === "") return y * C4_W + column;
    return -1;
}

export function encodeChess({ from, to, promotion }: Move) {
    let n = from * 64 + to + 4096 * ["", "q", "r", "b", "n"].indexOf(promotion);
    let text = "";
    for (let i = 0; i < 3; i++) {
        text = DIGITS[n % 36] + text;
        n = Math.floor(n / 36);
    }
    return text;
}

function decodeChess(text: string): Move | null {
    const n = [...text].reduce((sum, c) => sum * 36 + DIGITS.indexOf(c), 0);
    const promotion = (["", "q", "r", "b", "n"] as const)[Math.floor(n / 4096)];
    return promotion === undefined ? null : { from: Math.floor(n % 4096 / 64), to: n % 64, promotion };
}

/** Plays all moves. Null if one of them isn't allowed */
export function play({ type, moves }: Game): State | null {
    if (type === "r") return null;
    const list = splitMoves(moves, LENGTH[type]);
    if (!list) return null;
    const state: State = { count: 0, turn: 0, winner: null, resigned: false, cells: Array(type === "t" ? 9 : type === "c" ? C4_W * C4_H : 0).fill(""), line: [] };
    if (type === "x") state.chess = startPosition();
    const seen = state.chess ? [getKey(state.chess)] : [];

    for (const m of list) {
        if (state.winner !== null) return null;
        const side = state.turn;
        if (m === RESIGN[type]) {
            state.winner = side ? 0 : 1;
            state.resigned = true;
        } else if (type === "t") {
            const at = DIGITS.indexOf(m);
            if (at > 8 || state.cells[at] !== "") return null;
            state.cells[at] = String(side);
            const line = TTT_LINES.find(l => l.every(c => state.cells[c] === String(side)));
            if (line) {
                state.winner = side;
                state.line = line;
            } else if (state.cells.every(c => c !== "")) state.winner = "draw";
        } else if (type === "c") {
            const column = DIGITS.indexOf(m);
            const at = column < C4_W ? c4Drop(state.cells, column) : -1;
            if (at < 0) return null;
            state.cells[at] = String(side);
            const line = c4Line(state.cells, at);
            if (line) {
                state.winner = side;
                state.line = line;
            } else if (state.cells.every(c => c !== "")) state.winner = "draw";
        } else {
            const move = decodeChess(m);
            const p = state.chess!;
            if (!move || !legalMoves(p).some(l => l.from === move.from && l.to === move.to && l.promotion === move.promotion)) return null;
            state.chess = apply(p, move);
            state.last = move;
            seen.push(getKey(state.chess));
            const result = getResult(state.chess, seen);
            // The one who was invited plays white
            if (result) state.winner = result === "draw" ? "draw" : result === "white" ? 0 : 1;
        }
        state.count++;
        state.turn = state.turn ? 0 : 1;
    }
    return state;
}

export const resign = (game: Game): Game => ({ ...game, moves: game.moves + RESIGN[game.type] });

/*
 * Rock paper scissors. The one who starts writes a fingerprint of their choice first and shows it last,
 * so neither of them can wait for the other: fingerprint (12), answer (1), choice and salt (9).
 */

export const CHOICES = ["Rock", "Paper", "Scissors"];
const PRINT = 12, SALT = 8;

export async function fingerprint(id: string, choice: number, salt: string) {
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${id}:${choice}:${salt}`)));
    return Array.from(hash.slice(0, PRINT), n => DIGITS[n % 36]).join("");
}

export const newSalt = () => Array.from(crypto.getRandomValues(new Uint8Array(SALT)), n => DIGITS[n % 36]).join("");

export interface RpsState {
    count: 0 | 1 | 2;
    print: string;
    answer: number | null;
    choice: number | null;
    salt: string;
}

export function playRps({ moves }: Game): RpsState | null {
    const sizes = [PRINT, PRINT + 1, PRINT + 2 + SALT];
    const count = sizes.indexOf(moves.length);
    if (count < 0) return null;
    const answer = count > 0 ? DIGITS.indexOf(moves[PRINT]) : null, choice = count > 1 ? DIGITS.indexOf(moves[PRINT + 1]) : null;
    if ((answer ?? 0) > 2 || (choice ?? 0) > 2) return null;
    return { count: count as 0 | 1 | 2, print: moves.slice(0, PRINT), answer, choice, salt: count > 1 ? moves.slice(PRINT + 2) : "" };
}

/** 0 is the answer, 1 the one who started */
export function rpsWinner(answer: number, choice: number): Side | "draw" {
    if (answer === choice) return "draw";
    return (answer + 1) % 3 === choice ? 1 : 0;
}

export const getCount = (game: Game) => game.type === "r" ? playRps(game)?.count ?? 0 : game.moves.length / LENGTH[game.type];

export interface Entry {
    messageId: string;
    authorId: string;
    game: Game;
}

/**
 * Whether the messages of one game follow from each other: each one adds to the one before,
 * and the two players take turns.
 */
export function checkChain(entries: Entry[]) {
    const sorted = [...entries].sort((a, b) => getCount(a.game) - getCount(b.game));
    for (let i = 1; i < sorted.length; i++) {
        const a = sorted[i - 1], b = sorted[i];
        if (!b.game.moves.startsWith(a.game.moves) || a.game.moves === b.game.moves) return false;
        const same = (getCount(b.game) - getCount(a.game)) % 2 === 0;
        if (same !== (a.authorId === b.authorId)) return false;
    }
    return true;
}
