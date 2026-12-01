/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./style.css";

import { CLIENT_OWNER_BADGE } from "@shared/branding";
import { Tooltip } from "@webpack/common";

const SCALLOP =
    "M9.19 3.35A3.15 3.15 0 0 1 14.81 3.35A3.15 3.15 0 0 1 19.36 6.65A3.15 3.15 0 0 1 21.1 12A3.15 3.15 0 0 1 19.36 17.35A3.15 3.15 0 0 1 14.81 20.65A3.15 3.15 0 0 1 9.19 20.65A3.15 3.15 0 0 1 4.64 17.35A3.15 3.15 0 0 1 2.9 12A3.15 3.15 0 0 1 4.64 6.65A3.15 3.15 0 0 1 9.19 3.35Z";
const CHECK = "M8 12.3l2.7 2.7 5.3-5.6";
const PINK = "#f06dae";

/** For places that need an image, like profiles */
export const OWNER_BADGE_IMAGE =
    "data:image/svg+xml," +
    encodeURIComponent(
        `<svg xmlns="http://www.w3.org/2000/svg" viewBox="1.5 1.5 21 21" width="256" height="256"><path fill="${PINK}" d="${SCALLOP}"/><path fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="${CHECK}"/></svg>`,
    );

export function OwnerBadge({ size }: { size: number }) {
    return (
        <Tooltip text={CLIENT_OWNER_BADGE}>
            {tooltipProps => (
                <span
                    {...tooltipProps}
                    className="vc-owner-badge"
                    role="img"
                    aria-label={CLIENT_OWNER_BADGE}
                >
                    <svg viewBox="1.5 1.5 21 21" width={size} height={size} aria-hidden>
                        <path fill={PINK} d={SCALLOP} />
                        <path
                            fill="none"
                            stroke="#fff"
                            strokeWidth={2.3}
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d={CHECK}
                        />
                    </svg>
                </span>
            )}
        </Tooltip>
    );
}
