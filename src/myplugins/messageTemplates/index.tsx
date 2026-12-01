/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ApplicationCommandInputType } from "@api/Commands";
import { definePluginSettings } from "@api/Settings";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_AUTHOR } from "@shared/branding";
import { insertTextIntoChatInputBox } from "@utils/discord";
import definePlugin, { OptionType } from "@utils/types";
import { DraftStore, DraftType, SelectedChannelStore, useState } from "@webpack/common";

import { matchesShortcut } from "../privacyMode/shortcut";

interface Template {
    id: string;
    name: string;
    text: string;
}

const MAX_TEMPLATES = 50;
const MAX_LENGTH = 4000;

const settings = definePluginSettings({
    shortcut: {
        type: OptionType.STRING,
        description: "Keyboard shortcut, like Ctrl+Shift+L",
        default: "Ctrl+Shift+L"
    },
    templates: {
        type: OptionType.CUSTOM,
        default: [] as Template[]
    }
});

function Editor({ template, onSave, onCancel }: { template: Template; onSave(t: Template): void; onCancel(): void; }) {
    const [name, setName] = useState(template.name);
    const [text, setText] = useState(template.text);
    return (
        <>
            <input data-autofocus className="vc-sheet-input" aria-label="Name" placeholder="Name" maxLength={60} value={name} onChange={e => setName(e.currentTarget.value)} />
            <textarea className="vc-sheet-input" style={{ height: 160 }} aria-label="Message" placeholder="Message" maxLength={MAX_LENGTH} value={text} onChange={e => setText(e.currentTarget.value)} />
            <div className="vc-sheet-row vc-sheet-end">
                <SheetButton onClick={onCancel}>Cancel</SheetButton>
                <SheetButton primary disabled={!text.trim()} onClick={() => onSave({ ...template, name: name.trim() || text.trim().slice(0, 40), text })}>Save</SheetButton>
            </div>
        </>
    );
}

function Picker({ close, draft }: { close(): void; draft: string; }) {
    const { templates } = settings.use(["templates"]);
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    const [editing, setEditing] = useState<Template | null>(null);

    const search = query.trim().toLowerCase();
    const found = templates.filter(t => !search || t.name.toLowerCase().includes(search) || t.text.toLowerCase().includes(search));
    const full = templates.length >= MAX_TEMPLATES;
    const create = (text: string) => setEditing({ id: crypto.randomUUID(), name: "", text });

    function insert(template: Template) {
        close();
        // The chat box only listens again once this is gone. Nothing is sent
        setTimeout(() => insertTextIntoChatInputBox(template.text), 60);
    }

    if (editing) return (
        <Editor
            template={editing}
            onCancel={() => setEditing(null)}
            onSave={t => {
                settings.store.templates = templates.some(o => o.id === t.id) ? templates.map(o => o.id === t.id ? t : o) : [...templates, t];
                setEditing(null);
            }}
        />
    );

    return (
        <>
            <input
                data-autofocus
                className="vc-sheet-input"
                aria-label="Search templates"
                placeholder="Search"
                value={query}
                onChange={e => {
                    setQuery(e.currentTarget.value);
                    setActive(0);
                }}
                onKeyDown={e => {
                    if (e.key === "ArrowDown") setActive(Math.min(found.length - 1, active + 1));
                    else if (e.key === "ArrowUp") setActive(Math.max(0, active - 1));
                    else if (e.key === "Enter" && found[active]) insert(found[active]);
                    else return;
                    e.preventDefault();
                }}
            />
            {found.length > 0 && (
                <div className="vc-sheet-list">
                    {found.map((t, i) => (
                        <div key={t.id} className="vc-sheet-item" data-active={i === active} onMouseEnter={() => setActive(i)}>
                            <div style={{ cursor: "pointer" }} onClick={() => insert(t)}>
                                <b>{t.name}</b>
                                <span style={{ whiteSpace: "nowrap" }}>{t.text}</span>
                            </div>
                            <SheetButton className="vc-sheet-button vc-sheet-small" onClick={() => setEditing(t)}>Edit</SheetButton>
                            <SheetButton className="vc-sheet-button vc-sheet-small" aria-label={`Delete ${t.name}`} onClick={() => settings.store.templates = templates.filter(o => o.id !== t.id)}>Delete</SheetButton>
                        </div>
                    ))}
                </div>
            )}
            {!found.length && <p>{templates.length ? "Nothing found." : "Save a reply you send a lot, then insert it with two keys."}</p>}
            <div className="vc-sheet-row vc-sheet-end">
                {draft.trim() && <SheetButton disabled={full} onClick={() => create(draft)}>Save what I typed</SheetButton>}
                <SheetButton primary disabled={full} onClick={() => create("")}>New template</SheetButton>
            </div>
        </>
    );
}

export function open() {
    const draft = DraftStore.getDraft(SelectedChannelStore.getChannelId(), DraftType.ChannelMessage) ?? "";
    openSheet("Templates", "Press Enter to put one in the chat box", close => <Picker close={close} draft={draft} />);
}

function onKeyDown(e: KeyboardEvent) {
    if (e.repeat || !matchesShortcut(e, settings.store.shortcut)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    open();
}

export default definePlugin({
    name: "MessageTemplates",
    description: "Save replies you send a lot and insert them with Ctrl+Shift+L or /templates. Nothing is sent by itself",
    tags: ["Chat", "Utility"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    commands: [{
        name: "templates",
        description: "Insert a saved message",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => open()
    }],

    start() {
        document.addEventListener("keydown", onKeyDown, true);
    },

    stop() {
        document.removeEventListener("keydown", onKeyDown, true);
    }
});
