/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Settings, SettingsStore } from "@api/Settings";
import { managedStyleRootNode } from "@api/Styles";
import { createAndAppendStyle } from "@utils/css";

import { buildCleanCss } from "./clean";
import { buildThemeCss, isColor } from "./css";
import { buildIosCss } from "./ios";
import { liteCss } from "./lite";
import { getPreset, getVibe, Preset, setCustom, setVibe } from "./presets";
import { isNight, msUntilSwitch } from "./schedule";
import { getWallpaperUrl, loadWallpaper } from "./wallpaper";

let style: HTMLStyleElement | undefined;
let scheduleTimer: ReturnType<typeof setTimeout> | undefined;

function applyGlassTheme() {
    style ??= createAndAppendStyle("vc-glass-theme", managedStyleRootNode);

    clearTimeout(scheduleTimer);
    setCustom(Settings.glassTheme.custom);

    const { enabled, preset: presetId, customAccent, glass, floating, background, tint, blur, trafficLights, controls, motion, appIcons, focusMenus, serverList, panels, schedule, nightPreset } = Settings.glassTheme;
    const lite = Settings.liteMode.enabled;
    const extraCss = buildIosCss({ controls, motion: motion && !lite, appIcons, focusMenus, serverList, panels }) + buildCleanCss(Settings.cleanMode);
    if (!enabled) {
        style.textContent = extraCss + (lite ? liteCss(false) : "");
        return;
    }

    const now = new Date();
    if (schedule) scheduleTimer = setTimeout(applyGlassTheme, msUntilSwitch(now) + 1000);

    const preset = getVibe() ?? getPreset(schedule && isNight(now) ? nightPreset : presetId);
    style.textContent = buildThemeCss({
        preset,
        accent: isColor(customAccent) && !getVibe() ? customAccent : preset.accent,
        glass,
        floating,
        seeThrough: background === "desktop" && !lite,
        tint,
        blur: lite ? 0 : blur,
        trafficLights,
        wallpaperUrl: lite ? null : getWallpaperUrl(),
        live: Settings.glassTheme.live && !lite
    }) + extraCss + (lite ? liteCss(true) : "");
}

const vibeListeners = new Set<() => void>();

/** Other places that use the theme's colors want to know too */
export function onVibeChange(listener: () => void) {
    vibeListeners.add(listener);
    return () => void vibeListeners.delete(listener);
}

/** Null goes back to the theme that was chosen */
export function applyVibe(preset: Preset | null) {
    if (preset === getVibe()) return;
    setVibe(preset);
    if (style) applyGlassTheme();
    vibeListeners.forEach(l => l());
}

/**
 * Applies the built in theme and reapplies it whenever its settings change
 * @param onChange Called after the theme was reapplied
 */
export function initGlassTheme(onChange: () => void) {
    applyGlassTheme();
    const setAway = () => document.documentElement.classList.toggle("vc-away", !document.hasFocus() || document.hidden);
    window.addEventListener("focus", setAway);
    window.addEventListener("blur", setAway);
    document.addEventListener("visibilitychange", setAway);

    // Something is held and moved: a window, a slider, a selection
    const root = document.documentElement;
    let held = false;
    document.addEventListener("pointerdown", () => held = true, { capture: true, passive: true });
    document.addEventListener("pointermove", e => {
        if (held && e.buttons && !root.classList.contains("vc-dragging")) root.classList.add("vc-dragging");
    }, { capture: true, passive: true });
    const drop = () => {
        held = false;
        root.classList.remove("vc-dragging");
    };
    for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, drop, { capture: true, passive: true });

    // Scrolling and typing, so the glass doesn't have to keep up with a moving background at the same time
    let busyTimer: ReturnType<typeof setTimeout> | undefined;
    const busy = () => {
        if (!busyTimer) root.classList.add("vc-busy");
        clearTimeout(busyTimer);
        busyTimer = setTimeout(() => {
            busyTimer = undefined;
            root.classList.remove("vc-busy");
        }, 1200);
    };
    for (const type of ["wheel", "keydown", "touchmove"]) document.addEventListener(type, busy, { capture: true, passive: true });

    if (Settings.glassTheme.wallpaper) loadWallpaper().then(applyGlassTheme);

    SettingsStore.addGlobalChangeListener((_, path) => {
        if (!path.startsWith("glassTheme") && !path.startsWith("cleanMode") && !path.startsWith("liteMode")) return;
        applyGlassTheme();
        onChange();
    });
}
