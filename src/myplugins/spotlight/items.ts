/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { PRESETS } from "@api/GlassThemes/presets";
import { isPluginEnabled } from "@api/PluginManager";
import { Settings } from "@api/Settings";
import { getUserSettingLazy } from "@api/UserSettings";
import { openSettingsTabModal, ThemesTab } from "@components/settings";
import { CLIENT_NAME } from "@shared/branding";
import { openPrivateChannel } from "@utils/discord";
import { Logger } from "@utils/Logger";
import { findByPropsLazy } from "@webpack";
import { ChannelRouter, ChannelStore, FluxDispatcher, GuildChannelStore, GuildStore, IconUtils, MediaEngineStore, NavigationRouter, ReadStateStore, RelationshipStore, SelectedChannelStore, showToast, StreamerModeStore, UserStore } from "@webpack/common";

import { openBirthdays } from "../birthdays";
import { openGames } from "../chatGames";
import { openPickerHere } from "../chatWallpapers";
import { openFocus } from "../focusModes";
import { getActive, MODE_IDS, MODES, turnOffByHand, turnOn } from "../focusModes/modes";
import { isFocusRunning, startFocus, stopFocus } from "../focusTimer/timer";
import { openHealth } from "../healthCheck";
import { jump } from "../jumpToUnread";
import { toggleLobby } from "../lobby";
import { openBooth } from "../lobby/avatar/booth";
import { openMyAvatar } from "../lobby/avatar/Editor";
import { openStickers } from "../lobby/avatar/stickers";
import { openMyRoom } from "../lobby/room/RoomSheet";
import { openUnlocks } from "../lobby/UnlocksSheet";
import { open as openTemplates } from "../messageTemplates";
import { toggleMission } from "../missionControl";
import { toggle as toggleNotifications } from "../notificationCenter";
import { openMarkup } from "../photoMarkup";
import { popOutHere } from "../popoutChat";
import { togglePrivacyMode } from "../privacyMode/control";
import { canSeeChannel, canSeeGuild, canSeeUser, isActive } from "../privacyMode/state";
import { openList as openReminders } from "../reminders";
import { replayHere } from "../replay";
import { openRoomCall } from "../roomCalls/RoomCall";
import { isSleepTimerRunning, PRESET_MINUTES, startSleepTimer, stopSleepTimer } from "../sleepTimer/timer";
import * as spotify from "../spotifyPanel/api";
import { togglePanel } from "../spotifyPanel/settings";
import { toggleTown } from "../town/Town";
import { isVibeOn, toggleVibe } from "../vibeSync";
import { getName } from "../voiceIsland/parts";
import { SpotifyStore } from "../voiceIsland/SpotifyStore";
import { updateIsland } from "../voiceIsland/store";
import { openWrapped } from "../wrapped/Wrapped";
import { formatMinutes, Item, parseCommand } from "./search";

const AudioActions = findByPropsLazy("toggleSelfMute", "toggleSelfDeaf");
const VoiceActions = findByPropsLazy("selectVoiceChannel", "selectPrivateChannel");
const StatusSetting = getUserSettingLazy<string>("status", "status")!;
const logger = new Logger("Spotlight");

const ICONS = {
    chat: "M4 5h16v11H9l-5 4z",
    hash: "M9 3L7 21M17 3l-2 18M4 8h17M3 16h17",
    timer: "M12 5a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 9v4l3 2M9 2h6",
    moon: "M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z",
    music: "M9 18V6l10-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
    palette: "M12 3a9 9 0 1 0 0 18c1.7 0 2-1.3 1.3-2.3-.8-1.2 0-2.7 1.7-2.7h2a4 4 0 0 0 4-4c0-5-4-9-9-9z",
    shield: "M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z",
    mic: "M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
    sliders: "M4 8h9M19 8h1M4 16h1M11 16h9M16 5.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM8 13.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z",
    image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4"
};

/** Everything that can be opened. Read once, when Spotlight opens */
export function getChats(): Item[] {
    const items: Item[] = [];
    const current = SelectedChannelStore.getChannelId();
    const withDm = new Set<string>();
    let suggested = 0;

    for (const channel of ChannelStore.getSortedPrivateChannels()) {
        const recipient = channel.getRecipientId?.();
        if (recipient) withDm.add(recipient);
        if (!canSeeChannel(channel.id)) continue;
        const user = recipient && UserStore.getUser(recipient);
        const unread = ReadStateStore.hasUnread(channel.id);
        items.push({
            id: channel.id,
            title: channel.name || (recipient ? getName(recipient) : channel.recipients?.map(id => getName(id)).join(", ") || "Group"),
            detail: unread ? "Unread message" : recipient ? "Direct message" : "Group",
            keywords: user ? user.username : undefined,
            image: user ? user.getAvatarURL(null, 64, false) : undefined,
            icon: ICONS.chat,
            bonus: unread ? 14 : 8,
            suggested: channel.id !== current && suggested++ < 4,
            run: () => ChannelRouter.transitionToChannel(channel.id)
        });
    }

    for (const id of RelationshipStore.getFriendIDs()) {
        const user = UserStore.getUser(id);
        if (!user || withDm.has(id) || !canSeeUser(id)) continue;
        items.push({ id, title: getName(id), detail: "Friend", keywords: user.username, image: user.getAvatarURL(null, 64, false), icon: ICONS.chat, bonus: 6, run: () => attempt(openPrivateChannel(id)) });
    }

    for (const guildId of GuildStore.getGuildIds()) {
        const guild = GuildStore.getGuild(guildId);
        if (!guild || !canSeeGuild(guildId)) continue;
        const image = guild.icon ? IconUtils.getGuildIconURL({ id: guildId, icon: guild.icon, size: 64 }) : undefined;
        items.push({ id: guildId, title: guild.name, detail: "Server", image, icon: ICONS.chat, bonus: 4, run: () => NavigationRouter.transitionToGuild(guildId) });
        for (const { channel } of GuildChannelStore.getChannels(guildId).SELECTABLE) {
            items.push({ id: channel.id, title: channel.name, detail: guild.name, searchDetail: true, icon: ICONS.hash, run: () => ChannelRouter.transitionToChannel(channel.id) });
        }
    }
    return items;
}

function attempt(action: Promise<unknown>) {
    action.catch(e => {
        logger.error(e);
        showToast({ text: e instanceof spotify.SpotifyError ? e.message : "That didn't work. Try again.", variant: "critical" });
    });
}

async function playSearch(text: string) {
    const { Songs } = await spotify.search(text);
    if (!Songs.length) throw new spotify.SpotifyError(`Spotify has nothing called ${text}.`);
    await spotify.play(Songs[0].uri);
    showToast({ text: `Playing ${Songs[0].name}`, variant: "success" });
}

export function getCommands(): Item[] {
    const items: Item[] = [];
    const add = (id: string, title: string, keywords: string, icon: string, run: () => void, more: Partial<Item> = {}) =>
        items.push({ id: `do-${id}`, title, detail: "Command", keywords, icon, bonus: 5, run, ...more });

    if (isPluginEnabled("JumpToUnread")) add("unread", "Next unread chat", "jump messages", ICONS.chat, jump, { suggested: true });
    if (isPluginEnabled("PrivacyMode")) add("privacy", isActive() ? "Turn off Privacy Mode" : "Turn on Privacy Mode", "hide stream", ICONS.shield, () => togglePrivacyMode(), { suggested: true });
    if (isFocusRunning()) add("focus-stop", "Stop focus timer", "cancel", ICONS.timer, stopFocus);
    else for (const m of [25, 50]) add(`focus-${m}`, `Focus for ${m} minutes`, "timer pomodoro", ICONS.timer, () => startFocus(m), { suggested: m === 25 });

    if (isPluginEnabled("SleepTimer")) {
        if (isSleepTimerRunning()) add("sleep-stop", "Stop sleep timer", "cancel", ICONS.moon, stopSleepTimer);
        else for (const m of PRESET_MINUTES) add(`sleep-${m}`, `Sleep timer, ${formatMinutes(m)}`, "pause leave night", ICONS.moon, () => startSleepTimer(m));
    }

    if (SpotifyStore.track && spotify.isReady()) {
        const { track, isPlaying } = SpotifyStore;
        add("play", isPlaying ? "Pause music" : "Resume music", "spotify play", ICONS.music, () => attempt(spotify.setPlaying(!isPlaying)), { detail: track.name, suggested: true });
        add("next", "Next song", "spotify skip", ICONS.music, () => attempt(spotify.next()), { detail: "Spotify" });
        add("previous", "Previous song", "spotify back", ICONS.music, () => attempt(spotify.previous()), { detail: "Spotify" });
    }
    if (isPluginEnabled("SpotifyPanel")) add("spotify", "Spotify player", "music open", ICONS.music, togglePanel);

    const inCall = !!SelectedChannelStore.getVoiceChannelId();
    add("mute", MediaEngineStore.isSelfMute() ? "Unmute" : "Mute", "microphone mic", ICONS.mic, () => AudioActions.toggleSelfMute());
    add("deafen", MediaEngineStore.isSelfDeaf() ? "Undeafen" : "Deafen", "sound headphones", ICONS.mic, () => AudioActions.toggleSelfDeaf());
    if (inCall) add("leave", "Leave call", "hang up disconnect voice", ICONS.mic, () => VoiceActions.selectVoiceChannel(null));

    const status = StatusSetting.getSetting();
    add("dnd", status === "dnd" ? "Turn off Do Not Disturb" : "Do Not Disturb", "status dnd online", ICONS.moon, () => StatusSetting.updateSetting(status === "dnd" ? "online" : "dnd"));
    const streamer = StreamerModeStore.enabled;
    add("streamer", streamer ? "Turn off Streamer Mode" : "Turn on Streamer Mode", "stream", ICONS.shield, () => FluxDispatcher.dispatch({ type: "STREAMER_MODE_UPDATE", key: "enabled", value: !streamer }));

    if (isPluginEnabled("Island")) {
        add("cc", "Control Center", "settings volume", ICONS.sliders, () => updateIsland(s => s.controlCenter = true));
        add("lock", "Lock screen", "hide", ICONS.shield, () => updateIsland(s => s.locked = true));
    }
    if (isPluginEnabled("Reminders")) add("reminders", "Reminders", "remind list", ICONS.timer, openReminders);
    if (isPluginEnabled("MessageTemplates")) add("templates", "Templates", "saved messages reply", ICONS.chat, openTemplates);
    if (isPluginEnabled("ChatWallpapers") && SelectedChannelStore.getChannelId()) add("wallpaper", "Chat wallpaper", "background picture", ICONS.image, openPickerHere);

    if (isPluginEnabled("FocusModes")) {
        const active = getActive();
        for (const id of MODE_IDS) {
            const on = active?.id === id;
            add(`mode-${id}`, on ? `Turn off ${MODES[id].name}` : `${MODES[id].name} mode`, "focus mode", ICONS.moon, () => on ? turnOffByHand() : turnOn(id), { detail: "Focus mode" });
        }
        add("modes", "Focus modes", "settings schedule", ICONS.moon, openFocus);
    }
    if (isPluginEnabled("MissionControl")) add("mission", "Mission Control", "recent chats overview", ICONS.chat, toggleMission);
    if (isPluginEnabled("NotificationCenter")) add("notifications", "Notifications", "missed messages center", ICONS.chat, toggleNotifications);
    if (isPluginEnabled("Birthdays")) add("birthdays", "Birthdays and notes", "friends", ICONS.timer, openBirthdays);
    if (SelectedChannelStore.getChannelId()) {
        if (isPluginEnabled("PopoutChat")) add("popout", "Pop out this chat", "window on top", ICONS.chat, popOutHere);
        if (isPluginEnabled("PhotoMarkup")) add("markup", "Mark up a picture", "draw crop photo image", ICONS.image, openMarkup);
    }
    if (isPluginEnabled("Lobby")) {
        add("lobby", "Lobby", "friends world map who online", ICONS.chat, toggleLobby);
        add("room", "My room", "decorate house furniture", ICONS.image, openMyRoom);
        add("unlocks", "Things to earn", "unlock achievements goals", ICONS.timer, openUnlocks);
        add("avatar", "My avatar", "character make edit", ICONS.image, openMyAvatar);
        add("booth", "Photo booth", "picture friends avatars", ICONS.image, openBooth);
        if (SelectedChannelStore.getChannelId()) add("stickers", "Avatar stickers", "send reaction", ICONS.image, openStickers);
    }
    if (inCall && isPluginEnabled("RoomCalls")) add("roomcall", "Room call", "voice spatial sound closer", ICONS.mic, openRoomCall);
    if (isPluginEnabled("Town")) add("town", "Town", "game mmo fish garden walk play", ICONS.chat, toggleTown);
    if (isPluginEnabled("ChatGames")) add("games", "Play a game", "chess connect tic tac toe rock paper scissors", ICONS.chat, openGames);
    if (isPluginEnabled("Wrapped")) add("wrapped", "Wrapped", "month recap stats look back", ICONS.music, openWrapped);
    if (isPluginEnabled("VibeSync")) add("vibe", isVibeOn() ? "Turn off Vibe Sync" : "Turn on Vibe Sync", "music colors theme album", ICONS.palette, toggleVibe);
    if (isPluginEnabled("Replay") && SelectedChannelStore.getChannelId()) add("replay", "Replay this chat", "watch live missed", ICONS.chat, replayHere);
    add("home", "Home", "friends page", ICONS.chat, () => NavigationRouter.transitionTo("/channels/@me"));
    if (isPluginEnabled("HealthCheck")) add("health", "Health check", "problems test", ICONS.shield, openHealth);

    const { liteMode } = Settings;
    add("lite", liteMode.enabled ? "Turn off Lite mode" : "Turn on Lite mode", "fast performance", ICONS.sliders, () => liteMode.enabled = !liteMode.enabled);
    add("settings", `${CLIENT_NAME} themes and settings`, "appearance options", ICONS.palette, () => openSettingsTabModal(ThemesTab));
    for (const [id, { name }] of Object.entries(PRESETS)) {
        add(`theme-${id}`, `${name} theme`, "color appearance switch", ICONS.palette, () => {
            Settings.glassTheme.preset = id;
            Settings.glassTheme.enabled = true;
        }, { detail: "Theme", bonus: 3 });
    }
    return items;
}

/** What the text itself asks for */
export function getTyped(query: string): Item | null {
    const command = parseCommand(query);
    if (!command) return null;
    if (command.type === "play") {
        if (!spotify.isReady()) return null;
        return { id: "typed-play", title: `Play ${command.text}`, detail: "Spotify", icon: ICONS.music, run: () => attempt(playSearch(command.text)) };
    }
    const { type, minutes } = command;
    if (type === "focus") return { id: "typed-focus", title: `Focus for ${formatMinutes(minutes)}`, detail: "Focus timer", icon: ICONS.timer, run: () => startFocus(minutes) };
    if (!isPluginEnabled("SleepTimer")) return null;
    return { id: "typed-sleep", title: `Sleep timer, ${formatMinutes(minutes)}`, detail: "Pauses music and leaves your call", icon: ICONS.moon, run: () => startSleepTimer(minutes) };
}
