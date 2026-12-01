/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { CUSTOM, getGlows, getPreset, parseCustom } from "@api/GlassThemes/presets";
import { exportTheme, parseTheme } from "@api/GlassThemes/share";
import { isPluginEnabled } from "@api/PluginManager";
import { Settings } from "@api/Settings";
import ErrorBoundary from "@components/ErrorBoundary";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { RelationshipStore, showToast, useEffect, useRef, UserStore, useState } from "@webpack/common";

import { GameCard } from "../chatGames/Card";
import { drawAvatar, drawPet } from "../lobby/avatar/drawAvatar";
import { openMyAvatar } from "../lobby/avatar/Editor";
import { decode } from "../lobby/avatar/options";
import { sendAvatar } from "../lobby/avatar/SendSheet";
import { isPrivateChannel } from "../lobby/avatar/share";
import { getMine } from "../lobby/avatar/store";
import { drawRoom, ROOM_H, ROOM_W } from "../lobby/room/drawRoom";
import type { Room } from "../lobby/room/room";
import { openMyRoom, openRoomOf } from "../lobby/room/RoomSheet";
import { getName } from "../voiceIsland/parts";
import { findCard } from "./find";

function AvatarCard({ code, authorId, mine, channelId }: { code: string; authorId: string; mine: boolean; channelId: string | null; }) {
    const [sent, setSent] = useState(false);
    const hasMine = !!getMine();
    const friend = mine || RelationshipStore.isFriend(authorId);
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const ctx = ref.current?.getContext("2d"), avatar = decode(code);
        if (!ctx || !avatar) return;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, 240, 280);
        ctx.translate(avatar.pet ? 104 : 120, 262);
        ctx.scale(2.2, 2.2);
        if (avatar.pet) {
            ctx.save();
            ctx.translate(38, 2);
            drawPet(ctx, avatar.pet, 1);
            ctx.restore();
        }
        drawAvatar(ctx, avatar, { time: 1, waving: true, mood: "happy" });
    }, [code]);
    return (
        <div className="vc-card vc-card-avatar">
            <canvas ref={ref} width={240} height={280} aria-hidden />
            <div>
                <b>{mine ? "Your avatar" : `${getName(authorId)}'s avatar`}</b>
                <p>{mine ? "Friends on Lainecord see you like this." : friend ? "You see them like this now." : "You only see avatars of your friends."}</p>
                <div className="vc-card-row">
                    {!mine && hasMine && channelId && (
                        <button type="button" className="vc-card-main" disabled={sent} onClick={async () => {
                            setSent(true);
                            if (!await sendAvatar(channelId)) setSent(false);
                        }}>{sent ? "Sent" : "Send mine back"}</button>
                    )}
                    <button type="button" className={mine || !hasMine ? "vc-card-main" : undefined} onClick={openMyAvatar}>{mine || hasMine ? mine ? "Change it" : "Change mine" : "Make yours"}</button>
                </div>
            </div>
        </div>
    );
}

function RoomCard({ room, authorId, mine }: { room: Room; authorId: string; mine: boolean; }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        const ctx = ref.current?.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(0.75, 0, 0, 0.75, 0, 0);
        drawRoom(ctx, room, 1);
    });
    return (
        <div className="vc-card vc-card-room">
            <canvas ref={ref} width={ROOM_W * 0.75} height={ROOM_H * 0.75} aria-hidden />
            <div>
                <b>{mine ? "Your room" : `${getName(authorId)}'s room`}</b>
                <button type="button" className="vc-card-main" onClick={() => mine ? openMyRoom() : openRoomOf(authorId, room)}>{mine ? "Decorate" : "Visit"}</button>
            </div>
        </div>
    );
}

function ThemeCard({ code }: { code: string; }) {
    const theme = parseTheme(code)!;
    const preset = (theme.preset === CUSTOM && parseCustom(theme.custom)) || getPreset(theme.preset);
    const before = useRef<string | null>(null);
    return (
        <div className="vc-card vc-card-theme">
            <i style={{ background: `${getGlows(preset)}, ${preset.dark}` }}><span style={{ background: theme.customAccent || preset.accent }} /></i>
            <div>
                <b>{preset.name} theme</b>
                <div className="vc-card-row">
                    <button type="button" className="vc-card-main" onClick={() => {
                        before.current = exportTheme(Settings.glassTheme);
                        Object.assign(Settings.glassTheme, theme, { enabled: true });
                        showToast({ text: "Theme applied", variant: "success" });
                    }}>Use theme</button>
                    <button type="button" onClick={() => {
                        const old = before.current && parseTheme(before.current);
                        if (!old) return showToast({ text: "Use it first", variant: "critical" });
                        Object.assign(Settings.glassTheme, old);
                    }}>Put mine back</button>
                </div>
            </div>
        </div>
    );
}

export function Card({ message }: { message?: any; }) {
    const card = findCard(message?.content);
    if (!card || !message?.author || message.author.bot) return null;
    const { found, only } = card;
    const authorId: string = message.author.id;
    const mine = authorId === UserStore.getCurrentUser()?.id;
    if (found.kind === "game" && !isPluginEnabled("ChatGames")) return null;
    return (
        <div className="vc-card-wrap" data-only={only}>
            {found.kind === "avatar" && <AvatarCard code={found.code} authorId={authorId} mine={mine} channelId={isPrivateChannel(message.channel_id) ? message.channel_id : null} />}
            {found.kind === "room" && <RoomCard room={found.room} authorId={authorId} mine={mine} />}
            {found.kind === "theme" && <ThemeCard code={found.code} />}
            {found.kind === "game" && <GameCard key={found.game.id} game={found.game} message={message} />}
        </div>
    );
}

export default definePlugin({
    name: "CodeCards",
    description: "Shows avatar, room, theme and game codes in messages as cards",
    tags: ["Chat", "Appearance"],
    authors: [CLIENT_AUTHOR],
    dependencies: ["MessageAccessoriesAPI"],
    enabledByDefault: true,

    renderMessageAccessory: props => <ErrorBoundary noop><Card message={props.message} /></ErrorBoundary>
});
