/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./SafeMode.css";

import { CLIENT_NAME } from "@shared/branding";

/** Set when the app couldn't start a few times in a row. Optional plugins and themes are off */
export const IS_SAFE_MODE = !!VencordNative.boot?.safeMode;

/** Turning these off would do harm, so safe mode doesn't */
const ALWAYS_ON = ["PrivacyMode"];

export const isAllowedInSafeMode = (plugin: string) => !IS_SAFE_MODE || ALWAYS_ON.includes(plugin);

let crashed = false;
export const setCrashed = (value: boolean) => crashed = value;

interface Action {
    text: string;
    primary?: boolean;
    onClick?(): void;
}

// Made without React, since this has to work when React doesn't
function showCard(title: string, text: string, actions: Action[]) {
    document.querySelector(".vc-safe-card")?.remove();

    const add = <K extends keyof HTMLElementTagNameMap>(parent: HTMLElement, tag: K, className: string, content = "") => {
        const element = document.createElement(tag);
        element.className = className;
        element.textContent = content;
        parent.append(element);
        return element;
    };

    const card = add(document.body, "div", "vc-safe-card");
    card.setAttribute("role", "alertdialog");
    card.setAttribute("aria-label", title);
    add(card, "div", "vc-safe-title", title);
    add(card, "div", "vc-safe-text", text);
    const row = add(card, "div", "vc-safe-row");
    for (const { text, primary, onClick } of actions) {
        const button = add(row, "button", `vc-safe-button${primary ? " vc-safe-primary" : ""}`, text);
        button.type = "button";
        button.onclick = () => {
            card.remove();
            onClick?.();
        };
    }
}

export function offerSafeMode() {
    showCard(
        "Discord keeps crashing",
        `Safe mode starts ${CLIENT_NAME} with themes and optional plugins off. Nothing is deleted, and Privacy Mode keeps working.`,
        [
            { text: "Not now" },
            { text: "Restart", onClick: () => VencordNative.safety?.restart(false) },
            { text: "Safe mode", primary: true, onClick: () => VencordNative.safety?.restart(true) }
        ]
    );
}

function showBootCard() {
    const undone = VencordNative.boot?.undone;
    if (IS_SAFE_MODE) {
        showCard(
            `${CLIENT_NAME} is in safe mode`,
            "It didn't start properly, so themes and optional plugins are off this time. Your settings are still there, and Privacy Mode keeps working.",
            [
                { text: "Stay here" },
                { text: "Restart normally", primary: true, onClick: () => VencordNative.safety?.restart(false) }
            ]
        );
    } else if (undone) {
        showCard(
            "An update was undone",
            `Version ${undone} didn't start on this PC, so the one before it is back. Everything else is unchanged.`,
            [{ text: "OK", primary: true }]
        );
    }
}

/** Reports that the app is up once Discord has been showing something for a while */
export function watchHealth() {
    let good = 0;
    const timer = setInterval(() => {
        const isUp = !crashed && (document.getElementById("app-mount")?.textContent?.length ?? 0) > 20;
        good = isUp ? good + 1 : 0;
        if (good < 5) return;

        clearInterval(timer);
        VencordNative.safety?.healthy();
        showBootCard();
    }, 2000);
}
