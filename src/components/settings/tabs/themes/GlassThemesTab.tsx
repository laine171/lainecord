/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./glassThemes.css";

import { isColor } from "@api/GlassThemes/css";
import { paletteFromFile } from "@api/GlassThemes/palette";
import { CUSTOM, getCustom, getGlows, getPreset, PRESETS } from "@api/GlassThemes/presets";
import { exportTheme, parseTheme } from "@api/GlassThemes/share";
import { setWallpaper } from "@api/GlassThemes/wallpaper";
import { Settings, useSettings } from "@api/Settings";
import { Button } from "@components/Button";
import { Flex } from "@components/Flex";
import { FormSwitch } from "@components/FormSwitch";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { IS_WINDOWS } from "@utils/constants";
import { copyWithToast } from "@utils/discord";
import { promptToRestart } from "@utils/promptToRestart";
import { chooseFile } from "@utils/web";
import { Select, showToast, Slider, TextInput, useState } from "@webpack/common";

import { ThemeMaker } from "./ThemeMaker";

function setBackground(value: "gradient" | "desktop") {
    Settings.glassTheme.background = value;

    if (value === "desktop") Settings.windowsMaterial = "acrylic";
    else if (Settings.windowsMaterial === "acrylic") Settings.windowsMaterial = "none";
    else return;

    promptToRestart("relaunch");
}

function AccentInput() {
    const [value, setValue] = useState(Settings.glassTheme.customAccent);
    const isValid = !value || isColor(value);

    return (
        <section>
            <Heading>Custom accent</Heading>
            <Paragraph className={Margins.bottom8}>Hex code like #7c5cff. Leave empty to use the theme's color.</Paragraph>
            <TextInput
                placeholder="#7c5cff"
                value={value}
                error={isValid ? undefined : "Use a 6 digit hex code like #7c5cff"}
                onChange={(v: string) => {
                    setValue(v);
                    if (!v || isColor(v)) Settings.glassTheme.customAccent = v;
                }}
            />
        </section>
    );
}

async function pickWallpaper() {
    const file = await chooseFile("image/*");
    if (file) await setWallpaper(file);
}

async function pickColors() {
    const file = await chooseFile("image/*");
    if (!file) return;
    try {
        Settings.glassTheme.custom = await paletteFromFile(file);
        Settings.glassTheme.customAccent = "";
        Settings.glassTheme.preset = CUSTOM;
        Settings.glassTheme.enabled = true;
    } catch {
        showToast({ text: "This picture can't be opened", variant: "critical" });
    }
}

function ShareSection() {
    const [code, setCode] = useState("");
    const parsed = code.trim() ? parseTheme(code) : null;

    return (
        <section>
            <Heading>Share your theme</Heading>
            <Paragraph className={Margins.bottom8}>Copy a code for your friends, or paste one you got. Wallpapers aren't included.</Paragraph>
            <TextInput
                placeholder="Paste a code"
                value={code}
                error={code.trim() && !parsed ? "This code doesn't work" : undefined}
                onChange={setCode}
            />
            <Flex gap="8px" className={Margins.top8}>
                <Button size="small" onClick={() => copyWithToast(exportTheme(Settings.glassTheme), "Theme code copied")}>Copy my code</Button>
                <Button
                    size="small"
                    variant="secondary"
                    disabled={!parsed}
                    onClick={() => {
                        Object.assign(Settings.glassTheme, parsed, { enabled: true });
                        setCode("");
                    }}
                >
                    Use this theme
                </Button>
            </Flex>
        </section>
    );
}

function Toggle({ setting, title, description }: { setting: "controls" | "motion" | "appIcons" | "focusMenus" | "serverList" | "panels"; title: string; description: string; }) {
    const theme = useSettings(["glassTheme.*"]).glassTheme;
    return <FormSwitch title={title} description={description} value={theme[setting]} onChange={v => theme[setting] = v} hideBorder />;
}

const CLEAN_OPTIONS = [
    ["promos", "Hide shop and Nitro promos", "Nitro, Shop and Quests links, plus offer tags"],
    ["activeNow", "Hide Active Now", "The column next to your friends list"],
    ["placeholders", "Hide empty placeholders", "The grey rows under Direct Messages"],
    ["hoverDelay", "Calm hover buttons", "Message buttons wait a moment before showing"],
    ["chatButtons", "Simple message box", "Hides GIF, sticker and app buttons. GIFs and stickers are still in the emoji window"],
    ["nameExtras", "Plain names", "Hides server tags and name fonts"]
] as const;

function CleanSection() {
    const clean = useSettings(["cleanMode.*"]).cleanMode;

    return (
        <section>
            <Heading className={Margins.bottom8}>Clean mode</Heading>
            <FormSwitch
                title="Clean mode"
                description="Hides clutter. Choose what below"
                value={clean.enabled}
                onChange={v => clean.enabled = v}
                hideBorder
            />
            {CLEAN_OPTIONS.map(([key, title, description]) => (
                <FormSwitch
                    key={key}
                    title={title}
                    description={description}
                    value={clean[key]}
                    onChange={v => clean[key] = v}
                    disabled={!clean.enabled}
                    hideBorder
                />
            ))}
            <FormSwitch
                title="Consistent shapes"
                description="One set of corners, softer dividers and lighter scrollbars"
                value={clean.consistent}
                onChange={v => clean.consistent = v}
                hideBorder
            />
        </section>
    );
}

export function GlassThemesTab() {
    const { glassTheme: theme, liteMode } = useSettings(["glassTheme.*", "liteMode.*"]);
    const selected = theme.enabled ? getPreset(theme.preset) : null;
    const custom = theme.custom ? getCustom() : null;
    const [making, setMaking] = useState(false);

    return (
        <Flex flexDirection="column" gap="1.5em">
            <div className="vc-glass-grid">
                <button
                    type="button"
                    className="vc-glass-swatch vc-glass-swatch-off"
                    aria-pressed={!theme.enabled}
                    onClick={() => theme.enabled = false}
                >
                    <span className="vc-glass-label">Default Discord</span>
                </button>
                {Object.entries(PRESETS).map(([id, p]) => (
                    <button
                        key={id}
                        type="button"
                        className="vc-glass-swatch"
                        aria-pressed={p === selected}
                        style={{ background: `${getGlows(p)}, ${p.dark}` }}
                        onClick={() => {
                            theme.preset = id;
                            theme.enabled = true;
                        }}
                    >
                        <span className="vc-glass-label">
                            <span className="vc-glass-dot" style={{ background: p.accent }} />
                            {p.name}
                        </span>
                    </button>
                ))}
                {custom && (
                    <button
                        type="button"
                        className="vc-glass-swatch"
                        aria-pressed={custom === selected}
                        style={{ background: `${getGlows(custom)}, ${custom.dark}` }}
                        onClick={() => {
                            theme.preset = CUSTOM;
                            theme.enabled = true;
                        }}
                    >
                        <span className="vc-glass-label">
                            <span className="vc-glass-dot" style={{ background: custom.accent }} />
                            {custom.name}
                        </span>
                    </button>
                )}
            </div>

            {making
                ? <ThemeMaker onClose={() => setMaking(false)} />
                : (
                    <Flex gap="8px">
                        <Button size="small" onClick={() => setMaking(true)}>{custom ? "Change my theme" : "Make my own"}</Button>
                        <Button size="small" variant="secondary" onClick={pickColors}>Colors from a picture</Button>
                    </Flex>
                )}

            <FormSwitch
                title="Lite mode"
                description="Turns off blur, gradients and animations. Uses less graphics memory, which helps most on older PCs and laptops"
                value={liteMode.enabled}
                onChange={v => liteMode.enabled = v}
                hideBorder
            />

            {theme.enabled && (
                <>
                    <ShareSection />

                    <AccentInput />

                    <div>
                        <FormSwitch
                            title="Glass"
                            description="See-through panels, menus and popups. Without it, the theme's colors stay, but solid"
                            value={theme.glass}
                            onChange={v => theme.glass = v}
                            hideBorder
                        />
                        <FormSwitch
                            title="Live background"
                            description="The theme gradient slowly moves. It stops while Discord is in the background, and with Lite mode, a wallpaper or the desktop behind the glass"
                            value={theme.live}
                            onChange={v => theme.live = v}
                            disabled={!theme.glass}
                            hideBorder
                        />
                        <FormSwitch
                            title="Floating panels"
                            description="Float the channel list and chat as separate rounded panels"
                            value={theme.floating}
                            onChange={v => theme.floating = v}
                            disabled={!theme.glass}
                            hideBorder
                        />
                        <FormSwitch
                            title="Colored window buttons"
                            description="Red, yellow and green window buttons"
                            value={theme.trafficLights}
                            onChange={v => theme.trafficLights = v}
                            hideBorder
                        />
                    </div>

                    {theme.glass && (
                        <>
                            {IS_DISCORD_DESKTOP && IS_WINDOWS && (
                                <section>
                                    <Heading className={Margins.bottom8}>Behind the glass</Heading>
                                    <Select
                                        options={[
                                            { label: "Theme gradient", value: "gradient" },
                                            { label: "My desktop, blurred (Windows 11, needs a restart)", value: "desktop" }
                                        ]}
                                        closeOnSelect={true}
                                        select={setBackground}
                                        isSelected={v => v === theme.background}
                                        serialize={String}
                                    />
                                </section>
                            )}

                            <section>
                                <Heading className={Margins.bottom8}>Wallpaper</Heading>
                                <Flex gap="8px">
                                    <Button size="small" onClick={pickWallpaper}>Choose picture</Button>
                                    {theme.wallpaper && <Button size="small" variant="secondary" onClick={() => setWallpaper(null)}>Remove</Button>}
                                </Flex>
                            </section>

                            <section>
                                <Heading>Panel tint</Heading>
                                <Paragraph className={Margins.bottom8}>Lower is clearer, higher is easier to read.</Paragraph>
                                <Slider
                                    markers={[0, 10, 20, 30, 40, 50, 60, 70, 80]}
                                    minValue={0}
                                    maxValue={80}
                                    initialValue={theme.tint}
                                    onValueChange={(v: number) => theme.tint = Math.round(v)}
                                    onValueRender={(v: number) => `${Math.round(v)}%`}
                                    stickToMarkers={false}
                                />
                            </section>

                            <section>
                                <Heading>Popup blur</Heading>
                                <Paragraph className={Margins.bottom8}>Lower it if Discord feels slow.</Paragraph>
                                <Slider
                                    markers={[0, 10, 20, 30, 40]}
                                    minValue={0}
                                    maxValue={40}
                                    initialValue={theme.blur}
                                    onValueChange={(v: number) => theme.blur = Math.round(v)}
                                    onValueRender={(v: number) => `${Math.round(v)}px`}
                                    stickToMarkers={false}
                                />
                            </section>
                        </>
                    )}
                    <div>
                        <FormSwitch
                            title="Different theme at night"
                            description="Switches between 7 PM and 7 AM"
                            value={theme.schedule}
                            onChange={v => theme.schedule = v}
                            hideBorder
                        />
                        {theme.schedule && (
                            <Select
                                options={Object.entries(PRESETS).map(([value, p]) => ({ label: p.name, value }))}
                                closeOnSelect={true}
                                select={v => theme.nightPreset = v}
                                isSelected={v => v === theme.nightPreset}
                                serialize={String}
                            />
                        )}
                    </div>
                </>
            )}

            <CleanSection />

            <section>
                <Heading className={Margins.bottom8}>Interface</Heading>
                <Toggle setting="controls" title="Rounded controls" description="Softer switches, sliders, tabs and cards" />
                <Toggle setting="motion" title="Springy motion" description="Follows your reduced motion setting" />
                <Toggle setting="appIcons" title="App style server icons" description="Rounded square icons with red badges" />
                <Toggle setting="serverList" title="Clean server list" description="Glass strip for server icons and a calmer channel list" />
                <Toggle setting="panels" title="Glass inbox and Active Now" description="Rounded cards and tabs that match the theme" />
                <Toggle setting="focusMenus" title="Focus menus" description="Dims everything behind an open menu" />
            </section>
        </Flex>
    );
}
