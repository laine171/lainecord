/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { ChannelStore, Menu, SelectedChannelStore, showToast, useState } from "@webpack/common";

import { canReply } from "../voiceIsland/reply";
import { startGame } from "./Card";
import { CHOICES, GAMES, GameType } from "./game";
import { settings } from "./settings";

function Picker({ channelId, close }: { channelId: string; close(): void; }) {
    const [choosing, setChoosing] = useState(false);
    const start = (type: GameType, choice?: number) => {
        close();
        startGame(channelId, type, choice).catch(() => { });
    };
    if (choosing) return (
        <>
            <p>Choose yours. It stays secret until they chose too.</p>
            <div className="vc-game-rps">{CHOICES.map((c, i) => <button key={c} type="button" aria-label={c} title={c} onClick={() => start("r", i)}>{["✊", "✋", "✌️"][i]}</button>)}</div>
            <div className="vc-sheet-row vc-sheet-end"><SheetButton onClick={() => setChoosing(false)}>Back</SheetButton></div>
        </>
    );
    return (
        <div className="vc-sheet-list">
            {(Object.keys(GAMES) as GameType[]).map(type => (
                <button key={type} type="button" className="vc-sheet-item" onClick={() => type === "r" ? setChoosing(true) : start(type)}>
                    <span className="vc-game-icon">{{ t: "✕○", c: "●●", r: "✌️", x: "♞" }[type]}</span>
                    <div><b>{GAMES[type].name}</b><span>{GAMES[type].hint}</span></div>
                </button>
            ))}
        </div>
    );
}

export function openGames() {
    const channelId = SelectedChannelStore.getChannelId();
    if (!channelId || ChannelStore.getChannel(channelId)?.type !== 1 || !canReply(channelId)) return showToast({ text: "Open a direct message with a friend first", variant: "critical" });
    openSheet("Play a game", "Choosing one sends an invite. Every move is a message, so your friend needs Lainecord to see the board.", close => <Picker channelId={channelId} close={close} />);
}

export default definePlugin({
    name: "ChatGames",
    description: "Play tic-tac-toe, Connect 4, chess or rock paper scissors in direct messages. Type /play. Both of you need this client",
    tags: ["Fun", "Chat"],
    authors: [CLIENT_AUTHOR],
    dependencies: ["CodeCards"],
    enabledByDefault: true,
    settings,

    contextMenus: {
        "channel-attach"(children) {
            children.push(<Menu.MenuItem key="vc-games" id="vc-games" label="Play a game" action={openGames} />);
        }
    },

    commands: [{
        name: "play",
        description: "Play a game with a friend",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => openGames()
    }]
});
