/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { recordError } from "@api/ErrorLog";
import { offerSafeMode, setCrashed } from "@api/SafeMode";
import { Devs } from "@utils/constants";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { closeAllModals, ExpressionPickerStore, FluxDispatcher, NavigationRouter } from "@webpack/common";

const logger = new Logger("CrashHandler");

const MAX_CRASHES = 3;
const FORGET_AFTER = 60_000;
let crashes: number[] = [];

function attempt(what: string, fn: () => void) {
    try {
        fn();
    } catch (e) {
        logger.debug(`Failed to ${what}`, e);
    }
}

export default definePlugin({
    name: "CrashHandler",
    description: "Recovers when Discord crashes, and offers safe mode if that does not help",
    authors: [Devs.Nuckyz],
    required: true,

    patches: [
        {
            find: "#{intl::ERRORS_UNEXPECTED_CRASH}",
            replacement: {
                match: /this\.setState\((.+?)\)/,
                replace: "$self.handleCrash(this,$1)"
            }
        }
    ],

    handleCrash(component: { setState(state: any): void; }, state: any) {
        component.setState(state);

        const now = Date.now();
        crashes = [...crashes.filter(t => now - t < FORGET_AFTER), now];
        const count = crashes.length;
        recordError("Crash", state?.error);
        logger.error(`Discord crashed (${count})`, state?.error);

        if (count >= MAX_CRASHES) {
            setCrashed(true);
            offerSafeMode();
            return;
        }

        // React breaks when it has to render again right away
        setTimeout(() => {
            attempt("close the picker", () => ExpressionPickerStore.closeExpressionPicker());
            attempt("close menus", () => FluxDispatcher.dispatch({ type: "CONTEXT_MENU_CLOSE" }));
            attempt("close modals", () => closeAllModals());
            attempt("close the profile", () => FluxDispatcher.dispatch({ type: "USER_PROFILE_MODAL_CLOSE" }));
            attempt("close layers", () => FluxDispatcher.dispatch({ type: "LAYER_POP_ALL" }));
            // Whatever is on screen crashes every time, so leave it
            if (count > 1) attempt("go home", () => NavigationRouter.transitionToGuild("@me"));
            attempt("recover", () => component.setState({ error: null, info: null }));
        }, 50);
    }
});
