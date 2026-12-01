/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useState } from "@webpack/common";

import { legalMoves, Move } from "./chess";
import { C4_H, C4_W, c4Drop, GameType, Side, State } from "./game";

interface Props {
    type: GameType;
    state: State;
    /** Null if it isn't your turn */
    side: Side | null;
    /** Which side you are, for turning the board */
    mine: Side;
    onMove(move: string | Move): void;
}

const GLYPHS: Record<string, string> = { p: "♟", n: "♞", b: "♝", r: "♜", q: "♛", k: "♚" };
const NAMES: Record<string, string> = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

function Chess({ state, side, mine, onMove }: Props) {
    const [from, setFrom] = useState(-1);
    const [choosing, setChoosing] = useState<Move[] | null>(null);
    const p = state.chess!;
    const moves = side === null ? [] : legalMoves(p);
    const targets = moves.filter(m => m.from === from);
    // Whoever plays black sees their own pieces at the bottom
    const squares = Array.from({ length: 64 }, (_, i) => mine === 1 ? 63 - i : i);

    function click(square: number) {
        const options = targets.filter(m => m.to === square);
        if (options.length > 1) return setChoosing(options);
        if (options.length === 1) {
            setFrom(-1);
            return onMove(options[0]);
        }
        setFrom(moves.some(m => m.from === square) && square !== from ? square : -1);
    }

    return (
        <div className="vc-game-chess-wrap">
            <div className="vc-game-chess" role="grid" aria-label="Chess board">
                {squares.map(s => {
                    const piece = p.board[s], white = piece !== "" && piece === piece.toUpperCase();
                    const target = targets.some(m => m.to === s);
                    const name = `${"abcdefgh"[s % 8]}${8 - (s >> 3)}`;
                    return (
                        <button
                            key={s}
                            type="button"
                            role="gridcell"
                            aria-label={`${name}${piece ? `, ${white ? "white" : "black"} ${NAMES[piece.toLowerCase()]}` : ""}${target ? ", can move here" : ""}`}
                            data-dark={(s + (s >> 3)) % 2 === 1}
                            data-from={s === from}
                            data-last={state.last?.from === s || state.last?.to === s}
                            data-target={target}
                            data-white={white}
                            disabled={side === null}
                            onClick={() => click(s)}
                        >{piece && GLYPHS[piece.toLowerCase()]}</button>
                    );
                })}
            </div>
            {choosing && (
                <div className="vc-game-choose" role="group" aria-label="Turn the pawn into">
                    {choosing.map(m => <button key={m.promotion} type="button" aria-label={NAMES[m.promotion]} onClick={() => {
                        setChoosing(null);
                        setFrom(-1);
                        onMove(m);
                    }}>{GLYPHS[m.promotion]}</button>)}
                </div>
            )}
        </div>
    );
}

export function Board(props: Props) {
    const { type, state, side, onMove } = props;
    if (type === "x") return <Chess {...props} />;
    if (type === "t") return (
        <div className="vc-game-ttt" role="grid" aria-label="Tic-tac-toe board">
            {state.cells.map((c, i) => (
                <button key={i} type="button" role="gridcell" aria-label={`Field ${i + 1}${c ? `, ${c === "0" ? "X" : "O"}` : ""}`} data-win={state.line.includes(i)} data-side={c} disabled={side === null || c !== ""} onClick={() => onMove(String(i))}>{c === "0" ? "✕" : c === "1" ? "○" : ""}</button>
            ))}
        </div>
    );
    return (
        <div className="vc-game-c4" role="grid" aria-label="Connect 4 board">
            {Array.from({ length: C4_W }, (_, x) => (
                <button key={x} type="button" aria-label={`Column ${x + 1}`} disabled={side === null || c4Drop(state.cells, x) < 0} onClick={() => onMove(String(x))}>
                    {Array.from({ length: C4_H }, (_, y) => <i key={y} data-side={state.cells[y * C4_W + x]} data-win={state.line.includes(y * C4_W + x)} />)}
                </button>
            ))}
        </div>
    );
}
