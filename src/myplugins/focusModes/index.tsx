/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { PRESETS } from "@api/GlassThemes/presets";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { ApplicationStreamingStore, RunningGameStore, useState } from "@webpack/common";

import { blocksMessage, changeMode, check, getActive, getMode, Mode, MODE_IDS, ModeId, MODES, settings, Status, turnOff, turnOffByHand, turnOn } from "./modes";

/** Games often restart themselves, and launchers come and go */
const GAME_DELAY = 8000;

let interval: ReturnType<typeof setInterval> | undefined;
let gameTimer: ReturnType<typeof setTimeout> | undefined;
let gaming = false;

function Switch({ label, value, onChange }: { label: string; value: boolean; onChange(value: boolean): void; }) {
    return (
        <button type="button" role="switch" aria-checked={value} className="vc-sheet-item vc-focus-switch" onClick={() => onChange(!value)}>
            <div><b>{label}</b></div>
            <i />
        </button>
    );
}

const STATUSES: [Status, string][] = [["", "Leave it"], ["dnd", "Do Not Disturb"], ["idle", "Idle"], ["invisible", "Invisible"]];

function Editor({ id, back }: { id: ModeId; back(): void; }) {
    settings.use(["modes"]);
    const mode = getMode(id);
    const change = (c: Partial<Mode>) => changeMode(id, c);
    return (
        <>
            <div className="vc-sheet-list">
                <Switch label="Turn off notifications" value={mode.silence} onChange={silence => change({ silence })} />
                <Switch label="Lite mode" value={mode.lite} onChange={lite => change({ lite })} />
                <Switch label="Privacy Mode (stays on afterwards)" value={mode.privacy} onChange={privacy => change({ privacy })} />
                {MODES[id].auto && <Switch label={MODES[id].auto} value={mode.auto} onChange={auto => change({ auto })} />}
            </div>
            <div className="vc-focus-chips" role="group" aria-label="Status">
                <span>Status</span>
                {STATUSES.map(([value, label]) => <button key={value} type="button" aria-pressed={mode.status === value} onClick={() => change({ status: value })}>{label}</button>)}
            </div>
            <div className="vc-focus-chips" role="group" aria-label="Theme">
                <span>Theme</span>
                <button type="button" aria-pressed={!mode.preset} onClick={() => change({ preset: "" })}>Leave it</button>
                {Object.entries(PRESETS).map(([value, { name }]) => <button key={value} type="button" aria-pressed={mode.preset === value} onClick={() => change({ preset: value })}>{name}</button>)}
            </div>
            <div className="vc-focus-chips">
                <span>Every day</span>
                <input type="time" aria-label="From" value={mode.from} onChange={e => change({ from: e.currentTarget.value })} />
                <span>to</span>
                <input type="time" aria-label="To" value={mode.to} onChange={e => change({ to: e.currentTarget.value })} />
                {(mode.from || mode.to) && <button type="button" onClick={() => change({ from: "", to: "" })}>Clear</button>}
            </div>
            <div className="vc-sheet-row vc-sheet-end"><SheetButton primary onClick={back}>Done</SheetButton></div>
        </>
    );
}

function describe(id: ModeId) {
    const { silence, lite, privacy, preset, status, from, to, auto } = getMode(id);
    return [
        silence && "notifications off",
        status && STATUSES.find(([s]) => s === status)?.[1],
        lite && "Lite mode",
        privacy && "Privacy Mode",
        preset && PRESETS[preset]?.name,
        from && to && `${from} to ${to}`,
        auto && "automatic"
    ].filter(Boolean).join(", ") || "Does nothing yet";
}

export function Picker() {
    settings.use(["modes", "active"]);
    const [editing, setEditing] = useState<ModeId | null>(null);
    const active = getActive()?.id;
    if (editing) return <Editor id={editing} back={() => setEditing(null)} />;
    return (
        <div className="vc-focus-list">
            {MODE_IDS.map(id => (
                <div key={id} className="vc-focus-mode" data-active={active === id}>
                    <button type="button" className="vc-focus-main" aria-pressed={active === id} onClick={() => active === id ? turnOffByHand() : turnOn(id)}>
                        <span><svg viewBox="0 0 24 24" width={22} height={22} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={MODES[id].icon} /></svg></span>
                        <div>
                            <b>{MODES[id].name}</b>
                            <small>{describe(id)}</small>
                        </div>
                    </button>
                    <SheetButton className="vc-sheet-button vc-sheet-small" aria-label={`Edit ${MODES[id].name}`} onClick={() => setEditing(id)}>Edit</SheetButton>
                </div>
            ))}
        </div>
    );
}

export const openFocus = () => openSheet("Focus", "Changes many things at once, and puts them back afterwards", () => <Picker />);

function runCheck() {
    check({ gaming, streaming: !!ApplicationStreamingStore.getCurrentUserActiveStream() });
}

function onGamesChange() {
    clearTimeout(gameTimer);
    gameTimer = setTimeout(() => {
        gaming = !!RunningGameStore.getVisibleGame();
        runCheck();
    }, GAME_DELAY);
}

export default definePlugin({
    name: "FocusModes",
    description: "Gaming, Sleep, Streaming and Work modes that change your status, notifications, theme and Lite mode together. By hand, on a schedule, or while a game runs. Type /focus-mode",
    tags: ["Notifications", "Utility"],
    authors: [CLIENT_AUTHOR],
    dependencies: ["UserSettingsAPI"],
    enabledByDefault: true,
    settings,

    patches: [
        {
            // Message notifications and their sounds
            find: ".SUPPRESS_NOTIFICATIONS))return!1",
            replacement: {
                match: /if\(null!=(\i)\.flags&&\(0,\i\.\i\)\(\1\.flags,\i\.\i\.SUPPRESS_NOTIFICATIONS\)\)return!1/,
                replace: "if($self.blocksMessage(arguments[1]))return!1;$&"
            }
        }
    ],

    blocksMessage,

    commands: [{
        name: "focus-mode",
        description: "Choose a focus mode",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => openFocus()
    }],

    flux: {
        RUNNING_GAMES_CHANGE: onGamesChange,
        STREAM_CREATE: () => void setTimeout(runCheck, 500),
        STREAM_DELETE: () => void setTimeout(runCheck, 500),
        CONNECTION_OPEN: () => void setTimeout(onGamesChange, 1000)
    },

    start() {
        interval = setInterval(runCheck, 20_000);
    },

    stop() {
        clearInterval(interval);
        clearTimeout(gameTimer);
        gaming = false;
        turnOff(true);
    }
});
