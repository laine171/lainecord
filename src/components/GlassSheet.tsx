/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./GlassSheet.css";

import ErrorBoundary from "@components/ErrorBoundary";
import { createRoot, useEffect, useRef } from "@webpack/common";
import type { ReactNode } from "react";

interface SheetProps {
    title: string;
    subtitle?: string;
    /** Extra class. Leaves the header out */
    bare?: string;
    /** Extra class. Keeps the header */
    className?: string;
    onClose(): void;
    children: ReactNode;
}

function Sheet({ title, subtitle, bare, className, onClose, children }: SheetProps) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const previous = document.activeElement as HTMLElement | null;
        (ref.current?.querySelector<HTMLElement>("[data-autofocus]") ?? ref.current)?.focus();

        // Keep the keyboard in here instead of the chat behind it
        const onKeyDown = (e: KeyboardEvent) => {
            if (!ref.current) return;
            if (e.key === "Escape") {
                e.preventDefault();
                e.stopImmediatePropagation();
                return onClose();
            }
            if (e.key === "Tab") {
                const all = [...ref.current.querySelectorAll<HTMLElement>("button:not(:disabled), input, textarea, a")];
                const at = all.indexOf(document.activeElement as HTMLElement);
                e.preventDefault();
                all.at((at + (e.shiftKey ? -1 : 1) + all.length) % all.length)?.focus();
            }
            if (ref.current.contains(document.activeElement)) return;
            ref.current.focus();
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => {
            window.removeEventListener("keydown", onKeyDown, true);
            previous?.focus?.({ preventScroll: true });
        };
    }, []);

    return (
        <div className="vc-overlay" onMouseDown={e => e.target === e.currentTarget && onClose()}>
            <div ref={ref} className={["vc-sheet", bare, className].filter(Boolean).join(" ")} role="dialog" aria-modal aria-label={title} tabIndex={-1}>
                {!bare && <header>
                    <div>
                        <h2>{title}</h2>
                        {subtitle && <p>{subtitle}</p>}
                    </div>
                    <button type="button" className="vc-sheet-close" aria-label="Close" onClick={onClose}>
                        <svg viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" aria-hidden><path d="M5 5l14 14M19 5L5 19" /></svg>
                    </button>
                </header>}
                <div className="vc-sheet-body">{children}</div>
            </div>
        </div>
    );
}

let close: (() => void) | null = null;

/** Opens a glass window on top of everything. Replaces the one that is open */
export function openSheet(title: string, subtitle: string | undefined, render: (close: () => void) => ReactNode, bare?: string, className?: string) {
    close?.();

    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    // Discord listens further out. Added after React's own listeners on this element, so those still get everything
    for (const type of ["keydown", "keyup", "keypress", "paste"]) container.addEventListener(type, e => e.stopPropagation());
    const closeThis = close = () => {
        if (close === closeThis) close = null;
        container.remove();
        // React can't unmount while it is handling the click that got us here
        setTimeout(() => root.unmount());
    };
    root.render(
        <ErrorBoundary noop onError={closeThis}>
            <Sheet title={title} subtitle={subtitle} bare={bare} className={className} onClose={closeThis}>{render(closeThis)}</Sheet>
        </ErrorBoundary>
    );
}

export const closeSheet = () => close?.();

export function SheetButton({ primary, ...props }: React.ButtonHTMLAttributes<HTMLButtonElement> & { primary?: boolean; }) {
    return <button type="button" className={primary ? "vc-sheet-button vc-sheet-primary" : "vc-sheet-button"} {...props} />;
}
