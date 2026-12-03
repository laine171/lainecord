/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { isPluginEnabled } from "@api/PluginManager";
import { classNameFactory } from "@utils/css";
import { useTimer } from "@utils/react";
import { ChannelRouter, ChannelStore, GuildStore, NavigationRouter, RelationshipStore, UserStore, useState, useStateFromStores, VoiceStateStore } from "@webpack/common";
import type { ReactNode } from "react";

import { openBirthday, openBirthdays } from "../birthdays";
import { formatDate, getUpcoming, settings as birthdays } from "../birthdays/settings";
import { toggleLobby } from "../lobby";
import { Lobby } from "../lobby/Lobby";
import { settings as lobby } from "../lobby/settings";
import { canSeeChannel, canSeeUser, usePrivacy } from "../privacyMode/state";
import { openList as openReminders } from "../reminders";
import { formatWhen, settings as reminders } from "../reminders/settings";
import { Avatar, getName } from "../voiceIsland/parts";
import { formatMinutes, getDay, getWeek, settings } from "./stats";

const cl = classNameFactory("vc-home-");

const KINDS = [
    ["active", "In Discord", "#ff375f"],
    ["voice", "Voice", "#5ddc3c"],
    ["music", "Music", "#bf5af2"],
    ["focus", "Focus", "#2fc8f0"]
] as const;

function Card({ title, action, className, children }: { title: string; action?: ReactNode; className?: string; children: ReactNode; }) {
    return (
        <section className={`${cl("card")}${className ? ` ${cl(className)}` : ""}`} aria-label={title}>
            <header><h3>{title}</h3>{action}</header>
            {children}
        </section>
    );
}

const RADIUS = 48;
const LENGTH = 2 * Math.PI * RADIUS;

function Activity() {
    settings.use(["days"]);
    const today = getDay();
    const week = getWeek();
    const most = Math.max(1, ...week.map(w => w.minutes));
    const parts = KINDS.filter(([key]) => today[key] > 0);
    const total = parts.reduce((sum, [key]) => sum + today[key], 0);
    // Rounded ends stick out, so every part gives up a bit on both sides
    const gap = parts.length > 1 ? 16 : 0;
    let start = 0;

    return (
        <Card title="Today" className="activity">
            <div className={cl("rings")}>
                <svg viewBox="0 0 120 120" width={96} height={96} fill="none" strokeWidth={13} strokeLinecap="round" role="img" aria-label={`${today.messages} messages. ${KINDS.map(([key, label]) => `${label} ${formatMinutes(today[key])}`).join(", ")}`}>
                    <circle cx={60} cy={60} r={RADIUS} stroke="currentColor" strokeOpacity={0.12} />
                    {parts.map(([key, , color]) => {
                        const length = today[key] / total * LENGTH;
                        const angle = start / LENGTH * 360 - 90;
                        start += length;
                        return <circle key={key} cx={60} cy={60} r={RADIUS} stroke={color} strokeDasharray={`${Math.max(0.1, length - gap)} ${LENGTH}`} strokeDashoffset={-gap / 2} transform={`rotate(${angle} 60 60)`} />;
                    })}
                    <text x={60} y={62} textAnchor="middle" className={cl("count")}>{today.messages}</text>
                    <text x={60} y={77} textAnchor="middle" className={cl("unit")}>{today.messages === 1 ? "message" : "messages"}</text>
                </svg>
                <div className={cl("legend")}>
                    {KINDS.map(([key, label, color]) => (
                        <span key={key}>
                            <i style={{ background: color }} />
                            {label}
                            <b>{formatMinutes(today[key])}</b>
                        </span>
                    ))}
                </div>
            </div>
            <div className={cl("week")} role="img" aria-label={`Last 7 days: ${week.map(w => `${w.date.toLocaleDateString([], { weekday: "long" })} ${formatMinutes(w.minutes)}`).join(", ")}`}>
                {week.map(({ date, minutes }, i) => (
                    <span key={i} title={formatMinutes(minutes)}>
                        <i style={{ height: `${Math.max(6, minutes / most * 100)}%` }} data-today={i === 6} />
                        {date.toLocaleDateString([], { weekday: "narrow" })}
                    </span>
                ))}
            </div>
        </Card>
    );
}

const MAX_VOICE = 5;

function InVoice() {
    usePrivacy();
    const key = useStateFromStores([VoiceStateStore, RelationshipStore], () => RelationshipStore.getFriendIDs()
        .map(id => [id, VoiceStateStore.getVoiceStateForUser(id)?.channelId])
        .filter(([, channelId]) => channelId)
        .map(pair => pair.join(":"))
        .join(","));
    const people = key.split(",").filter(Boolean).map(entry => entry.split(":")).filter(([id, channelId]) => canSeeUser(id) && canSeeChannel(channelId) && ChannelStore.getChannel(channelId));
    return (
        <Card title="In voice now">
            {!people.length && <p>None of your friends are in a call you can see.</p>}
            {people.slice(0, MAX_VOICE).map(([id, channelId]) => {
                const channel = ChannelStore.getChannel(channelId);
                const guild = channel.guild_id ? GuildStore.getGuild(channel.guild_id)?.name : null;
                return (
                    <button key={id} type="button" className={cl("row")} onClick={() => ChannelRouter.transitionToChannel(channelId)}>
                        <Avatar userId={id} size={30} />
                        <span><b>{getName(id)}</b><small>{[channel.name || "Call", guild].filter(Boolean).join(", ")}</small></span>
                    </button>
                );
            })}
            {people.length > MAX_VOICE && <p>and {people.length - MAX_VOICE} more</p>}
        </Card>
    );
}

function Coming() {
    usePrivacy();
    birthdays.use(["people"]);
    const { list } = reminders.use(["list"]);
    const next = isPluginEnabled("Reminders") ? list.filter(r => canSeeChannel(r.channelId)).sort((a, b) => a.at - b.at).slice(0, 3) : [];
    const days = isPluginEnabled("Birthdays") ? getUpcoming().filter(u => canSeeUser(u.id)).slice(0, 3) : [];
    return (
        <Card title="Coming up">
            {!next.length && !days.length && <p>Reminders and birthdays show up here.</p>}
            {days.map(({ id, entry, days: left }) => (
                <button key={id} type="button" className={cl("row")} onClick={() => openBirthday(id)}>
                    <Avatar userId={id} size={30} />
                    <span><b>{getName(id)}</b><small>Birthday {left === 0 ? "today" : left === 1 ? "tomorrow" : formatDate(entry)}</small></span>
                </button>
            ))}
            {next.map(r => (
                <button key={r.id} type="button" className={cl("row")} onClick={() => NavigationRouter.transitionTo(`/channels/${r.guildId ?? "@me"}/${r.channelId}/${r.messageId}`)}>
                    <Avatar userId={r.authorId} size={30} />
                    <span><b>{r.text}</b><small>Reminder {formatWhen(r.at)}</small></span>
                </button>
            ))}
            {(next.length > 0 || days.length > 0) && (
                <div className={cl("links")}>
                    {next.length > 0 && <button type="button" onClick={openReminders}>Reminders</button>}
                    {days.length > 0 && <button type="button" onClick={openBirthdays}>Birthdays</button>}
                </div>
            )}
        </Card>
    );
}

function Notes() {
    const [text, setText] = useState(settings.store.notes);
    return (
        <Card title="Notes" className="notes">
            <textarea
                aria-label="Notes"
                placeholder="Only you can see this"
                maxLength={5000}
                value={text}
                onChange={e => {
                    setText(e.currentTarget.value);
                    settings.store.notes = e.currentTarget.value;
                }}
            />
        </Card>
    );
}

function greeting(hour: number) {
    if (hour < 5) return "Good night";
    if (hour < 12) return "Good morning";
    if (hour < 18) return "Good afternoon";
    return "Good evening";
}

export function Home() {
    useTimer({ interval: 30_000 });
    const { collapsed } = settings.use(["collapsed"]);
    const { onHome } = lobby.use(["onHome"]);
    const privacy = usePrivacy();
    const me = useStateFromStores([UserStore], () => UserStore.getCurrentUser()?.id);
    const now = new Date();
    if (!me) return null;

    return (
        <div className={cl("page")} data-collapsed={collapsed}>
            <header className={cl("top")}>
                <div>
                    <h2>{greeting(now.getHours())}, {getName(me)}</h2>
                    <small>{now.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })}</small>
                </div>
                <time>{now.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}</time>
                <button type="button" aria-expanded={!collapsed} onClick={() => settings.store.collapsed = !collapsed}>{collapsed ? "Show lobby and cards" : "Hide lobby and cards"}</button>
            </header>
            {!collapsed && isPluginEnabled("Lobby") && onHome && <Lobby onExpand={toggleLobby} />}
            {!collapsed && (
                <div className={cl("grid")}>
                    <Activity />
                    <InVoice />
                    <Coming />
                    {/* Whoever is watching shouldn't read these */}
                    {!privacy && <Notes />}
                </div>
            )}
        </div>
    );
}
