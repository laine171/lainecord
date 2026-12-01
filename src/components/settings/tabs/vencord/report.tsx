/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { getErrors } from "@api/ErrorLog";
import { isPluginEnabled, plugins } from "@api/PluginManager";
import { IS_SAFE_MODE } from "@api/SafeMode";
import { Settings } from "@api/Settings";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_NAME, CLIENT_VERSION } from "@shared/branding";
import { gitHash } from "@shared/vencordUserAgent";
import { copyWithToast } from "@utils/discord";
import { useState } from "@webpack/common";
import { patches } from "@webpack/patcher";

/** Only what is needed to find a problem. No names, ids, messages, servers or files */
export function buildReport(description: string) {
    const { glassTheme, liteMode, cleanMode } = Settings;
    const versions = VencordNative.native.getVersions();
    const on = Object.values(plugins).filter(p => !p.required && !p.name.endsWith("API") && isPluginEnabled(p.name)).map(p => p.name).sort();
    const unapplied = patches.filter(p => !p.all).map(p => p.plugin);
    const errors = getErrors();
    const env = (window as any).GLOBAL_ENV;

    return [
        `${CLIENT_NAME} ${CLIENT_VERSION} (${gitHash}${IS_STANDALONE ? "" : ", development"})${IS_SAFE_MODE ? ", safe mode" : ""}`,
        `Discord ${env?.RELEASE_CHANNEL ?? "unknown"}, build ${env?.SENTRY_TAGS?.buildId?.slice(0, 7) ?? "unknown"}`,
        `Electron ${versions.electron ?? "?"}, Chrome ${versions.chrome ?? "?"}`,
        `Window ${innerWidth}x${innerHeight}, zoom ${Math.round(devicePixelRatio * 100)}%`,
        `Theme ${glassTheme.enabled ? `${glassTheme.preset}, glass ${glassTheme.glass}, blur ${glassTheme.blur}` : "off"}, lite ${liteMode.enabled}, clean ${cleanMode.enabled}, custom CSS ${!!Settings.useQuickCss && Settings.enabledThemes.length + Settings.themeLinks.length > 0}`,
        `Plugins: ${on.join(", ") || "none"}`,
        `Waiting patches: ${[...new Set(unapplied)].join(", ") || "none"}`,
        "",
        errors.length ? `Errors:\n${errors.map(e => `- ${e}`).join("\n")}` : "No errors",
        ...description.trim() ? ["", "What happened:", description.trim()] : []
    ].join("\n");
}

function Report({ close }: { close(): void; }) {
    const [text, setText] = useState("");
    const report = buildReport(text);
    return (
        <>
            <textarea data-autofocus className="vc-sheet-input" style={{ height: 90 }} aria-label="What happened" placeholder="What did you do, and what went wrong?" maxLength={1500} value={text} onChange={e => setText(e.currentTarget.value)} />
            <textarea className="vc-sheet-input" style={{ height: 220, font: "400 12px/18px var(--font-code)" }} aria-label="The report" readOnly value={report} />
            <div className="vc-sheet-row vc-sheet-end">
                <SheetButton primary onClick={() => {
                    copyWithToast("```\n" + report.replace(/```/g, "'''") + "\n```", "Report copied");
                    close();
                }}>Copy report</SheetButton>
            </div>
        </>
    );
}

export const openReport = () => openSheet("Report a problem", "This is everything in the report. Nothing is sent: copy it and paste it to whoever gave you the app.", close => <Report close={close} />);
