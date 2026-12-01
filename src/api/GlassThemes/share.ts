/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { isColor } from "./css";
import { CUSTOM, parseCustom, PRESETS } from "./presets";

const PREFIX = "LAINE1-";

/** What a code carries. The order is part of the format, so only add to the end */
const FLAGS = ["glass", "floating", "trafficLights", "controls", "motion", "appIcons", "focusMenus", "serverList", "panels", "schedule"] as const;

type Theme = Record<typeof FLAGS[number], boolean> & { preset: string; nightPreset: string; customAccent: string; tint: number; blur: number; custom: string; };

/** Wallpapers stay on your PC, so they aren't part of it */
export function exportTheme(theme: Theme) {
    const flags = FLAGS.map(f => theme[f] ? "1" : "0").join("");
    const usesCustom = [theme.preset, theme.nightPreset].includes(CUSTOM) && parseCustom(theme.custom);
    const data = [theme.preset, theme.nightPreset, isColor(theme.customAccent) ? theme.customAccent.slice(1) : "", theme.tint, theme.blur, flags, ...usesCustom ? [theme.custom.replace(/[#,]/g, "")] : []].join(".");
    return PREFIX + btoa(data).replace(/=+$/, "");
}

/** Codes come from other people, so anything unexpected makes the whole code invalid */
export function parseTheme(code: string): Theme | null {
    const trimmed = code.trim();
    if (!trimmed.startsWith(PREFIX) || trimmed.length > 260) return null;

    let data: string;
    try {
        data = atob(trimmed.slice(PREFIX.length));
    } catch {
        return null;
    }

    const [preset, nightPreset, accent, tint, blur, flags, colors, ...rest] = data.split(".");
    if (rest.length || (colors !== undefined && !/^[0-9a-f]{36}$/i.test(colors))) return null;
    const custom = colors ? colors.match(/.{6}/g)!.map(c => "#" + c).join(",") : "";
    const isPreset = (id = "") => Object.hasOwn(PRESETS, id) || (id === CUSTOM && !!parseCustom(custom));
    if (!isPreset(preset) || !isPreset(nightPreset)) return null;
    if (accent && !isColor("#" + accent)) return null;
    if (!/^\d{1,2}$/.test(tint ?? "") || +tint > 80 || !/^\d{1,2}$/.test(blur ?? "") || +blur > 40) return null;
    if (!new RegExp(`^[01]{${FLAGS.length}}$`).test(flags ?? "")) return null;

    return {
        preset, nightPreset,
        customAccent: accent ? "#" + accent : "",
        tint: +tint,
        blur: +blur,
        ...(custom ? { custom } : {}) as { custom: string; },
        ...Object.fromEntries(FLAGS.map((f, i) => [f, flags[i] === "1"])) as Record<typeof FLAGS[number], boolean>
    };
}
