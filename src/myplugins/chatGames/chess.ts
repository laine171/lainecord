/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/*
 * The rules of chess. Squares go from 0 (a8) to 63 (h1). White pieces are upper case.
 */

export type Piece = "" | "P" | "N" | "B" | "R" | "Q" | "K" | "p" | "n" | "b" | "r" | "q" | "k";

export interface Move {
    from: number;
    to: number;
    /** Lower case. Empty unless a pawn reaches the end */
    promotion: "" | "q" | "r" | "b" | "n";
}

export interface Position {
    board: Piece[];
    white: boolean;
    /** Who may still castle: K and Q for white, k and q for black */
    castling: string;
    /** Where a pawn can be taken in passing, or -1 */
    passing: number;
    /** Half moves since a pawn moved or something was taken */
    quiet: number;
}

const START = "rnbqkbnrpppppppp................................PPPPPPPPRNBQKBNR";

export const startPosition = (): Position => ({ board: [...START].map(c => c === "." ? "" : c as Piece), white: true, castling: "KQkq", passing: -1, quiet: 0 });

const isWhite = (p: Piece) => p !== "" && p === p.toUpperCase();
const file = (s: number) => s % 8;
const rank = (s: number) => s >> 3;
const on = (f: number, r: number) => f >= 0 && f < 8 && r >= 0 && r < 8;

const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]], STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]], KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];

export function isAttacked(board: Piece[], square: number, byWhite: boolean) {
    const f = file(square), r = rank(square);
    const at = (df: number, dr: number) => on(f + df, r + dr) ? board[(r + dr) * 8 + f + df] : "";
    const is = (p: Piece, kinds: string) => p !== "" && isWhite(p) === byWhite && kinds.includes(p.toLowerCase());
    for (const [df, dr] of KNIGHT) if (is(at(df, dr), "n")) return true;
    for (const [df, dr] of [...DIAGONAL, ...STRAIGHT]) if (is(at(df, dr), "k")) return true;
    // Pawns of white come from below
    const dr = byWhite ? 1 : -1;
    for (const df of [-1, 1]) if (is(at(df, dr), "p")) return true;
    for (const [dirs, kinds] of [[DIAGONAL, "bq"], [STRAIGHT, "rq"]] as const) {
        for (const [df, drr] of dirs) {
            for (let i = 1; i < 8 && on(f + df * i, r + drr * i); i++) {
                const p = at(df * i, drr * i);
                if (p === "") continue;
                if (is(p, kinds)) return true;
                break;
            }
        }
    }
    return false;
}

export function inCheck({ board }: Position, white: boolean) {
    const king = board.indexOf(white ? "K" : "k");
    return king >= 0 && isAttacked(board, king, !white);
}

function pseudo(p: Position): Move[] {
    const { board, white } = p;
    const moves: Move[] = [];
    const add = (from: number, to: number) => moves.push({ from, to, promotion: "" });
    const addPawn = (from: number, to: number) => {
        if (rank(to) === 0 || rank(to) === 7) for (const promotion of ["q", "r", "b", "n"] as const) moves.push({ from, to, promotion });
        else add(from, to);
    };
    for (let s = 0; s < 64; s++) {
        const piece = board[s];
        if (piece === "" || isWhite(piece) !== white) continue;
        const f = file(s), r = rank(s);
        const free = (t: number) => board[t] === "";
        const enemy = (t: number) => board[t] !== "" && isWhite(board[t]) !== white;
        const kind = piece.toLowerCase();
        if (kind === "p") {
            const d = white ? -1 : 1;
            const one = s + d * 8;
            if (on(f, r + d) && free(one)) {
                addPawn(s, one);
                if (r === (white ? 6 : 1) && free(s + d * 16)) add(s, s + d * 16);
            }
            for (const df of [-1, 1]) {
                if (!on(f + df, r + d)) continue;
                const t = one + df;
                if (enemy(t)) addPawn(s, t);
                else if (t === p.passing) add(s, t);
            }
        } else if (kind === "n" || kind === "k") {
            for (const [df, dr] of kind === "n" ? KNIGHT : [...DIAGONAL, ...STRAIGHT]) {
                if (!on(f + df, r + dr)) continue;
                const t = (r + dr) * 8 + f + df;
                if (free(t) || enemy(t)) add(s, t);
            }
            if (kind === "k") {
                const home = white ? 60 : 4;
                const safe = (t: number) => !isAttacked(board, t, !white);
                if (s === home && safe(home)) {
                    if (p.castling.includes(white ? "K" : "k") && free(home + 1) && free(home + 2) && safe(home + 1) && board[home + 3] === (white ? "R" : "r")) add(s, home + 2);
                    if (p.castling.includes(white ? "Q" : "q") && free(home - 1) && free(home - 2) && free(home - 3) && safe(home - 1) && board[home - 4] === (white ? "R" : "r")) add(s, home - 2);
                }
            }
        } else {
            for (const [df, dr] of kind === "b" ? DIAGONAL : kind === "r" ? STRAIGHT : [...DIAGONAL, ...STRAIGHT]) {
                for (let i = 1; i < 8 && on(f + df * i, r + dr * i); i++) {
                    const t = (r + dr * i) * 8 + f + df * i;
                    if (free(t)) add(s, t);
                    else {
                        if (enemy(t)) add(s, t);
                        break;
                    }
                }
            }
        }
    }
    return moves;
}

/** Doesn't check whether the move is allowed */
export function apply(p: Position, { from, to, promotion }: Move): Position {
    const board = [...p.board];
    const piece = board[from];
    const takes = board[to] !== "";
    const pawn = piece.toLowerCase() === "p";
    board[to] = promotion ? (p.white ? promotion.toUpperCase() : promotion) as Piece : piece;
    board[from] = "";
    if (pawn && to === p.passing) board[to + (p.white ? 8 : -8)] = "";
    if (piece.toLowerCase() === "k" && Math.abs(from - to) === 2) {
        const [rook, spot] = to > from ? [to + 1, to - 1] : [to - 2, to + 1];
        board[spot] = board[rook];
        board[rook] = "";
    }
    let { castling } = p;
    const lose = (chars: string) => castling = [...castling].filter(c => !chars.includes(c)).join("");
    for (const s of [from, to]) {
        if (s === 60) lose("KQ");
        else if (s === 4) lose("kq");
        else if (s === 63) lose("K");
        else if (s === 56) lose("Q");
        else if (s === 7) lose("k");
        else if (s === 0) lose("q");
    }
    return { board, white: !p.white, castling, passing: pawn && Math.abs(from - to) === 16 ? (from + to) / 2 : -1, quiet: pawn || takes ? 0 : p.quiet + 1 };
}

export const legalMoves = (p: Position) => pseudo(p).filter(m => !inCheck(apply(p, m), p.white));

/** Too little left for anyone to win */
function isDead(board: Piece[]) {
    const left = board.filter(p => p !== "" && p.toLowerCase() !== "k");
    return left.length === 0 || (left.length === 1 && "bn".includes(left[0].toLowerCase()));
}

export function getResult(p: Position, seen: string[] = []): "white" | "black" | "draw" | null {
    if (!legalMoves(p).length) return inCheck(p, p.white) ? (p.white ? "black" : "white") : "draw";
    if (p.quiet >= 100 || isDead(p.board)) return "draw";
    const key = getKey(p);
    return seen.filter(s => s === key).length >= 3 ? "draw" : null;
}

export const getKey = (p: Position) => `${p.board.map(b => b || ".").join("")}${p.white}${p.castling}${p.passing}`;
