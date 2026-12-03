/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { showNotification } from "@api/Notifications";
import { isPluginEnabled } from "@api/PluginManager";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { ChannelStore, Menu, NavigationRouter, SelectedChannelStore, showToast, UserStore, useState } from "@webpack/common";

import { blocksMessage } from "../privacyMode/control";
import { getName } from "../voiceIsland/parts";
import { canReply } from "../voiceIsland/reply";
import { pushBanner } from "../voiceIsland/store";
import { startGame } from "./Card";
import { CHOICES, findGame, GAMES, GameType, getCount, play } from "./game";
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
    openSheet("Play a game", "Choosing one sends an invite. Each of you gets one message that changes with every move, and your friend needs Lainecord to see the board.", close => <Picker channelId={channelId} close={close} />);
}

/** The last move told about for each game, since a message can be updated without its text changing */
const told = new Map<string, number>();

/** Moves change a message instead of sending a new one, and Discord doesn't notify about changed messages */
function tellTurn(message: any) {
    const game = findGame(message?.content);
    const channelId = message?.channel_id;
    if (!game || !channelId || message.author?.id === UserStore.getCurrentUser()?.id) return;
    const count = getCount(game);
    if (told.get(game.id) === count) return;
    told.set(game.id, count);
    if (told.size > 100) told.delete(told.keys().next().value!);
    // Seen anyway when the chat is open
    if (channelId === SelectedChannelStore.getChannelId() && document.hasFocus()) return;
    if (ChannelStore.getChannel(channelId)?.type !== 1 || blocksMessage(channelId)) return;
    if (game.type !== "r" && play(game)?.winner != null) return;
    if (game.type === "r" && count !== 1) return;

    const name = getName(message.author.id), text = `Your turn in ${GAMES[game.type].name}`;
    if (document.hasFocus() && isPluginEnabled("VoiceIsland"))
        pushBanner({ id: `game-${game.id}-${count}`, channelId, authorId: message.author.id, title: name, text });
    else
        showNotification({ title: name, body: text, onClick: () => NavigationRouter.transitionTo(`/channels/@me/${channelId}`) });
}

export default definePlugin({
    name: "ChatGames",
    description: "Play tic-tac-toe, Connect 4, chess or rock paper scissors in direct messages. Type /play. Both of you need this client",
    tags: ["Fun", "Chat"],
    authors: [CLIENT_AUTHOR],
    dependencies: ["CodeCards"],
    enabledByDefault: true,
    settings,

    flux: {
        MESSAGE_UPDATE({ message }: { message: any; }) {
            try {
                tellTurn(message);
            } catch { }
        }
    },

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
