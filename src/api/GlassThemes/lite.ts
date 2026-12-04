/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Cuts whatever keeps the graphics card busy: blur, large gradients and things that move on their own.
 * Surfaces that relied on blur become solid, so text stays readable.
 *
 * Only names what it changes. A rule for every element made the page use twice as much memory
 */
export const liteCss = (themed: boolean) => `
    ${themed ? `
        body { background: var(--vc-wallpaper) !important; }
        [data-mana-component="modal"], [class*="layerContainer_"] :is([class^="menu_"], [class*=" menu_"], [class*="user-profile-popout"], [class*="rootWithShadow_"], [class*="quickswitcher_"]) {
            backdrop-filter: none !important;
        }
        [data-mana-component="modal"], [class*="layerContainer_"] :is([class^="menu_"], [class*=" menu_"]) { background: rgb(var(--vc-glass)) !important; }
        [class*="panels_"], [class*="layer_"] > *:has([class*="inboxTitle_"]), [class*="drawerSizingWrapper_"] > * { backdrop-filter: none !important; }
        [class*="layer_"] > *:has([class*="inboxTitle_"]), [class*="drawerSizingWrapper_"] > * { background: rgb(var(--vc-glass)) !important; }
        [class*="channelTextArea_"]:not(:has([class*="channelTextArea_"])) { backdrop-filter: none !important; background: rgb(var(--vc-glass)) !important; }
    ` : ""}
    .vc-island, .vc-island-bubble, .vc-island-lock, .vc-welcome-screen, .vc-safe-card, .vc-sheet, .vc-photo, .vc-spot-panel, .vc-lobby-info, .vc-tap, .vc-mark, .vc-overlay:has(> .vc-mc) {
        backdrop-filter: none !important;
    }
    .vc-island, .vc-island[data-expanded="true"], .vc-island-bubble { background: rgb(var(--vc-island-tint) / 0.97) !important; }
    .vc-island-lock, .vc-welcome-screen, .vc-photo { background: rgb(12 10 18 / 0.97) !important; }
    .vc-sheet, .vc-spot-panel { background: rgb(26 24 34) !important; }
    .vc-lobby-info, .vc-tap { background: rgb(26 24 34) !important; color: #fff; }
    .vc-spot-glow, .vc-living { display: none; }
    body:has(.theme-light) .vc-sheet { background: rgb(250 250 255) !important; }
    .vc-island, .vc-island *, .vc-island-bubble, .vc-island-bubble *, .vc-welcome-screen *, .vc-sheet, .vc-overlay, .vc-photo, .vc-spot-panel, .vc-spot-body, .vc-pins-typing i {
        animation: none !important;
        transition: none !important;
    }
    [class*="profileEffects_"], [class*="nameplate"] video { display: none !important; }
`;
