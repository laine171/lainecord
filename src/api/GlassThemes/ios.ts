/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export interface IosOptions {
    controls: boolean;
    motion: boolean;
    appIcons: boolean;
    focusMenus: boolean;
    serverList: boolean;
    panels: boolean;
}

const controlsCss = `
    [class*="switchIndicator_"] {
        border-radius: 999px !important;
        box-shadow: inset 0 1px 3px rgb(0 0 0 / 0.25);
    }
    [class*="switchIndicator_"] [class*="thumb_"] svg path, .vc-switch-slider path { display: none; }
    [class*="switchIndicator_"] [class*="thumb_"], .vc-switch-slider { filter: drop-shadow(0 2px 4px rgb(0 0 0 / 0.3)); }
    .vc-switch-container { border-radius: 999px; }
    .vc-switch-slider { transition: transform 0.3s cubic-bezier(0.3, 1.4, 0.5, 1); }

    [class*="slider_"]:has(> [class*="track_"]), [class*="slider_"] { --grabber-size: 22px !important; --bar-size: 5px !important; }
    [class*="slider_"] [class*="grabber_"] {
        border: none !important;
        background: #fff;
        box-shadow: 0 2px 8px rgb(0 0 0 / 0.35) !important;
    }
    [class*="slider_"] [class*="barFill_"] { border-radius: 999px; }

    .vc-settings-tab-bar, [class*="segmentedControl_"] {
        gap: 4px;
        padding: 4px !important;
        border: none !important;
        border-radius: 999px !important;
        background: rgb(var(--vc-hairline, 128 128 128) / 0.1);
    }
    .vc-settings-tab-bar { width: fit-content; }
    .vc-settings-tab-bar > *, [class*="segmentedItem_"] {
        margin: 0 !important;
        padding: 6px 16px !important;
        border: none !important;
        border-radius: 999px !important;
    }
    .vc-settings-tab-bar > [aria-selected="true"], [class*="segmentedItemSelected_"] {
        background: rgb(var(--vc-hairline, 128 128 128) / 0.16);
        box-shadow: 0 2px 8px rgb(0 0 0 / 0.2);
    }

    .vc-card, .vc-settings-switches, .vc-notification-root { border-radius: 20px !important; }
    .vc-settings-switches {
        padding: 8px 16px;
        background: rgb(var(--vc-hairline, 128 128 128) / 0.06);
    }
    .vc-settings-tile {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 24px;
        height: 24px;
        border-radius: 7px;
        color: #fff;
    }
    .vc-settings-tile svg { width: 15px; height: 15px; color: #fff; }

    .vc-notification-root {
        backdrop-filter: blur(30px) saturate(1.8);
        box-shadow: var(--vc-edge, inset 0 0 0 1px rgb(128 128 128 / 0.2)), 0 16px 40px rgb(0 0 0 / 0.35);
    }
`;

const motionCss = `
    @media (prefers-reduced-motion: no-preference) {
        /*
         * Not on things that get dragged around, like the screen share window, and not on pictures and GIFs.
         * Those have small buttons on top, like the GIF star, that would move out from under the pointer
         */
        :is(button, [role="button"], [class*="blobContainer_"]):active:not([class*="pictureInPicture"], [class*="pictureInPicture"] *, [draggable="true"], [id^="message-accessories-"] *, [id*="picker-tab-panel"] *, [class*="drawerSizingWrapper_"] [class*="content"] *, [class*="imageWrapper_"], [class*="imageWrapper_"] *, [class*="avorite"]) { scale: 0.96; }

        [class*="layerContainer_"] :is([class^="menu_"], [class*=" menu_"], [class*="user-profile-popout"]) {
            animation: vc-ios-pop 0.28s cubic-bezier(0.25, 1.3, 0.45, 1);
        }
        .vc-notification-root { animation: vc-ios-drop 0.4s cubic-bezier(0.25, 1.3, 0.45, 1); }
        [data-list-id="chat-messages"] { animation: vc-ios-fade 0.22s ease; }

        @keyframes vc-ios-pop { from { opacity: 0; scale: 0.9; } }
        @keyframes vc-ios-drop { from { opacity: 0; translate: 0 20px; } }
        @keyframes vc-ios-fade { from { opacity: 0; } }
    }
`;

const appIconsCss = `
    [class*="blobContainer_"] foreignObject { mask: none !important; }
    [class*="blobContainer_"] :is([class*="wrapper_"], [class*="childWrapper_"], img) { border-radius: 27% !important; }
    [class*="blobContainer_"] [class*="wrapper_"] { overflow: hidden; box-shadow: 0 4px 12px rgb(0 0 0 / 0.25); }
    /* Growing under the pointer is the Dock's job, so there is only one thing moving them */
    [class*="numberBadge_"] { background-color: #e5342b !important; color: #fff !important; }
`;

// A huge shadow dims everything behind a menu without needing to watch for menus opening
const focusMenusCss = `
    [class*="layerContainer_"] :is([class^="menu_"], [class*=" menu_"]):not([class*="submenu_"]) {
        box-shadow: 0 0 0 100vmax rgb(0 0 0 / 0.45), 0 18px 50px rgb(0 0 0 / 0.4) !important;
    }
`;

const serverListCss = `
    /* Server icons sit in their own glass strip. It gives up its own width for the gap, so the grid stays the same */
    nav[class*="guilds_"] > [class*="tree_"] {
        --custom-guild-list-width: 56px;
        box-sizing: border-box;
        width: 56px;
        margin: 0 8px;
        border-radius: 20px;
        overflow: hidden;
        background: var(--vc-sheen, none), rgb(var(--vc-glass, var(--vc-strip, 30 31 34)) / 0.28);
        box-shadow: var(--vc-edge, inset 0 0 0 1px rgb(128 128 128 / 0.15));
    }
    /* Without a theme, light mode gets a light strip */
    .theme-light nav[class*="guilds_"] > [class*="tree_"] { --vc-strip: 255 255 255; }
    nav[class*="guilds_"] { width: 72px !important; }
    nav[class*="guilds_"] [class*="scroller_"] { padding-top: 8px !important; }
    /* The strip is narrow, so a scrollbar would cut off the icons. Scrolling still works */
    nav[class*="guilds_"] [class*="scroller_"] { scrollbar-width: none !important; }
    nav[class*="guilds_"] [class*="scroller_"]::-webkit-scrollbar { display: none !important; width: 0 !important; }

    /* Icons: one shape, with a ring around the open server */
    nav[class*="guilds_"] [class*="blobContainer_"] { border-radius: 27%; }
    nav[class*="guilds_"] [class*="blobContainer_"][class*="selected_"] {
        box-shadow: 0 0 0 2px var(--brand-500), 0 4px 16px color-mix(in srgb, var(--brand-500) 45%, transparent);
    }
    nav[class*="guilds_"] [class*="childWrapper_"]:not(:hover) { background-color: rgb(var(--vc-hairline, 128 128 128) / 0.09); }
    nav[class*="guilds_"] [class*="selected_"] [class*="childWrapper_"] { background-color: color-mix(in srgb, var(--brand-500) 78%, black); }
    nav[class*="guilds_"] [class*="pill_"] span { background-color: var(--brand-500); }
    nav[class*="guilds_"] [class*="circleIconButton_"] { border-radius: 27%; background-color: rgb(var(--vc-hairline, 128 128 128) / 0.09); }
    nav[class*="guilds_"] [class*="guildSeparator_"] { width: 24px; background-color: rgb(var(--vc-hairline, 128 128 128) / 0.12); }
    nav[class*="guilds_"] [class*="folderGroupBackground_"] { border: none; border-radius: 16px; background-color: rgb(var(--vc-hairline, 128 128 128) / 0.08); }

    /* Channels: softer colors, one clear selected row */
    [class*="sidebarList_"] {
        --interactive-background-hover: rgb(var(--vc-hairline, 128 128 128) / 0.07) !important;
        --interactive-background-selected: color-mix(in srgb, var(--brand-500) 26%, transparent) !important;
        --interactive-background-active: color-mix(in srgb, var(--brand-500) 34%, transparent) !important;
    }
    [class*="sidebarList_"] header { border-bottom: none; box-shadow: none; }
    [class*="sidebarList_"] [class*="link_"]:has([data-list-item-id^="channels___"]),
    [class*="sidebarList_"] [data-list-item-id^="channels___"],
    [class*="sidebarList_"] [class*="voiceUser_"] [class*="content_"] { border-radius: 12px; }

    /* Categories step back */
    [class*="sidebarList_"] [data-list-item-id^="channels___"][aria-expanded] {
        font-size: 11px;
        letter-spacing: 0.02em;
        opacity: 0.6;
    }
    [class*="sidebarList_"] [data-list-item-id^="channels___"][aria-expanded]:hover,
    [class*="sidebarList_"] [data-list-item-id^="channels___"][aria-expanded]:focus-visible { opacity: 1; }

    /* User limits and LIVE tags are details, not headlines */
    [class*="sidebarList_"] :is([class*="users_"], [class*="total_"]) {
        padding-inline: 2px;
        border: none;
        background: none;
        opacity: 0.6;
    }
    [class*="sidebarList_"] :is([class*="users_"], [class*="total_"])::after { display: none; }
    [class*="voiceUser_"] [class*="live_"] { padding: 1px 6px; border-radius: 999px; font-size: 9px; line-height: 14px; }
    [class*="voiceUser_"] [class*="username_"] { font-size: 13px; }

    /* The chat is rounded in servers too, where it isn't a direct child of the page */
    [class*="content_"] > [class*="page_"] [class*="chat_"]:has(> [class*="content_"] > [class*="chatContent_"]) {
        border-radius: 22px !important;
        overflow: hidden;
        box-shadow: var(--vc-edge, none);
    }
`;

const panelsCss = `
    /* Active Now as its own panel with glass cards */
    [class*="nowPlayingColumn_"]:not([class*="nowPlayingColumnFullWidth_"]) {
        margin: 12px 12px 12px 0;
        border-radius: 20px;
        overflow: hidden;
        background: rgb(var(--vc-hairline, 128 128 128) / 0.05);
        box-shadow: var(--vc-edge, inset 0 0 0 1px rgb(128 128 128 / 0.15));
    }
    [class*="nowPlayingColumn_"] [class*="itemCard_"] {
        border: none !important;
        border-radius: 18px;
        overflow: hidden;
        background: var(--vc-sheen, none), rgb(var(--vc-hairline, 128 128 128) / 0.07) !important;
        box-shadow: var(--vc-edge, none);
    }
    [class*="nowPlayingColumn_"] [class*="itemCard_"][class*="interactive_"]:hover { background: rgb(var(--vc-hairline, 128 128 128) / 0.11) !important; }
    [class*="nowPlayingColumn_"] [class*="itemCard_"] :is([class*="outer_"], [class*="inset_"], header, section) { border: none; background: none !important; }
    [class*="nowPlayingColumn_"] [class*="inset_"] { box-shadow: 0 1px 0 rgb(var(--vc-hairline, 128 128 128) / 0.08) inset; border-radius: 0; }
    [class*="nowPlayingColumn_"] [class*="emptyCard_"] {
        border-radius: 18px;
        background: rgb(var(--vc-hairline, 128 128 128) / 0.06);
    }
    [class*="nowPlayingColumn_"] button { border-radius: 999px !important; }

    /* Inbox */
    [class*="layerContainer_"] [class*="layer_"] > *:has([class*="inboxTitle_"]) {
        --background-base-lowest: transparent !important;
        --background-base-lower: rgb(var(--vc-hairline, 128 128 128) / 0.05) !important;
        --background-base-low: rgb(var(--vc-hairline, 128 128 128) / 0.07) !important;
        --background-surface-high: rgb(var(--vc-glass, 30 31 34) / 0.78) !important;
        --background-surface-higher: rgb(var(--vc-hairline, 128 128 128) / 0.08) !important;
        --background-surface-highest: rgb(var(--vc-hairline, 128 128 128) / 0.1) !important;
        border: none !important;
        border-radius: 26px !important;
        overflow: hidden;
        background: var(--vc-sheen, none), rgb(var(--vc-glass, 30 31 34) / 0.78) !important;
        backdrop-filter: blur(40px) saturate(1.8);
        box-shadow: var(--vc-edge, inset 0 0 0 1px rgb(128 128 128 / 0.15)), 0 24px 60px rgb(0 0 0 / 0.45) !important;
    }
    [class*="inboxIcon_"] { color: var(--brand-500); }
    [class*="inboxTitle_"] { font-weight: 700; }
    [class*="headerTabs_"] { margin: 0; }
    [class*="tabBar_"]:has([class*="tabLabel_"]) {
        gap: 4px;
        margin: 12px 0;
        padding: 4px;
        border: none;
        border-radius: 999px;
        background: rgb(var(--vc-hairline, 128 128 128) / 0.09);
    }
    [class*="tabBar_"] > [class*="tab_"]:has([class*="tabLabel_"]) {
        margin: 0 !important;
        padding: 7px 10px;
        border: none !important;
        border-radius: 999px;
    }
    [class*="tabBar_"] > [class*="tab_"][aria-selected="true"]:has([class*="tabLabel_"]) {
        background: rgb(var(--vc-hairline, 128 128 128) / 0.16);
        box-shadow: 0 2px 8px rgb(0 0 0 / 0.2);
    }
`;

export const buildIosCss = ({ controls, motion, appIcons, focusMenus, serverList, panels }: IosOptions) => [
    controls && controlsCss,
    motion && motionCss,
    appIcons && appIconsCss,
    focusMenus && focusMenusCss,
    serverList && serverListCss,
    panels && panelsCss
].filter(Boolean).join("\n");
