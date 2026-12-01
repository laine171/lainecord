/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { ApplicationCommandInputType } from "@api/Commands";
import { openSheet, SheetButton } from "@components/GlassSheet";
import { CLIENT_AUTHOR, CLIENT_NAME, CLIENT_VERSION } from "@shared/branding";
import { copyWithToast } from "@utils/discord";
import definePlugin from "@utils/types";
import { useEffect, useState } from "@webpack/common";

import { Result, runChecks } from "./checks";

const LABELS = { good: "Works", bad: "Problem", skip: "Skipped" };
const PATHS = { good: "M5 12.5l4.5 4.5L19 7.5", bad: "M6 6l12 12M18 6L6 18", skip: "M6 12h12" };

function Health() {
    const [results, setResults] = useState<Result[]>([]);
    const [done, setDone] = useState(false);
    const [run, setRun] = useState(0);

    useEffect(() => {
        let current = true;
        setDone(false);
        runChecks(r => current && setResults(r)).then(() => current && setDone(true));
        return () => void (current = false);
    }, [run]);

    const bad = results.filter(r => r.state === "bad").length;
    const order = [...results].sort((a, b) => Number(b.state === "bad") - Number(a.state === "bad"));
    const report = [`${CLIENT_NAME} ${CLIENT_VERSION} health check`, ...order.map(r => `${LABELS[r.state]}: ${r.name}${r.detail ? ` (${r.detail})` : ""}`)].join("\n");

    return (
        <>
            <div className="vc-health-top" data-state={!done ? "busy" : bad ? "bad" : "good"} role="status">
                <b>{!done ? "Checking" : bad ? `${bad} problem${bad === 1 ? "" : "s"} found` : "Everything works"}</b>
                <span>{results.length} checks</span>
            </div>
            <div className="vc-sheet-list">
                {order.map(r => (
                    <div key={r.name} className="vc-sheet-item">
                        <span className="vc-health-mark" data-state={r.state} aria-label={LABELS[r.state]}>
                            <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[r.state]} /></svg>
                        </span>
                        <div>
                            <b>{r.name}</b>
                            {r.detail && <span>{r.detail}</span>}
                        </div>
                    </div>
                ))}
            </div>
            <div className="vc-sheet-row vc-sheet-end">
                <SheetButton disabled={!done} onClick={() => setRun(run + 1)}>Check again</SheetButton>
                <SheetButton primary disabled={!done} onClick={() => copyWithToast("```\n" + report.replace(/```/g, "'''") + "\n```", "Copied")}>Copy results</SheetButton>
            </div>
        </>
    );
}

export const openHealth = () => openSheet("Health check", "Tests every feature here on your PC. Nothing is sent.", () => <Health />);

export default definePlugin({
    name: "HealthCheck",
    description: "Tests whether every feature works with the Discord you have. Type /health",
    tags: ["Utility"],
    authors: [CLIENT_AUTHOR],
    enabledByDefault: true,

    commands: [{
        name: "health",
        description: "Check whether everything works",
        inputType: ApplicationCommandInputType.BUILT_IN,
        execute: () => openHealth()
    }]
});
