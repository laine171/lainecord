/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { showNotification } from "@api/Notifications";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_AUTHOR } from "@shared/branding";
import { openPrivateChannel } from "@utils/discord";
import definePlugin from "@utils/types";
import { Menu, UserStore, useState } from "@webpack/common";

import { canSeeUser } from "../privacyMode/state";
import { getName } from "../voiceIsland/parts";
import { Entry, formatDate, getDays, getUpcoming, isDate, MAX_NOTE, settings } from "./settings";

let interval: ReturnType<typeof setInterval> | undefined;

function save(id: string, entry: Entry | null) {
    const { [id]: _, ...others } = settings.store.people;
    settings.store.people = entry ? { ...others, [id]: entry } : { ...others };
}

function Editor({ id, close }: { id: string; close(): void; }) {
    const old = settings.store.people[id];
    const [month, setMonth] = useState(old?.month ?? 0);
    const [day, setDay] = useState(old?.day ?? 1);
    const [note, setNote] = useState(old?.note ?? "");
    const months = Array.from({ length: 12 }, (_, i) => {
        const date = new Date(2024, i, 1);
        return { long: date.toLocaleDateString([], { month: "long" }), short: date.toLocaleDateString([], { month: "short" }) };
    });

    return (
        <>
            <div className="vc-bday-months" role="radiogroup" aria-label="Month">
                {months.map((name, i) => (
                    <button key={i} type="button" role="radio" aria-checked={month === i + 1} aria-label={name.long} onClick={() => {
                        // Choosing it again takes the birthday away
                        const m = month === i + 1 ? 0 : i + 1;
                        setMonth(m);
                        if (m) setDay(Math.min(day, getDays(m)));
                    }}>{name.short}</button>
                ))}
            </div>
            {month > 0 && (
                <div className="vc-bday-days" role="radiogroup" aria-label="Day">
                    {Array.from({ length: getDays(month) }, (_, i) => (
                        <button key={i} type="button" role="radio" aria-checked={day === i + 1} aria-label={String(i + 1)} onClick={() => setDay(i + 1)}>{i + 1}</button>
                    ))}
                </div>
            )}
            <p>{month ? `Birthday on ${formatDate({ month, day })}. You get a reminder that day.` : "Choose a month to add a birthday."}</p>
            <textarea className="vc-sheet-input" style={{ height: 80 }} aria-label="Note" placeholder="Note, only you can see it" maxLength={MAX_NOTE} value={note} onChange={e => setNote(e.currentTarget.value)} />
            <div className="vc-sheet-row vc-sheet-end">
                {old && <SheetButton onClick={() => {
                    save(id, null);
                    close();
                }}>Delete</SheetButton>}
                <SheetButton primary disabled={!month && !note.trim()} onClick={() => {
                    const same = old?.month === month && old?.day === day;
                    save(id, { month, day: month ? day : 0, note: note.trim(), told: same ? old.told : undefined });
                    close();
                }}>Save</SheetButton>
            </div>
        </>
    );
}

export const openBirthday = (id: string) => openSheet("Birthday and note", `For ${getName(id)}. It stays on your PC.`, close => <Editor id={id} close={close} />);

function List() {
    const { people } = settings.use(["people"]);
    const upcoming = getUpcoming().filter(u => canSeeUser(u.id));
    const notes = Object.entries(people).filter(([id, e]) => !isDate(e.month, e.day) && e.note && canSeeUser(id));
    if (!upcoming.length && !notes.length) return <p>Right click a person and choose Birthday and note.</p>;
    return (
        <div className="vc-sheet-list">
            {[...upcoming.map(u => [u.id, u.entry] as const), ...notes].map(([id, entry]) => (
                <button key={id} type="button" className="vc-sheet-item" onClick={() => openBirthday(id)}>
                    <div>
                        <b>{getName(id)}{isDate(entry.month, entry.day) && `, ${formatDate(entry)}`}</b>
                        {entry.note && <span>{entry.note}</span>}
                    </div>
                </button>
            ))}
        </div>
    );
}

export const openBirthdays = () => openSheet("Birthdays and notes", undefined, () => <List />);

function check() {
    const year = new Date().getFullYear();
    for (const { id, entry, days } of getUpcoming()) {
        if (days !== 0 || entry.told === year || !canSeeUser(id) || !UserStore.getUser(id)) continue;
        save(id, { ...entry, told: year });
        showNotification({
            title: `${getName(id)} has a birthday today`,
            body: entry.note || "Click to say happy birthday",
            permanent: true,
            noPersist: true,
            onClick: () => {
                if (canSeeUser(id)) openPrivateChannel(id);
            }
        });
    }
}

export default definePlugin({
    name: "Birthdays",
    description: "Remember birthdays and keep private notes about people. You're reminded on the day. Right click a person, or type /birthdays",
    tags: ["Friends", "Utility"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    contextMenus: {
        "user-context"(children, { user }: { user?: { id: string; bot?: boolean; }; }) {
            if (!user || user.bot || user.id === UserStore.getCurrentUser()?.id) return;
            children.push(
                <Menu.MenuGroup key="vc-birthday">
                    <Menu.MenuItem id="vc-birthday-open" label="Birthday and note" action={() => openBirthday(user.id)} />
                </Menu.MenuGroup>
            );
        }
    },

    commands: [{
        name: "birthdays",
        description: "Show birthdays and notes",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => openBirthdays()
    }],

    flux: {
        CONNECTION_OPEN: () => void setTimeout(check, 8000)
    },

    start() {
        setTimeout(check, 8000);
        interval = setInterval(check, 30 * 60_000);
    },

    stop() {
        clearInterval(interval);
    }
});
