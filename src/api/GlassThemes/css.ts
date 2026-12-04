/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { getGlows, Preset } from "./presets";

export interface ThemeOptions {
    preset: Preset;
    accent: string;
    glass: boolean;
    floating: boolean;
    seeThrough: boolean;
    tint: number;
    blur: number;
    trafficLights: boolean;
    wallpaperUrl: string | null;
    live?: boolean;
}

export const isColor = (value: string) => /^#[0-9a-f]{6}$/i.test(value);

function hexToHsl(hex: string) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    const l = (max + min) / 2;
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));

    let h = 0;
    if (d !== 0) {
        if (max === r) h = ((g - b) / d + 6) % 6;
        else if (max === g) h = (b - r) / d + 2;
        else h = (r - g) / d + 4;
    }
    return { h: h * 60, s: s * 100, l: l * 100 };
}

// Discord's blurple scale as [step, saturation, lightness]. Steps in between are interpolated
const BLURPLE_STOPS = [
    [1, 100, 95.1],
    [10, 100, 89],
    [26, 100, 79],
    [38, 90.4, 71.4],
    [50, 85.6, 64.7],
    [60, 46.7, 50],
    [65, 47.5, 43.3],
    [75, 50.9, 31.2],
    [100, 50.9, 0]
];

function blurpleStep(step: number) {
    const i = BLURPLE_STOPS.findIndex(([n]) => n >= step);
    const [n2, s2, l2] = BLURPLE_STOPS[i];
    if (n2 === step) return { s: s2, l: l2 };

    const [n1, s1, l1] = BLURPLE_STOPS[i - 1];
    const t = (step - n1) / (n2 - n1);
    return { s: s1 + (s2 - s1) * t, l: l1 + (l2 - l1) * t };
}

const toRgb = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const toHex = (rgb: number[]) => "#" + rgb.map(c => Math.round(Math.max(0, Math.min(255, c))).toString(16).padStart(2, "0")).join("");
const mixHex = (a: string, b: string, amount: number) => {
    const x = toRgb(a), y = toRgb(b);
    return toHex(x.map((c, i) => c + (y[i] - c) * amount));
};

function hslToHex(h: number, s: number, l: number) {
    const k = (n: number) => (n + h / 30) % 12, a = s / 100 * Math.min(l / 100, 1 - l / 100);
    return toHex([0, 8, 4].map(n => (l / 100 - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))) * 255));
}

/** How light a color looks, from 0 to 1 */
function luminance(hex: string) {
    const [r, g, b] = toRgb(hex).map(c => {
        const v = c / 255;
        return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
    const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
}

/** What text can end up on: the base, and where the glows shine through */
export function getBackgrounds({ preset, glass, tint }: Pick<ThemeOptions, "preset" | "glass" | "tint">, light: boolean) {
    const base = light ? preset.light : preset.dark;
    const panel = light ? "#fafaff" : "#101018";
    const all = [base, ...preset.glows.map(g => mixHex(base, g, light ? 0.7 : 0.45))];
    // Panels lie on top of the gradient with their tint
    return glass ? all.map(c => mixHex(c, panel, tint / 100)) : all.map(c => mixHex(base, c, 0.15));
}

/** The accent, made lighter or darker until links can be read on every background of the theme */
export function getLinkColor(accent: string, backgrounds: string[], light: boolean) {
    const { h, s, l } = hexToHsl(accent);
    const sat = Math.min(s, 90);
    const worst = (hex: string) => Math.min(...backgrounds.map(b => contrast(hex, b)));
    for (let step = 0; step <= 100; step++) {
        const lightness = light ? l - step : l + step;
        if (lightness < 0 || lightness > 100) break;
        const hex = hslToHex(h, sat, lightness);
        if (worst(hex) >= 4.5) return hex;
    }
    // Nothing in that color works, so the most readable one
    return [hslToHex(h, sat, light ? 12 : 92), light ? "#000000" : "#ffffff"].sort((a, b) => worst(b) - worst(a))[0];
}

/**
 * Discord's grays are cool, so on a warm, colorful theme they look like they fight with it.
 * Text takes the theme's own hue instead, as close to the background as it can be while it is still easy to read.
 */
export function getTextColor(backgrounds: string[], light: boolean, hue: number, saturation: number, target: number) {
    const worst = (hex: string) => Math.min(...backgrounds.map(b => contrast(hex, b)));
    for (let step = 0; step <= 100; step++) {
        const hex = hslToHex(hue, saturation, light ? 62 - step : 38 + step);
        if (worst(hex) >= target) return hex;
        if (light ? 62 - step <= 0 : 38 + step >= 100) break;
    }
    return light ? "#000000" : "#ffffff";
}

/** How readable each kind of text has to be, as a contrast ratio */
const TEXT: [vars: string[], target: number, saturation: number][] = [
    [["--text-strong", "--interactive-text-active", "--interactive-icon-active", "--icon-strong"], 10, 0.5],
    [["--text-default", "--interactive-text-hover", "--interactive-icon-hover", "--input-text-default"], 8, 0.6],
    [["--text-muted", "--interactive-text-default", "--input-placeholder-text-default", "--channel-text-area-placeholder", "--channels-default", "--icon-default"], 4.8, 0.7],
    [["--text-subtle", "--interactive-icon-default", "--input-icon-default", "--icon-muted", "--channel-icon"], 3.6, 0.7],
    [["--icon-subtle", "--interactive-muted"], 2.6, 0.6]
];

export function getTextVars(options: Pick<ThemeOptions, "preset" | "glass" | "tint">, light: boolean) {
    const backgrounds = getBackgrounds(options, light);
    const { h, s } = hexToHsl(light ? options.preset.light : options.preset.dark);
    const vars: Record<string, string> = {};
    for (const [names, target, amount] of TEXT) {
        const color = getTextColor(backgrounds, light, h, Math.min(40, s * amount), target);
        for (const name of names) vars[name] = color;
    }
    return vars;
}

/**
 * Discord lifts what is hovered or selected with a see-through dark gray. On a colorful light theme that only looks muddy,
 * so it is lifted with white instead: clearly different, and still the theme's color underneath
 */
const LIGHT_SURFACES = `
    --interactive-background-default: rgb(255 255 255 / 0.18) !important;
    --interactive-background-hover: rgb(255 255 255 / 0.34) !important;
    --interactive-background-active: rgb(255 255 255 / 0.7) !important;
    --interactive-background-selected: rgb(255 255 255 / 0.62) !important;
    --background-mod-muted: rgb(255 255 255 / 0.18) !important;
    --background-mod-subtle: rgb(255 255 255 / 0.26) !important;
    --background-mod-normal: rgb(255 255 255 / 0.34) !important;
    --background-mod-strong: rgb(255 255 255 / 0.46) !important;
    --control-secondary-background-default: rgb(255 255 255 / 0.5) !important;
    --control-secondary-background-hover: rgb(255 255 255 / 0.62) !important;
    --control-secondary-background-active: rgb(255 255 255 / 0.74) !important;
    --control-secondary-border-default: rgb(0 0 0 / 0.06) !important;
    --control-secondary-border-hover: rgb(0 0 0 / 0.08) !important;
    --control-secondary-border-active: rgb(0 0 0 / 0.1) !important;
    --togglebutton-background-selected: rgb(255 255 255 / 0.62) !important;
    --message-highlight-background-default: rgb(255 255 255 / 0.32) !important;
    --message-background-hover: rgb(255 255 255 / 0.42) !important;
    --message-highlight-background-hover: rgb(255 255 255 / 0.5) !important;
    --mention-background: rgb(255 255 255 / 0.55) !important;
    --mention-foreground: var(--text-brand) !important;
`;

function textCss(options: ThemeOptions) {
    const block = (light: boolean) => Object.entries(getTextVars(options, light)).map(([k, v]) => `${k}: ${v} !important;`).join(" ");
    return `
        .theme-dark, .theme-darker, .theme-midnight { ${block(false)} }
        .theme-light { ${block(true)} ${LIGHT_SURFACES} }
        /* The channel list and Add Friend bring their own selected colors */
        .theme-light [class*="sidebarList_"] {
            --interactive-background-hover: rgb(255 255 255 / 0.34) !important;
            --interactive-background-selected: rgb(255 255 255 / 0.62) !important;
            --interactive-background-active: rgb(255 255 255 / 0.7) !important;
        }
        /* Every option in settings sits on its own card, so they don't run into each other */
        .theme-dark, .theme-darker, .theme-midnight { --vc-setting-card: rgb(255 255 255 / 0.045); --vc-setting-edge: rgb(255 255 255 / 0.06); }
        .theme-light { --vc-setting-card: rgb(255 255 255 / 0.42); --vc-setting-edge: rgb(0 0 0 / 0.05); }
        [class*="contentColumn"] [data-layout]:has(> [class*="labelContainer_"]):not([data-layout] [data-layout]) {
            box-sizing: border-box;
            padding: 14px 16px;
            border-radius: 16px;
            background: var(--vc-setting-card);
            box-shadow: inset 0 0 0 1px var(--vc-setting-edge);
        }
        .theme-light [class*="tabBar_"] [class*="addFriend_"][aria-selected="true"] {
            background-color: rgb(255 255 255 / 0.7) !important;
            box-shadow: 0 1px 3px rgb(0 0 0 / 0.08);
        }
    `;
}

function linkCss(options: ThemeOptions) {
    const part = (light: boolean, selector: string) => {
        const backgrounds = getBackgrounds(options, light);
        const link = getLinkColor(options.accent, backgrounds, light);
        // Some colors are too close to the background for any link color. A line under them still shows where they are
        const underline = Math.min(...backgrounds.map(b => contrast(link, b))) < 4.5;
        return `${selector} { --text-link: ${link} !important; }${underline ? ` ${selector.split(", ").map(t => `${t} [class*="markup_"] a`).join(", ")} { text-decoration: underline; }` : ""}`;
    };
    return `
        ${part(false, ".theme-dark, .theme-darker, .theme-midnight")}
        ${part(true, ".theme-light")}
    `;
}

/** The accent, made lighter or darker until buttons in it stand out from every background */
export function getButtonColor(accent: string, backgrounds: string[], light: boolean) {
    const { h, s, l } = hexToHsl(accent);
    const worst = (hex: string) => Math.min(...backgrounds.map(b => contrast(hex, b)));
    if (worst(accent) >= 3) return accent;
    for (let step = 1; step <= 60; step++) {
        const lightness = light ? l - step : l + step;
        if (lightness < 8 || lightness > 92) break;
        const hex = hslToHex(h, s, lightness);
        if (worst(hex) >= 3) return hex;
    }
    return hslToHex(h, s, light ? Math.max(8, l - 60) : Math.min(92, l + 60));
}

function accentCss(accent: string, selector = ":root, .visual-refresh, .theme-dark, .theme-light") {
    const { h, s, l } = hexToHsl(accent);
    const hsl = (sat: number, light: number) => `${h.toFixed(1)} ${sat.toFixed(1)}% ${light.toFixed(1)}%`;
    const vars = [] as string[];

    for (let n = 1; n <= 100; n++) {
        const ref = blurpleStep(n);
        const weight = 1 - Math.abs(n - 50) / 50;
        const sat = Math.min(100, s * ref.s / 85.6);
        const light = Math.min(100, Math.max(0, ref.l + (l - 64.7) * weight));
        vars.push(`--blurple-${n}-hsl: ${hsl(sat, light)} !important;`);
    }
    for (const n of [1, ...Array.from({ length: 24 }, (_, i) => (i + 1) * 4)])
        vars.push(`--opacity-blurple-${n}-hsl: ${hsl(s, l)} !important;`);
    // One ::selection rule for the whole theme reads this. Each of those rules is checked on every element
    vars.push(`--vc-selection: color-mix(in srgb, ${accent} 60%, transparent);`);

    return `
        ${selector} { ${vars.join(" ")} }
    `;
}

function glassCss({ preset, seeThrough, tint, blur, wallpaperUrl }: ThemeOptions) {
    const themes = ":root, .theme-dark, .theme-darker, .theme-midnight, .theme-light";
    // Only names that are unique to popups. Generic ones like root_ are also used by small pieces inside of them
    const popups = ["menu_", "submenu_", "emojiPicker_", "quickswitcher_", "tooltipPrimary_", "attachPopout_", "noiseCancellationPopout_", "rolePopout_", "contentWarningPopout_", "popoutContainer_", "reactionTooltip_", "customColorPicker_", "mediaMosaicAltTextPopout_"]
        .map(c => `[class^="${c}"], [class*=" ${c}"]`)
        .concat('[class*="rootWithShadow_"]', '[class*="focusLock_"] > [class*="root_"]', '[class*="user-profile-popout"]')
        .join(", ");
    const alpha = tint / 100;
    const popupAlpha = Math.min(0.9, 0.4 + alpha / 2);
    const wallpaper = seeThrough
        ? "rgb(var(--vc-glass) / 0.15)"
        : wallpaperUrl
            ? `linear-gradient(rgb(var(--vc-glass) / 0.25), rgb(var(--vc-glass) / 0.25)), url("${wallpaperUrl}") center / cover, var(--vc-wallpaper)`
            : `${getGlows(preset)}, var(--vc-wallpaper)`;

    return `
        :root, .theme-dark {
            --vc-glass: 16 16 24;
            --vc-hairline: 255 255 255;
            --vc-wallpaper: ${preset.dark};
            --vc-edge:
                inset 0 1px 0 rgb(255 255 255 / 0.28),
                inset 1px 0 0 rgb(255 255 255 / 0.1),
                inset -1px 0 0 rgb(255 255 255 / 0.06),
                inset 0 -1px 0 rgb(255 255 255 / 0.1);
            --vc-sheen: linear-gradient(160deg, rgb(255 255 255 / 0.1), rgb(255 255 255 / 0.02) 35%, transparent 60%);
        }
        .theme-light {
            --vc-glass: 250 250 255;
            --vc-hairline: 0 0 0;
            --vc-wallpaper: ${preset.light};
            --vc-edge:
                inset 0 1px 0 rgb(255 255 255 / 0.95),
                inset 1px 0 0 rgb(255 255 255 / 0.6),
                inset -1px 0 0 rgb(255 255 255 / 0.5),
                inset 0 -1px 0 rgb(0 0 0 / 0.06);
            --vc-sheen: linear-gradient(160deg, rgb(255 255 255 / 0.5), rgb(255 255 255 / 0.1) 40%, transparent 65%);
        }

        ${themes} {
            --background-base-lowest: transparent !important;
            --app-frame-background: transparent !important;
            --background-base-lower: rgb(var(--vc-glass) / ${alpha}) !important;
            --background-base-low: rgb(var(--vc-glass) / ${alpha}) !important;
            --background-surface-high: rgb(var(--vc-glass) / 0.93) !important;
            --background-surface-higher: rgb(var(--vc-glass) / 0.94) !important;
            --background-surface-highest: rgb(var(--vc-glass) / 0.95) !important;
            --modal-background: rgb(var(--vc-glass) / 0.95) !important;
            --card-background-default: rgb(var(--vc-hairline) / 0.06) !important;
            --chat-background-default: rgb(var(--vc-hairline) / 0.09) !important;
            --app-frame-border: rgb(var(--vc-hairline) / 0.1) !important;
            --radius-sm: 14px !important;
            --radius-md: 20px !important;
        }

        /* Windows on top need a solid enough backing to stay readable */
        [class*="layerContainer_"], [class*="layerContainer_"] :is(.theme-dark, .theme-darker, .theme-midnight, .theme-light) {
            --background-base-lowest: rgb(var(--vc-glass) / 0.55) !important;
            --background-base-lower: rgb(var(--vc-glass) / 0.55) !important;
            --background-base-low: rgb(var(--vc-glass) / 0.4) !important;
        }

        html { background: transparent !important; }
        body { background: ${wallpaper} !important; }
        [class*="appMount_"] { background: transparent !important; }

        [class*="layerContainer_"] :is(${popups}) {
            backdrop-filter: blur(${blur}px) saturate(1.8);
            /* Only see-through where the blur makes it readable */
            --background-surface-high: rgb(var(--vc-glass) / ${blur >= 15 ? popupAlpha : 0.93}) !important;
            --background-surface-higher: rgb(var(--vc-glass) / ${blur >= 15 ? popupAlpha : 0.94}) !important;
            --modal-background: rgb(var(--vc-glass) / ${blur >= 15 ? Math.min(0.92, popupAlpha + 0.1) : 0.95}) !important;
        }
        [class*="layerContainer_"] :is([class^="menu_"], [class*=" menu_"], [class*="rootWithShadow_"]) {
            box-shadow: var(--vc-edge), 0 18px 50px rgb(0 0 0 / 0.35) !important;
        }
        [class*="layerContainer_"] :is([class^="menu_"], [class*=" menu_"]) { border-radius: 18px; }
        [class*="layerContainer_"] [class*="rootWithShadow_"] { border-radius: 26px !important; }

        /* Windows: settings, confirmations, invites, pickers. Profiles bring their own colors */
        [data-mana-component="modal"]:not(:has([class*="user-profile-modal"])) {
            --background-surface-high: rgb(var(--vc-hairline) / 0.05) !important;
            --background-surface-higher: rgb(var(--vc-hairline) / 0.08) !important;
            --background-surface-highest: rgb(var(--vc-hairline) / 0.1) !important;
            --background-base-lowest: rgb(var(--vc-hairline) / 0.03) !important;
            --background-base-lower: rgb(var(--vc-hairline) / 0.04) !important;
            --background-base-low: rgb(var(--vc-hairline) / 0.06) !important;
            --modal-background: transparent !important;
            --custom-border-radius: 30px;
            border: none !important;
            border-radius: 30px !important;
            background:
                linear-gradient(170deg, rgb(255 255 255 / 0.1), transparent 40%),
                radial-gradient(90% 60% at 100% 0%, color-mix(in srgb, var(--brand-500) 22%, transparent), transparent 70%),
                rgb(var(--vc-glass) / ${blur >= 15 ? 0.74 : 0.95}) !important;
            backdrop-filter: blur(${Math.max(blur, 1)}px) saturate(1.8) brightness(var(--vc-window-brightness));
            box-shadow: var(--vc-edge), 0 24px 70px rgb(0 0 0 / 0.5) !important;
        }
        /* Emoji, GIF and sticker window. It sits in the chat, not in a layer */
        [class*="positionContainer_"] [class*="drawerSizingWrapper_"] > [class*="contentWrapper_"],
        [class*="emojiPicker_"]:not([class*="emojiPickerHasTabWrapper_"] *) {
            --background-surface-high: rgb(var(--vc-glass) / 0.5) !important;
            --background-surface-higher: rgb(var(--vc-hairline) / 0.07) !important;
            --background-surface-highest: rgb(var(--vc-hairline) / 0.1) !important;
            --background-base-lowest: transparent !important;
            --background-base-lower: rgb(var(--vc-hairline) / 0.04) !important;
            --background-base-low: rgb(var(--vc-hairline) / 0.05) !important;
            --custom-emoji-picker-border-radius: 26px;
            border: none !important;
            border-radius: 26px !important;
            overflow: hidden;
            background: var(--vc-sheen, none), rgb(var(--vc-glass) / ${blur >= 15 ? 0.72 : 0.96}) !important;
            backdrop-filter: blur(${blur}px) saturate(1.8);
            box-shadow: var(--vc-edge), 0 24px 60px rgb(0 0 0 / 0.45) !important;
        }
        [class*="drawerSizingWrapper_"] > [class*="contentWrapper_"]::after { display: none; }
        [class*="drawerSizingWrapper_"] [class*="navList_"] {
            gap: 4px;
            padding: 4px;
            border-radius: 999px;
            background: rgb(var(--vc-hairline) / 0.08);
        }
        [class*="drawerSizingWrapper_"] [class*="navItem_"] { margin: 0 !important; }
        [class*="drawerSizingWrapper_"] :is([class*="navButton_"], [class*="navList_"] [role="tab"]) { border-radius: 999px; }
        [class*="drawerSizingWrapper_"] [class*="navButtonActive_"], [class*="drawerSizingWrapper_"] [class*="navList_"] [role="tab"][aria-selected="true"] { background: rgb(var(--vc-hairline) / 0.18) !important; }

        .theme-dark { --vc-window-brightness: 0.75; }
        .theme-light { --vc-window-brightness: 1.1; }
        [data-mana-component="modal"] footer button { border-radius: 999px !important; }

        /* Account controls at the bottom of the sidebar float above the lists */
        [class*="sidebar_"] > [class*="panels_"] {
            border-radius: 20px;
            border-color: transparent;
            backdrop-filter: blur(${blur}px) saturate(1.8);
            box-shadow: var(--vc-edge), 0 8px 24px rgb(0 0 0 / 0.25);
        }

        /* One sheet of glass for the whole chat instead of stacked tints */
        [class*="chat_"]:has(> [class*="content_"] [class*="chatContent_"]) {
            background: var(--vc-sheen), rgb(var(--vc-glass) / ${alpha});
        }
        [class*="chat_"] [class*="chatContent_"] { background: transparent; }
        [class*="membersWrap_"], [class*="members_"] { --custom-channel-members-bg: transparent !important; }
        [class*="container_"]:has(> [class*="membersWrap_"]) { --custom-channel-members-bg: transparent !important; }

        /* Discord has two boxes with this name: the message bar, and a plain one around it that should stay invisible */
        [class*="channelTextArea_"]:has([class*="channelTextArea_"]) {
            background: transparent !important;
            border: none !important;
            box-shadow: none !important;
        }
        /* Discord slides the bar 16px over the end of the chat, so it is frosted: messages under it blur instead of showing through */
        [class*="channelTextArea_"]:not(:has([class*="channelTextArea_"])) {
            border-radius: 22px;
            border-color: transparent !important;
            box-shadow: var(--vc-edge) !important;
            background: var(--vc-sheen, none), rgb(var(--vc-glass) / ${blur >= 15 ? 0.62 : 0.94}) !important;
            backdrop-filter: blur(${Math.max(blur, 1)}px) saturate(1.8);
        }
        [class*="channelTextArea_"] [class*="scrollableContainer_"] {
            border-radius: inherit;
            background-color: transparent !important;
        }
        [id^="chat-messages-"] > [class*="message_"] { border-radius: 14px; }
    `;
}

/** A color of the theme, made lighter or darker. Lightness is in percent */
function tone(hex: string, lightness: number, saturation = 1) {
    const { h, s } = hexToHsl(hex);
    return `hsl(${h.toFixed(1)} ${Math.min(100, s * saturation).toFixed(1)}% ${Math.max(0, Math.min(100, lightness)).toFixed(1)}%)`;
}

/** The theme without glass: the same colors, but solid, like Discord's own themes */
function solidCss({ preset }: ThemeOptions) {
    const dark = hexToHsl(preset.dark), light = hexToHsl(preset.light);
    // Very dark bases still need steps that can be told apart
    const d = (step: number) => tone(preset.dark, Math.max(dark.l, 9) + step, 0.85);
    const l = (step: number) => tone(preset.light, Math.min(light.l, 95) + step, 0.9);
    // Lainecord's own parts take the same colors as the panels around them
    const rgb = (hex: string, lightness: number, sat: number) => {
        const { h, s } = hexToHsl(hex);
        return toRgb(hslToHex(h, Math.min(100, s * sat), Math.max(0, Math.min(100, lightness)))).join(" ");
    };
    const own = (glass: string, hairline: string, light: boolean) => `
            --vc-glass: ${glass};
            --vc-hairline: ${hairline};
            --vc-edge: ${light
            ? "inset 0 1px 0 rgb(255 255 255 / 0.9), inset 0 -1px 0 rgb(0 0 0 / 0.06)"
            : "inset 0 1px 0 rgb(255 255 255 / 0.12), inset 0 -1px 0 rgb(0 0 0 / 0.2)"};
            --vc-sheen: linear-gradient(160deg, rgb(255 255 255 / ${light ? 0.4 : 0.05}), transparent 60%);`;
    const vars = (c: (step: number) => string, sign: number) => `
            --background-base-lowest: ${c(-3 * sign)} !important;
            --background-base-lower: ${c(0)} !important;
            --background-base-low: ${c(2 * sign)} !important;
            --background-surface-high: ${c(4 * sign)} !important;
            --background-surface-higher: ${c(6 * sign)} !important;
            --background-surface-highest: ${c(8 * sign)} !important;
            --background-mod-subtle: ${c(5 * sign)} !important;
            --chat-background-default: ${c(5 * sign)} !important;
            --input-background-default: ${c(5 * sign)} !important;
            --modal-background: ${c(3 * sign)} !important;
            --app-frame-background: ${c(-3 * sign)} !important;
            --app-frame-border: ${c(8 * sign)} !important;
            --border-subtle: ${c(9 * sign)} !important;
            --border-muted: ${c(7 * sign)} !important;`;

    return `
        :root, .theme-dark, .theme-darker, .theme-midnight {${vars(d, 1)}${own(rgb(preset.dark, Math.max(dark.l, 9) + 4, 0.85), "255 255 255", false)}
        }
        .theme-light {${vars(step => l(-step), 1)}${own(rgb(preset.light, Math.min(light.l, 95) + 3, 0.9), "0 0 0", true)}
        }
    `;
}

// Panels give up 8px of their own size for the gap, so the surrounding grid keeps its dimensions
const floatingCss = `
    [class*="sidebar_"]:not([data-collapsed="true"]) > [class*="sidebarList_"] {
        box-sizing: border-box;
        width: calc(var(--custom-guild-sidebar-width) - var(--custom-guild-list-width) - 8px);
        margin: 0 8px 8px 0;
        border: none;
        border-radius: 22px;
        background: var(--vc-sheen), var(--background-base-lower);
        box-shadow: var(--vc-edge);
    }
    [class*="base_"] > [class*="content_"] > [class*="page_"] {
        padding: 0 8px 8px 0;
        border: none !important;
    }
    [class*="base_"] > [class*="content_"] > [class*="page_"] > :is([class*="chat_"], [class*="container_"]) {
        border: none !important;
        border-radius: 22px !important;
        overflow: hidden;
        box-shadow: var(--vc-edge);
    }
`;

// Only moves layers around, which costs next to nothing compared to redrawing them
const liveCss = ({ glows: [a, b, c] }: Preset) => `
    body::before, body::after {
        position: fixed;
        inset: -35%;
        z-index: -1;
        content: "";
        pointer-events: none;
        will-change: transform;
    }
    body::before {
        background: radial-gradient(38% 38% at 30% 32%, ${a}d0, transparent 70%), radial-gradient(30% 34% at 72% 70%, ${c}a0, transparent 70%);
        animation: vc-live-a 34s ease-in-out infinite alternate;
    }
    body::after {
        background: radial-gradient(32% 32% at 66% 30%, ${b}b0, transparent 70%), radial-gradient(26% 30% at 28% 74%, ${a}80, transparent 70%);
        animation: vc-live-b 46s ease-in-out infinite alternate;
    }
    html.vc-away body::before, html.vc-away body::after { animation-play-state: paused; }
    /* While something is dragged, the glass on top doesn't have to follow a moving background */
    html:is(.vc-dragging, .vc-busy) body::before, html:is(.vc-dragging, .vc-busy) body::after { animation-play-state: paused; }
    @keyframes vc-live-a { from { transform: rotate(0deg) translate(-4%, -3%); } to { transform: rotate(70deg) translate(6%, 5%) scale(1.12); } }
    @keyframes vc-live-b { from { transform: rotate(10deg) translate(5%, 4%) scale(1.1); } to { transform: rotate(-80deg) translate(-6%, -4%); } }
    @media (prefers-reduced-motion: reduce) { body::before, body::after { animation: none; } }
`;

const trafficLightsCss = `
    [class*="winButtons_"] > [class*="winButton_"] {
        width: 22px !important;
        background: radial-gradient(circle, var(--vc-light) 0 6px, transparent 6.5px) !important;
    }
    [class*="winButtons_"] > [class*="winButton_"]:nth-last-child(3) { --vc-light: #febc2e; }
    [class*="winButtons_"] > [class*="winButton_"]:nth-last-child(2) { --vc-light: #28c840; }
    [class*="winButtons_"] > [class*="winButton_"]:last-child { --vc-light: #ff5f57; }
    [class*="winButtons_"] > [class*="winButton_"] svg { visibility: hidden !important; }
    [class*="winButtons_"] > [class*="winButton_"]:hover { filter: brightness(1.12) drop-shadow(0 0 5px var(--vc-light)); }
    [class*="winButtons_"] > [class*="winButton_"]:active { filter: brightness(0.8); }
`;

export function buildThemeCss(options: ThemeOptions) {
    return [
        accentCss(options.accent),
        "::selection { background: var(--vc-selection); }",
        // Light mode can need a darker version, and dark mode a lighter one
        accentCss(getButtonColor(options.accent, getBackgrounds(options, false), false), ".theme-dark, .theme-darker, .theme-midnight"),
        accentCss(getButtonColor(options.accent, getBackgrounds(options, true), true), ".visual-refresh.theme-light, .theme-light"),
        linkCss(options),
        textCss(options),
        options.glass ? glassCss(options) : solidCss(options),
        options.glass && options.floating && floatingCss,
        options.glass && options.live && !options.seeThrough && !options.wallpaperUrl && liveCss(options.preset),
        options.trafficLights && trafficLightsCss
    ].filter(Boolean).join("\n");
}
