/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { openSheet } from "@components/GlassSheet";

import { PARTS } from "./avatar/options";
import { ITEMS } from "./room/room";
import { GOALS, LOCKED_ITEMS, LOCKED_PARTS } from "./unlocks";

/** What a goal gives you */
function getPrize(id: string) {
    const item = ITEMS.find(i => (LOCKED_ITEMS as Record<string, { id: string; } | undefined>)[i.id]?.id === id);
    if (item) return `${item.label} for your room`;
    for (const [part, options] of Object.entries(LOCKED_PARTS)) {
        for (const [i, g] of Object.entries(options)) {
            const names = PARTS.find(p => p.id === part);
            if (g.id === id && names && "names" in names) return names.names[Number(i)];
        }
    }
    return "";
}

function Unlocks() {
    const list = Object.values(GOALS).map(g => {
        const [have, need] = g.progress();
        return { ...g, have: Math.min(have, need), need, done: have >= need };
    }).sort((a, b) => Number(a.done) - Number(b.done) || b.have / b.need - a.have / a.need);
    return (
        <div className="vc-sheet-list">
            {list.map(g => (
                <div key={g.id} className="vc-sheet-item">
                    <span className="vc-health-mark" data-state={g.done ? "good" : undefined}>{g.done ? "✓" : "🔒"}</span>
                    <div>
                        <b>{getPrize(g.id)}</b>
                        <span>{g.how}{!g.done && `, ${g.have} of ${g.need}`}</span>
                    </div>
                </div>
            ))}
        </div>
    );
}

export const openUnlocks = () => openSheet("Things to earn", "Counted on this PC only", () => <Unlocks />);
