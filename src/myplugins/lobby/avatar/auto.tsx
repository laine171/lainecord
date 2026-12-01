/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { SettingsStore } from "@api/Settings";
import { getUserSettingLazy } from "@api/UserSettings";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { FluxDispatcher, PresenceStore, RelationshipStore, UserStore, useState } from "@webpack/common";

import { AUTO_NAME, AUTO_SIGN, encode, isAuto } from "./options";
import { getMine, settings } from "./store";

/*
 * Friends get your avatar by themselves: its code is part of your activity for a few seconds.
 * That only happens while a friend is online who doesn't have it yet, so most of the time there is nothing to see.
 * Other people can see it too, so it only happens after somebody turned it on.
 */

const ShowActivity = getUserSettingLazy<boolean>("status", "showCurrentGame")!;
const SOCKET = "LobbyAvatar";
const ASK_AFTER = 12_000;
const SHOWN = 25_000;
const PAUSE = 5 * 60_000;
const DAY = 24 * 60 * 60_000;
/** Somebody could have installed it since */
const AGAIN = 7 * DAY;
const MAX_TOLD = 500;

let running = false;
let sent: string | null = null;
let lastTime = 0;
let lastState: string | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let hideTimer: ReturnType<typeof setTimeout> | undefined;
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

const isOnline = (id: string) => !["offline", "invisible", "unknown"].includes(PresenceStore.getStatus(id) ?? "unknown");

/** Who got this avatar, and when */
function getTold(state: string): Record<string, number> {
    const { told } = settings.store;
    return told?.state === state ? { ...told.at } : {};
}

function getWaiting(state: string, now: number) {
    const told = getTold(state);
    return RelationshipStore.getFriendIDs().filter(id => isOnline(id) && !(now - (told[id] ?? 0) < AGAIN));
}

function hide() {
    clearTimeout(hideTimer);
    hideTimer = undefined;
    if (sent) send(null);
}

function check() {
    clearTimeout(timer);
    const state = running ? getState() : null;
    if (sent && sent !== state) hide();
    if (!state || sent) return;

    const now = Date.now();
    const waiting = getWaiting(state, now);
    if (!waiting.length) return;
    // A new avatar doesn't have to wait
    const left = state === lastState ? lastTime + PAUSE - now : 0;
    if (left > 0) return void (timer = setTimeout(check, left));

    lastTime = now;
    lastState = state;
    send(state);
    hideTimer = setTimeout(() => {
        hide();
        if (getState() !== state) return update();
        const at = Object.entries({ ...getTold(state), ...Object.fromEntries(waiting.filter(isOnline).map(id => [id, Date.now()])) });
        settings.store.told = { state, at: Object.fromEntries(at.sort((a, b) => b[1] - a[1]).slice(0, MAX_TOLD)) };
        update(PAUSE);
    }, SHOWN);
}

function update(wait = 3000) {
    if (!running) return;
    clearTimeout(timer);
    timer = setTimeout(check, wait);
}

const onSetting = () => update();

/** Somebody came online */
export function onPresence(updates: unknown) {
    if (!running || sent || !settings.store.auto || !Array.isArray(updates)) return;
    if (updates.some(u => u?.user?.id && RelationshipStore.isFriend(u.user.id))) update(8000);
}

/** A friend shows theirs, so they have Lainecord now and may be missing yours */
export function onFriendAvatar(id: string) {
    const state = running && !sent ? getState() : null;
    if (!state) return;
    const { [id]: last, ...at } = getTold(state);
    if (!last || Date.now() - last < DAY) return;
    settings.store.told = { state, at };
    update();
}

export function setAuto(on: boolean) {
    settings.store.asked = true;
    settings.store.auto = on;
    // Turned on by hand, so there is no reason to wait
    lastTime = 0;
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
            <p>It works through your activity. For a few seconds, other people can see that you are playing "{AUTO_NAME}", with a short code below it. That only happens while a friend is online who doesn't have your avatar yet. You can turn it off in your avatar at any time.</p>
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

/** What Discord itself would show, without our few seconds */
const shownLists = new WeakMap<object, any[]>();

function withoutAuto(list: any) {
    if (!Array.isArray(list) || !list.some(isAuto)) return list;
    let shown = shownLists.get(list);
    // The same one every time, so nothing is drawn again
    if (!shown) shownLists.set(list, shown = list.filter(a => !isAuto(a)));
    return shown;
}

// Discord's stores aren't there yet while this file loads
const getStore = () => PresenceStore as any;
let originals: Record<string, (...args: any[]) => any> | null = null;

/** Lainecord doesn't show it at all */
function hideFromView() {
    const store = getStore();
    if (originals || !store?.getActivities) return;
    const { getActivities, getPrimaryActivity } = store;
    originals = { getActivities };
    store.getActivities = (...args: any[]) => withoutAuto(getActivities.apply(store, args));
    if (typeof getPrimaryActivity !== "function") return;
    originals.getPrimaryActivity = getPrimaryActivity;
    store.getPrimaryActivity = (...args: any[]) => {
        const first = getPrimaryActivity.apply(store, args);
        return isAuto(first) ? store.getActivities(...args)?.[0] ?? null : first;
    };
}

function showInView() {
    const store = getStore();
    if (!originals) return;
    for (const [name, original] of Object.entries(originals)) store[name] = original;
    originals = null;
}

/** Everything, for reading codes */
export const getAllActivities = (id: string) => originals ? originals.getActivities.call(getStore(), id) : getStore()?.getActivities(id);

export function startAuto() {
    running = true;
    hideFromView();
    SettingsStore.addChangeListener("plugins.Lobby.mine", onSetting);
    SettingsStore.addChangeListener("plugins.Lobby.auto", onSetting);
    // Friends aren't online yet right after the start
    update(10_000);
    askTimer = setTimeout(askOnce, ASK_AFTER);
}

export function stopAuto() {
    running = false;
    showInView();
    clearTimeout(askTimer);
    clearTimeout(timer);
    SettingsStore.removeChangeListener("plugins.Lobby.mine", onSetting);
    SettingsStore.removeChangeListener("plugins.Lobby.auto", onSetting);
    hide();
}

export function onReconnect() {
    hideFromView();
    update(10_000);
}
