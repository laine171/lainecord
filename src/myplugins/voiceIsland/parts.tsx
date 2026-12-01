/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useTimer } from "@utils/react";
import { GuildMemberStore, RelationshipStore, useEffect, useLayoutEffect, useRef, UserStore, useState, useStateFromStores } from "@webpack/common";
import type { ReactNode } from "react";

import { updateIsland } from "./store";

/** Server nickname, your own nickname for them, display name, then username */
export function getName(userId: string, guildId?: string | null) {
    const user = UserStore.getUser(userId) as any;
    return (guildId && GuildMemberStore.getNick(guildId, userId))
        || RelationshipStore.getNickname(userId)
        || user?.globalName
        || user?.username
        || "Someone";
}

export function formatTime(ms: number) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const hours = Math.floor(total / 3600);
    const pad = (n: number) => String(n).padStart(2, "0");
    const rest = `${pad(Math.floor(total / 60) % 60)}:${pad(total % 60)}`;
    return hours ? `${hours}:${rest}` : rest;
}

export function Avatar({ userId, guildId, size, speaking }: { userId: string; guildId?: string | null; size: number; speaking?: boolean; }) {
    const src = useStateFromStores([UserStore], () => UserStore.getUser(userId)?.getAvatarURL(guildId, size * 2, false));
    return (
        <span className="vc-island-avatar" data-speaking={speaking} style={{ width: size, height: size }}>
            {src && <img src={src} alt="" draggable={false} />}
        </span>
    );
}

export function Countdown({ endsAt }: { endsAt: number; }) {
    useTimer({ deps: [endsAt] });
    return <span className="vc-island-time">{formatTime(endsAt - Date.now())}</span>;
}

export function Waveform({ active }: { active: boolean; }) {
    return (
        <span className="vc-island-wave" data-active={active} aria-hidden>
            <i /><i /><i /><i />
        </span>
    );
}

// Discord stores volume as amplitude, but its sliders follow how loud it sounds
export const toSlider = (amplitude: number) => {
    if (amplitude <= 0) return 0;
    const n = amplitude / 100;
    return (n < 1 ? n ** (1 / 2.8) : 20 * Math.log10(n) / 6 + 1) * 100;
};
export const fromSlider = (value: number) => {
    if (value <= 0) return 0;
    const n = value / 100;
    return (n < 1 ? n ** 2.8 : 10 ** ((n - 1) * 6 / 20)) * 100;
};

export function VolumeSlider({ label, icon, value, max, onChange }: { label: string; icon: ReactNode; value: number; max: number; onChange(value: number): void; }) {
    const [local, setLocal] = useState(value);
    useEffect(() => setLocal(value), [value]);

    return (
        <label className="vc-island-cc-slider" style={{ "--fill": `${Math.min(100, local / max * 100)}%` } as React.CSSProperties}>
            {icon}
            <input
                type="range"
                aria-label={label}
                aria-valuetext={`${Math.round(local)}%`}
                min={0}
                max={max}
                value={Math.round(local)}
                onChange={e => {
                    const v = Number(e.currentTarget.value);
                    setLocal(v);
                    onChange(v);
                }}
            />
        </label>
    );
}

interface ControlButtonProps {
    label: string;
    variant?: "on" | "danger" | "accept";
    pressed?: boolean;
    onClick(): void;
    children: ReactNode;
}

export function ControlButton({ label, variant, pressed, onClick, children }: ControlButtonProps) {
    return (
        <button type="button" className="vc-island-button" data-variant={variant} aria-label={label} title={label} aria-pressed={pressed} onClick={onClick}>
            {children}
        </button>
    );
}

/** Just an icon, for controls that don't need a background */
export function IconButton({ label, size, onClick, children }: { label: string; size?: "big"; onClick(): void; children: ReactNode; }) {
    return (
        <button type="button" className="vc-island-icon-button" data-size={size} aria-label={label} title={label} onClick={onClick}>
            {children}
        </button>
    );
}

// The shell gets an explicit size so it can morph between contents of different sizes
export function Shell({ expanded, position, children, ...props }: { expanded: boolean; position: string; children: ReactNode; } & React.HTMLAttributes<HTMLDivElement>) {
    const content = useRef<HTMLDivElement>(null);
    const [size, setSize] = useState<{ width: number; height: number; }>();

    useLayoutEffect(() => {
        const el = content.current;
        if (!el) return;

        const measure = () => setSize({ width: el.offsetWidth, height: el.offsetHeight });
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        return () => observer.disconnect();
    }, []);

    return (
        <div className="vc-island" data-expanded={expanded} data-position={position} style={size} {...props}>
            <div className="vc-island-content" ref={content}>{children}</div>
        </div>
    );
}

interface ExpandableProps {
    label: string;
    position: string;
    pill: ReactNode;
    panel: ReactNode;
    /** Open this on click instead of expanding on hover */
    onPillClick?(): void;
}

/** A pill that springs open into a panel on hover, click or keyboard focus */
export function Expandable({ label, position, pill, panel, onPillClick }: ExpandableProps) {
    const [expanded, setExpanded] = useState(false);
    const openedByKeyboard = useRef(false);
    const panelRef = useRef<HTMLDivElement>(null);
    const hoverTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

    const setExpandedSoon = (value: boolean, delay: number) => {
        clearTimeout(hoverTimer.current);
        hoverTimer.current = setTimeout(() => setExpanded(value), delay);
    };

    useEffect(() => () => clearTimeout(hoverTimer.current), []);

    useEffect(() => {
        if (!expanded) return;

        // The pill is replaced when expanding, so move its focus into the panel
        if (openedByKeyboard.current) panelRef.current?.querySelector("button")?.focus();
        openedByKeyboard.current = false;

        updateIsland(s => s.busy = true);
        return () => updateIsland(s => s.busy = false);
    }, [expanded]);

    // mouseleave gets lost when the pill under the cursor is swapped for the panel, so track the pointer while expanded
    useEffect(() => {
        if (!expanded) return;

        let closing = false;
        const close = () => {
            if (closing || document.activeElement?.matches(".vc-island :focus-visible")) return;
            closing = true;
            setExpandedSoon(false, 300);
        };
        const onMove = (e: PointerEvent) => {
            // Dragging a slider past the edge
            if (e.buttons) return;
            if (!(e.target as Element).closest?.(".vc-island")) return close();
            if (closing) clearTimeout(hoverTimer.current);
            closing = false;
        };

        document.addEventListener("pointermove", onMove);
        document.documentElement.addEventListener("mouseleave", close);
        return () => {
            document.removeEventListener("pointermove", onMove);
            document.documentElement.removeEventListener("mouseleave", close);
        };
    }, [expanded]);

    if (onPillClick) {
        return (
            <Shell expanded={false} position={position}>
                <button type="button" className="vc-island-pill" aria-label={label} onClick={onPillClick}>{pill}</button>
            </Shell>
        );
    }

    return (
        <Shell
            expanded={expanded}
            position={position}
            role="region"
            aria-label={label}
            onMouseEnter={() => setExpandedSoon(true, 120)}
            onMouseLeave={() => !expanded && clearTimeout(hoverTimer.current)}
            onFocus={e => {
                if (!expanded) openedByKeyboard.current = e.target.matches(":focus-visible");
                setExpandedSoon(true, 0);
            }}
            onBlur={e => {
                if (!e.currentTarget.contains(e.relatedTarget)) setExpandedSoon(false, 150);
            }}
            onKeyDown={e => {
                if (e.key === "Escape") setExpandedSoon(false, 0);
            }}
        >
            {expanded
                ? <div className="vc-island-panel" ref={panelRef}>{panel}</div>
                : <button type="button" className="vc-island-pill" aria-label={`${label}. Show controls`} onClick={() => setExpandedSoon(true, 0)}>{pill}</button>}
        </Shell>
    );
}
