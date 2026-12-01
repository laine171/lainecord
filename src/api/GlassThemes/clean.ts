/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Not an interface, because settings paths only work with type aliases
export type CleanOptions = {
    enabled: boolean;
    promos: boolean;
    activeNow: boolean;
    chatButtons: boolean;
    hoverDelay: boolean;
    placeholders: boolean;
    nameExtras: boolean;
    consistent: boolean;
};

const promoLinks = ["/store", "/shop", "/quest-home"].map(path => `a[href^="${path}"]`).join(", ");

const rules: Record<Exclude<keyof CleanOptions, "enabled">, string> = {
    promos: `
        [class*="privateChannels_"] :is(${promoLinks}),
        [class*="privateChannels_"] :is(li, [class*="friendsButtonContainer_"]):has(${promoLinks}),
        [class*="privateChannels_"] [class*="newBadge_"],
        [class*="premiumOffer"][class*="Badge_"],
        [class*="premiumTrialBadge_"] { display: none !important; }
    `,
    activeNow: '[class*="nowPlayingColumn_"]:not([class*="nowPlayingColumnFullWidth_"]) { display: none !important; }',
    chatButtons: `
        [class*="channelTextArea_"] .expression-picker-chat-input-button:not(:has([class*="emojiButton"])),
        [class*="channelTextArea_"] [class*="channelAppLauncher_"] { display: none !important; }
    `,
    // Only delays showing on hover. Keyboard focus and hiding stay instant
    hoverDelay: `
        .mouse-mode [id^="chat-messages-"] [class*="message_"]:hover [class*="buttons_"]:has(> [class*="buttonsInner_"]) {
            transition: opacity 0.15s ease 0.3s;
        }
    `,
    placeholders: '[class*="privateChannels_"] [class*="empty_"] { display: none !important; }',
    nameExtras: `
        [class*="clanTag_"], [class*="clanTagChiplet_"], [class*="chipletContainerInner_"] { display: none !important; }
        [class*="dnsFont_"] { font-family: inherit !important; }
    `,
    consistent: `
        :root, .visual-refresh, .theme-dark, .theme-darker, .theme-midnight, .theme-light {
            --radius-xs: 10px !important;
            --radius-sm: 14px !important;
            --radius-md: 20px !important;
            --radius-lg: 24px !important;
            --border-subtle: rgb(var(--vc-hairline, 128 128 128) / 0.08) !important;
            --border-muted: rgb(var(--vc-hairline, 128 128 128) / 0.06) !important;
            --scrollbar-thin-thumb: rgb(var(--vc-hairline, 128 128 128) / 0.2) !important;
            --scrollbar-auto-thumb: rgb(var(--vc-hairline, 128 128 128) / 0.2) !important;
            --scrollbar-thin-track: transparent !important;
            --scrollbar-auto-track: transparent !important;
        }
        [class*="lookFilled_"], [class*="lookOutlined_"] { border-radius: 999px !important; }
        [class*="imageWrapper_"], [class*="embedFull_"], [id^="message-content-"] pre code { border-radius: 14px !important; }
        [id^="message-content-"] pre code { padding: 12px 14px !important; }
        [id^="message-content-"] code:not(pre code) { border-radius: 7px; padding: 2px 6px; }
    `
};

export function buildCleanCss(options: CleanOptions) {
    const { consistent, enabled } = options;
    return [
        ...enabled ? (["promos", "activeNow", "chatButtons", "hoverDelay", "placeholders", "nameExtras"] as const).map(key => options[key] && rules[key]) : [],
        consistent && rules.consistent
    ].filter(Boolean).join("\n");
}
