/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { getGlows, PRESETS } from "@api/GlassThemes/presets";
import { Settings, SettingsStore } from "@api/Settings";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_AUTHOR } from "@shared/branding";
import definePlugin from "@utils/types";
import { chooseFile } from "@utils/web";
import { ChannelStore, GuildStore, Menu, SelectedChannelStore, UserStore, useState } from "@webpack/common";

import { getName } from "../voiceIsland/parts";
import { getTarget, MAX_DIM, removeWallpaper, setDim, setPictureFile, setPreset, settings, showTrueColors, stopWallpapers, update } from "./store";

function getTitle(id: string) {
    const guild = GuildStore.getGuild(id);
    if (guild) return guild.name;
    const channel = ChannelStore.getChannel(id);
    const recipient = channel?.getRecipientId?.();
    return channel?.name || (recipient ? getName(recipient) : "Group");
}

function Picker({ id }: { id: string; }) {
    const { chats } = settings.use(["chats"]);
    const wallpaper = chats[id];
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const light = document.querySelector(".theme-light") !== null;

    async function choose() {
        const file = await chooseFile("image/*");
        if (!file) return;
        setBusy(true);
        setError("");
        try {
            await setPictureFile(id, file);
        } catch (e) {
            setError(e instanceof Error ? e.message : "The picture couldn't be saved.");
        }
        setBusy(false);
    }

    return (
        <>
            <div className="vc-wall-grid">
                {Object.entries(PRESETS).map(([name, p]) => (
                    <button
                        key={name}
                        type="button"
                        aria-label={p.name}
                        title={p.name}
                        aria-pressed={wallpaper?.preset === name}
                        style={{ background: `${getGlows(p)}, ${light ? p.light : p.dark}` }}
                        onClick={() => setPreset(id, name)}
                    />
                ))}
            </div>
            {wallpaper && (
                <label className="vc-wall-dim">
                    <span>Dim</span>
                    <input type="range" min={0} max={MAX_DIM} value={wallpaper.dim} aria-valuetext={`${wallpaper.dim}%`} onChange={e => setDim(id, Number(e.currentTarget.value))} />
                    <span>{wallpaper.dim}%</span>
                </label>
            )}
            {error && <div className="vc-sheet-error" role="alert">{error}</div>}
            {Settings.liteMode.enabled && <p>Lite mode is on, so wallpapers are hidden.</p>}
            <div className="vc-sheet-row vc-sheet-end">
                {wallpaper && <SheetButton onClick={() => removeWallpaper(id)}>Remove</SheetButton>}
                <SheetButton primary disabled={busy} onClick={choose}>{busy ? "Saving" : "Choose picture"}</SheetButton>
            </div>
        </>
    );
}

export function openPicker(id: string | null) {
    if (id) openSheet("Chat wallpaper", `For ${getTitle(id)}. Only you see it.`, () => <Picker id={id} />);
}

export const openPickerHere = () => openPicker(getTarget(SelectedChannelStore.getChannelId()));

const menuItem = (id: string) => (
    <Menu.MenuGroup key="vc-wall">
        <Menu.MenuItem id="vc-wall-open" label="Chat wallpaper" action={() => openPicker(id)} />
    </Menu.MenuGroup>
);

const onChannelChange = () => void update();
function onSettingsChange(_: unknown, path: string) {
    if (path.startsWith("liteMode")) update();
}

export default definePlugin({
    name: "ChatWallpapers",
    description: "Give each direct message, group or server its own background. Right click one and choose Chat wallpaper, or type /wallpaper",
    tags: ["Appearance", "Chat"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,
    settings,

    contextMenus: {
        "user-context"(children, { user }: { user?: { id: string; }; }) {
            const id = user && user.id !== UserStore.getCurrentUser()?.id && ChannelStore.getDMFromUserId(user.id);
            if (id) children.push(menuItem(id));
        },
        "gdm-context"(children, { channel }: { channel?: { id: string; }; }) {
            if (channel) children.push(menuItem(channel.id));
        },
        "guild-context"(children, { guild }: { guild?: { id: string; }; }) {
            if (guild) children.push(menuItem(guild.id));
        }
    },

    commands: [{
        name: "wallpaper",
        description: "Choose a background for this chat",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => openPickerHere()
    }],

    flux: {
        // Channels are only known once Discord is connected
        CONNECTION_OPEN: () => void setTimeout(update, 500)
    },

    start() {
        showTrueColors();
        SelectedChannelStore.addChangeListener(onChannelChange);
        SettingsStore.addGlobalChangeListener(onSettingsChange);
        update();
    },

    stop() {
        SelectedChannelStore.removeChangeListener(onChannelChange);
        SettingsStore.removeGlobalChangeListener(onSettingsChange);
        stopWallpapers();
    }
});
