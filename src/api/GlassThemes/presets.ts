/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Add your own theme by adding another entry here
export interface Preset {
    name: string;
    accent: string;
    /** Three glow colors: top left, top right, bottom right */
    glows: [string, string, string];
    /** Base color behind the glows in Discord's dark and light modes */
    dark: string;
    light: string;
}

export const DEFAULT_PRESET = "aurora";

export const PRESETS: Record<string, Preset> = {
    aurora: { name: "Aurora", accent: "#7c5cff", glows: ["#7c5cff", "#3a8eff", "#ff5e9e"], dark: "#16122e", light: "#e6e2fb" },
    ocean: { name: "Ocean", accent: "#0a84ff", glows: ["#0a6cff", "#22c7e8", "#3b4fe0"], dark: "#06152b", light: "#dcebfb" },
    sunset: { name: "Sunset", accent: "#ff6b3d", glows: ["#ff7a3d", "#ff3d77", "#8a3dff"], dark: "#2a0f1e", light: "#fde6dd" },
    rose: { name: "Rose", accent: "#f0447c", glows: ["#ff5c8f", "#ff9eb8", "#b14dff"], dark: "#2a0d1b", light: "#fde3ec" },
    mint: { name: "Mint", accent: "#12a884", glows: ["#19d3a2", "#4fe3d0", "#2a8cff"], dark: "#06211d", light: "#dcf6ee" },
    lavender: { name: "Lavender", accent: "#a06bff", glows: ["#b79bff", "#e0a6ff", "#7fa8ff"], dark: "#1d1630", light: "#efe8fd" },
    ember: { name: "Ember", accent: "#e5383b", glows: ["#ff3b30", "#ff9f0a", "#7a1030"], dark: "#210a0a", light: "#fbe1dd" },
    forest: { name: "Forest", accent: "#2f9e4f", glows: ["#34c759", "#a4d65e", "#0f766e"], dark: "#0b1d12", light: "#e2f3e3" },
    peach: { name: "Peach", accent: "#f07a4a", glows: ["#ffb38a", "#ff8fab", "#ffd59e"], dark: "#2a1812", light: "#fdeadf" },
    graphite: { name: "Graphite", accent: "#6f7785", glows: ["#5b6472", "#8d96a5", "#343a46"], dark: "#101216", light: "#e7e9ed" },
    midnight: { name: "Midnight", accent: "#5e5ce6", glows: ["#23236b", "#0f2c5c", "#3a1a5e"], dark: "#020208", light: "#dfe0f3" },
    frost: { name: "Frost", accent: "#3f8fd9", glows: ["#9fd0ff", "#d6ecff", "#b5b8ff"], dark: "#16222f", light: "#eef5fc" }
};

let custom: Preset | null = null;

export const CUSTOM = "custom";
export const getCustom = () => custom;

const HEX = /^#[0-9a-f]{6}$/i;

/** Accent, three glows, dark and light base */
export function parseCustom(text: unknown): Preset | null {
    const colors = typeof text === "string" ? text.split(",") : [];
    if (colors.length !== 6 || !colors.every(c => HEX.test(c))) return null;
    const [accent, a, b, c, dark, light] = colors;
    return { name: "My picture", accent, glows: [a, b, c], dark, light };
}

export const setCustom = (text: unknown) => void (custom = parseCustom(text));

let vibe: Preset | null = null;

/** Colors of what is playing. They go on top of the theme that was chosen, without changing it */
export const setVibe = (preset: Preset | null) => void (vibe = preset);
export const getVibe = () => vibe;

/** What is really shown right now */
export const getShownPreset = (id: string) => vibe ?? getPreset(id);

export const getPreset = (id: string) => id === CUSTOM && custom ? custom : Object.hasOwn(PRESETS, id) ? PRESETS[id] : PRESETS[DEFAULT_PRESET];

export const getGlows = ({ glows: [a, b, c] }: Preset) => [
    `radial-gradient(90% 80% at 0% 0%, ${a}c0, transparent 70%)`,
    `radial-gradient(70% 70% at 100% 10%, ${b}90, transparent 70%)`,
    `radial-gradient(90% 80% at 85% 100%, ${c}80, transparent 70%)`
].join(", ");
