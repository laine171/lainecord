/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SettingsStore } from "@api/Settings";
import { getUserSettingLazy } from "@api/UserSettings";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { FluxDispatcher, UserStore, useState } from "@webpack/common";

import { AUTO_NAME, AUTO_SIGN, encode } from "./options";
import { getMine, settings } from "./store";

/*
 * Friends get your avatar by themselves: its code is part of your activity, like the game you play.
 * Other people can see that activity, so it only happens after somebody turned it on.
 */

const ShowActivity = getUserSettingLazy<boolean>("status", "showCurrentGame")!;
const SOCKET = "LobbyAvatar";
const ASK_AFTER = 12_000;

let running = false;
let sent: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let askTimer: ReturnType<typeof setTimeout> | undefined;

function getState() {
    const mine = settings.store.auto ? getMine() : null;
    return mine ? AUTO_SIGN + encode(mine).slice("lainecord:".length) : null;
}

function send(state: string | null) {
    sent = state;
    FluxDispatcher.dispatch({
        type: "LOCAL_ACTIVITY_UPDATE",
        socketId: SOCKET,
        activity: state ? { application_id: "0", name: AUTO_NAME, type: 0, state, flags: 1 } : null
    } as any);
}

/** Not more often than every few seconds, while you try things out */
function update() {
    clearTimeout(timer);
    timer = setTimeout(() => {
        const state = running ? getState() : null;
        if (state !== sent) send(state);
    }, 3000);
}

export function setAuto(on: boolean) {
    settings.store.asked = true;
    settings.store.auto = on;
    update();
}

const isHidden = () => {
    try {
        return ShowActivity.getSetting() === false;
    } catch {
        return false;
    }
};

function Ask({ close }: { close(): void; }) {
    const [hidden, setHidden] = useState(isHidden);
    return (
        <>
            <p>Friends on Lainecord then always have your newest avatar, without any messages. If they turn it on too, you have theirs.</p>
            <p>It works through your activity. Other people see that you are playing "{AUTO_NAME}", with a short code below it. You can turn it off in your avatar at any time.</p>
            {hidden && <p><b>Discord hides your activity right now, so nobody would get it.</b></p>}
            <div className="vc-sheet-row vc-sheet-end">
                <SheetButton onClick={() => {
                    setAuto(false);
                    close();
                }}>Not now</SheetButton>
                {hidden && (
                    <SheetButton onClick={() => {
                        ShowActivity.updateSetting(true);
                        setHidden(false);
                    }}>Show my activity</SheetButton>
                )}
                <SheetButton primary data-autofocus onClick={() => {
                    setAuto(true);
                    close();
                }}>Turn on</SheetButton>
            </div>
        </>
    );
}

export const openAsk = () => openSheet("Show friends your avatar automatically?", undefined, close => <Ask close={close} />);

/** Once, as soon as there is something to share. Never on top of something else */
function askOnce() {
    clearTimeout(askTimer);
    if (!running || settings.store.asked || settings.store.auto) return;
    if (!getMine() || !UserStore.getCurrentUser() || !document.hasFocus() || document.querySelector(".vc-overlay")) {
        askTimer = setTimeout(askOnce, 15_000);
        return;
    }
    settings.store.asked = true;
    openAsk();
}

export function startAuto() {
    running = true;
    SettingsStore.addChangeListener("plugins.Lobby.mine", update);
    SettingsStore.addChangeListener("plugins.Lobby.auto", update);
    update();
    askTimer = setTimeout(askOnce, ASK_AFTER);
}

export function stopAuto() {
    running = false;
    clearTimeout(askTimer);
    clearTimeout(timer);
    SettingsStore.removeChangeListener("plugins.Lobby.mine", update);
    SettingsStore.removeChangeListener("plugins.Lobby.auto", update);
    if (sent) send(null);
}

/** Discord forgets it when the connection is new */
export function onReconnect() {
    sent = null;
    update();
}
