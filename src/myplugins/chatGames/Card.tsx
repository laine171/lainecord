/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import { ChannelStore, MessageStore, showToast, useEffect, UserStore, useState, useStateFromStores } from "@webpack/common";

import { recordGame } from "../lobby/unlocks";
import { getName } from "../voiceIsland/parts";
import { sendReply } from "../voiceIsland/reply";
import { Board } from "./Board";
import type { Move } from "./chess";
import { checkChain, CHOICES, encodeChess, encodeGame, Entry, findGame, fingerprint, Game, GAMES, getCount, newId, newSalt, play, playRps, resign, rpsWinner, Side } from "./game";
import { settings } from "./settings";

const logger = new Logger("ChatGames");

const describe = (game: Game) => `${GAMES[game.type].name}${getCount(game) ? `, move ${getCount(game)}` : ", want to play?"} ${encodeGame(game)}`;

async function send(channelId: string, game: Game) {
    try {
        await sendReply(channelId, describe(game));
    } catch (e) {
        logger.error("Failed to send a move", e);
        showToast({ text: "Your move wasn't sent", variant: "critical" });
        throw e;
    }
}

/** Every message of this game that is loaded */
export function getChain(channelId: string, id: string): Entry[] {
    const list: any[] = (MessageStore.getMessages(channelId) as any)?.toArray?.() ?? [];
    const entries: Entry[] = [];
    for (const m of list) {
        if (m.state === "SEND_FAILED" || m.author?.bot) continue;
        const game = findGame(m.content);
        if (game?.id === id) entries.push({ messageId: m.id, authorId: m.author.id, game });
    }
    return entries;
}

export async function startGame(channelId: string, type: Game["type"], choice?: number) {
    const id = newId();
    let moves = "";
    if (type === "r") {
        const salt = newSalt();
        moves = await fingerprint(id, choice!, salt);
        // Only kept here, until it is shown
        settings.store.secrets = { ...settings.store.secrets, [id]: `${choice}${salt}` };
        const ids = Object.keys(settings.store.secrets);
        if (ids.length > 50) {
            const { [ids[0]]: _, ...rest } = settings.store.secrets;
            settings.store.secrets = rest;
        }
    }
    await send(channelId, { type, id, moves });
}

const ICONS = ["✊", "✋", "✌️"];

function Rps({ game, channelId, mySide, latest, other }: { game: Game; channelId: string; mySide: Side; latest: boolean; other: string; }) {
    const [busy, setBusy] = useState(false);
    const [honest, setHonest] = useState<boolean | null>(null);
    const state = playRps(game);
    useEffect(() => {
        if (state?.count === 2) fingerprint(game.id, state.choice!, state.salt).then(p => setHonest(p === state.print));
    }, [game.moves]);
    const done = state?.count === 2 && honest !== null;
    const winner = done ? (honest ? rpsWinner(state.answer!, state.choice!) : 0) : null;
    useEffect(() => {
        if (done) recordGame(game.id, winner === mySide);
    }, [done]);
    if (!state) return <p>This game can't be read.</p>;

    const step = async (moves: string) => {
        setBusy(true);
        await send(channelId, { ...game, moves }).catch(() => { });
        setBusy(false);
    };

    if (done) {
        const [a, b] = [ICONS[state.answer!], ICONS[state.choice!]];
        return (
            <>
                <div className="vc-game-rps-result"><span>{mySide === 0 ? a : b}</span><b>vs</b><span>{mySide === 0 ? b : a}</span></div>
                <p>{!honest ? `${mySide === 1 ? "Your" : `${other}'s`} choice was changed afterwards, so it doesn't count.` : winner === "draw" ? "It's a draw." : winner === mySide ? "You win!" : `${other} wins.`}</p>
            </>
        );
    }
    if (!latest) return null;
    if (state.count === 0) {
        if (mySide === 1) return <p>Waiting for {other} to choose.</p>;
        return <div className="vc-game-rps">{CHOICES.map((c, i) => <button key={c} type="button" aria-label={c} title={c} disabled={busy} onClick={() => step(game.moves + i)}>{ICONS[i]}</button>)}</div>;
    }
    const secret = settings.store.secrets[game.id];
    if (mySide === 1) return secret
        ? <button type="button" className="vc-card-main" disabled={busy} onClick={() => step(game.moves + secret)}>Show who won</button>
        : <p>Your choice was made on another PC, so it has to be shown there.</p>;
    return <p>Waiting for {other} to show theirs.</p>;
}

export function GameCard({ game, message }: { game: Game; message: any; }) {
    const channelId: string = message.channel_id;
    const [busy, setBusy] = useState(false);
    const key = useStateFromStores([MessageStore], () => getChain(channelId, game.id).map(e => `${e.messageId}:${e.authorId}:${e.game.moves}`).join("|"));
    const chain = key ? getChain(channelId, game.id) : [];
    const count = getCount(game);
    const latest = chain.every(e => getCount(e.game) <= count) && chain.filter(e => getCount(e.game) === count).length <= 1;

    const me = UserStore.getCurrentUser()?.id;
    const channel = ChannelStore.getChannel(channelId);
    const otherId = channel?.type === 1 ? channel.getRecipientId?.() : null;
    const mine = message.author.id === me;
    // The number of moves says who wrote it
    const authorSide = ((count + 1) % 2) as Side;
    const mySide = (mine ? authorSide : count % 2) as Side;
    const other = otherId ? getName(otherId) : getName(message.author.id);
    const valid = checkChain(chain);
    const state = game.type === "r" ? null : play(game);
    const over = !!state && state.winner !== null;

    useEffect(() => {
        if (latest && valid && over && otherId) recordGame(game.id, state!.winner === mySide);
    }, [over, latest]);

    const { name } = GAMES[game.type];
    // Earlier moves only take up one line
    if (!latest && !(game.type === "r" && count === 2)) return <div className="vc-card vc-game-old">{name}, {count ? `move ${count}` : "invite"}</div>;
    if (!otherId) return <div className="vc-card"><b>{name}</b><p>Games work in direct messages.</p></div>;
    if (!valid || (game.type !== "r" && !state)) return <div className="vc-card"><b>{name}</b><p>These moves don't add up, so this game can't go on.</p></div>;

    const myTurn = latest && !over && !mine && !busy;
    const make = async (next: Game) => {
        setBusy(true);
        await send(channelId, next).catch(() => { });
        setBusy(false);
    };
    const onMove = (m: string | Move) => make({ ...game, moves: game.moves + (typeof m === "string" ? m : encodeChess(m)) });

    const status = game.type === "r" ? "" : over
        ? state!.winner === "draw" ? "It's a draw" : state!.winner === mySide ? (state!.resigned ? `${other} gave up, you win` : "You win!") : state!.resigned ? "You gave up" : `${other} wins`
        : myTurn ? "Your turn" : busy ? "Sending" : `${other}'s turn`;

    return (
        <div className="vc-card vc-game" data-done={over}>
            <header><b>{name}</b>{status && <span data-turn={myTurn} role="status">{status}</span>}</header>
            {game.type === "r"
                ? <Rps game={game} channelId={channelId} mySide={mySide} latest={latest} other={other} />
                : <Board type={game.type} state={state!} side={myTurn ? mySide : null} mine={mySide} onMove={onMove} />}
            {game.type !== "r" && (
                <footer>
                    {game.type === "x" && <span>You play {mySide === 0 ? "white" : "black"}</span>}
                    {game.type === "t" && <span>You are {mySide === 0 ? "✕" : "○"}</span>}
                    {game.type === "c" && <span>You are <i className="vc-game-dot" data-side={mySide} /></span>}
                    {myTurn && count > 0 && <button type="button" onClick={() => make(resign(game))}>Give up</button>}
                    {over && <button type="button" disabled={busy} onClick={() => {
                        setBusy(true);
                        startGame(channelId, game.type).catch(() => { }).finally(() => setBusy(false));
                    }}>Play again</button>}
                </footer>
            )}
        </div>
    );
}
