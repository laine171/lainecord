/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { classNameFactory } from "@utils/css";
import { copyWithToast } from "@utils/discord";
import { Logger } from "@utils/Logger";
import { saveFile } from "@utils/web";
import { showToast, useEffect, useLayoutEffect, useRef, useState } from "@webpack/common";

const cl = classNameFactory("vc-photo-");

export interface Photo {
    /** Full size */
    url: string;
    /** What is already loaded in the chat */
    thumb: string;
    alt: string;
}

const MAX_ZOOM = 8;
/** How far one click zooms in */
const CLICK_ZOOM = 2.5;
const logger = new Logger("PhotoViewer");

const fileName = (url: string) => decodeURIComponent(new URL(url).pathname.split("/").pop() || "image.png");

async function download(url: string) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
}

/** Asks where to save it, like Discord does */
export async function savePhoto(url: string) {
    try {
        const data = await download(url), name = fileName(url);
        const native = (window as any).DiscordNative?.fileManager;
        if (native?.saveWithDialog) await native.saveWithDialog(data, name);
        else saveFile(new File([data], name));
    } catch (e) {
        logger.error("Failed to save", e);
        showToast({ text: "The picture couldn't be saved", variant: "critical" } as any);
    }
}

/** The clipboard only takes PNG pictures, so others are drawn into one first */
export async function copyPhoto(url: string) {
    try {
        const bitmap = await createImageBitmap(new Blob([await download(url)]));
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        canvas.getContext("2d")!.drawImage(bitmap, 0, 0);
        bitmap.close();
        await navigator.clipboard.write([new ClipboardItem({ "image/png": await canvas.convertToBlob({ type: "image/png" }) })]);
        showToast({ text: "Picture copied", variant: "success" } as any);
    } catch (e) {
        logger.error("Failed to copy", e);
        showToast({ text: "The picture couldn't be copied", variant: "critical" } as any);
    }
}
const SWIPE = 90;

const Icon = ({ d }: { d: string; }) => (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={d} /></svg>
);

export function Viewer({ photos, start, onClose }: { photos: Photo[]; start: number; onClose(): void; }) {
    const [index, setIndex] = useState(start);
    const [loaded, setLoaded] = useState(false);
    const [zoomed, setZoomed] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const image = useRef<HTMLImageElement>(null);
    const view = useRef({ scale: 1, x: 0, y: 0 });
    const drag = useRef<{ x: number; y: number; startX: number; startY: number; moved: boolean; onPicture: boolean; } | null>(null);
    const wheel = useRef({ x: 0, time: 0 });
    const [menu, setMenu] = useState<{ x: number; y: number; } | null>(null);
    const photo = photos[index];

    // Moving is done directly on the element, so dragging doesn't have to wait for React
    function apply(smooth = false) {
        const { scale, x, y } = view.current;
        if (!image.current) return;
        image.current.style.transition = smooth ? "transform 0.32s cubic-bezier(0.25, 1, 0.4, 1)" : "none";
        image.current.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
        setZoomed(scale > 1);
    }

    function clamp() {
        const v = view.current, img = image.current, box = root.current;
        if (!img || !box) return;
        const limit = (size: number, space: number) => Math.max(0, (size * v.scale - space) / 2 + 40);
        const maxX = v.scale > 1 ? limit(img.offsetWidth, box.clientWidth) : 0;
        const maxY = v.scale > 1 ? limit(img.offsetHeight, box.clientHeight) : 0;
        v.x = Math.min(maxX, Math.max(-maxX, v.x));
        v.y = Math.min(maxY, Math.max(-maxY, v.y));
    }

    /** Zooms so that the point under the cursor stays where it is */
    function zoomTo(scale: number, clientX: number, clientY: number, smooth: boolean) {
        const v = view.current, box = root.current!.getBoundingClientRect();
        const next = Math.min(MAX_ZOOM, Math.max(1, scale));
        const cx = clientX - box.left - box.width / 2, cy = clientY - box.top - box.height / 2;
        v.x = cx - (cx - v.x) * next / v.scale;
        v.y = cy - (cy - v.y) * next / v.scale;
        v.scale = next;
        clamp();
        apply(smooth);
    }

    function reset(smooth: boolean) {
        view.current = { scale: 1, x: 0, y: 0 };
        apply(smooth);
    }

    function go(by: number) {
        const next = index + by;
        if (next < 0 || next >= photos.length) return reset(true);
        setLoaded(false);
        setIndex(next);
    }

    useLayoutEffect(() => reset(false), [index]);

    useEffect(() => {
        const node = root.current!;
        node.focus();

        const onKeyDown = (e: KeyboardEvent) => {
            e.stopImmediatePropagation();
            const { key } = e;
            if (key === "Escape") menuOpen.current ? setMenu(null) : onClose();
            else if (key === "ArrowLeft") go(-1);
            else if (key === "ArrowRight") go(1);
            else if (key === "+" || key === "=") zoomTo(view.current.scale * 1.5, innerWidth / 2, innerHeight / 2, true);
            else if (key === "-") zoomTo(view.current.scale / 1.5, innerWidth / 2, innerHeight / 2, true);
            else if (key === "0") reset(true);
            else return;
            e.preventDefault();
        };
        const onWheel = (e: WheelEvent) => {
            e.preventDefault();
            // A sideways swipe on a touchpad
            if (view.current.scale === 1 && Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
                const now = Date.now();
                if (now - wheel.current.time < 450) return;
                wheel.current.x += e.deltaX;
                if (Math.abs(wheel.current.x) > 60) {
                    go(Math.sign(wheel.current.x));
                    wheel.current = { x: 0, time: now };
                }
                return;
            }
            zoomTo(view.current.scale * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)), e.clientX, e.clientY, false);
        };
        window.addEventListener("keydown", onKeyDown, true);
        node.addEventListener("wheel", onWheel, { passive: false });
        return () => {
            window.removeEventListener("keydown", onKeyDown, true);
            node.removeEventListener("wheel", onWheel);
        };
    }, [index]);

    const menuOpen = useRef(false);
    menuOpen.current = !!menu;
    /** The picture itself, or the preview that shows while it loads */
    const isPicture = (target: EventTarget) => target instanceof HTMLImageElement && target.classList.contains(cl("image"));

    function onPointerDown(e: React.PointerEvent) {
        if (menu && !(e.target as HTMLElement).closest(`.${cl("menu")}`)) {
            setMenu(null);
            return;
        }
        if (e.button !== 0 || (e.target as HTMLElement).closest("button, a")) return;
        // Where it started counts: once the pointer is captured, every event seems to be on the background
        drag.current = { x: e.clientX, y: e.clientY, startX: view.current.x, startY: view.current.y, moved: false, onPicture: isPicture(e.target) };
        (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    }

    function onPointerMove(e: React.PointerEvent) {
        const d = drag.current;
        if (!d) return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (Math.hypot(dx, dy) > 4) d.moved = true;
        view.current.x = d.startX + dx;
        view.current.y = view.current.scale > 1 ? d.startY + dy : 0;
        if (view.current.scale > 1) clamp();
        apply();
    }

    function onPointerUp(e: React.PointerEvent) {
        const d = drag.current;
        drag.current = null;
        if (!d) return;
        if (!d.moved) {
            // A click on the picture zooms in where it was clicked, and out again
            if (d.onPicture) zoomTo(view.current.scale > 1 ? 1 : CLICK_ZOOM, e.clientX, e.clientY, true);
            else onClose();
            return;
        }
        if (view.current.scale > 1) return;
        const dx = e.clientX - d.x;
        if (Math.abs(dx) > SWIPE) go(dx > 0 ? -1 : 1);
        else reset(true);
    }

    return (
        <div
            ref={root}
            className="vc-photo"
            role="dialog"
            aria-modal
            aria-label="Photo"
            tabIndex={-1}
            data-zoomed={zoomed}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={() => drag.current = null}
            onContextMenu={e => {
                e.preventDefault();
                if (isPicture(e.target)) setMenu({ x: Math.min(e.clientX, innerWidth - 220), y: Math.min(e.clientY, innerHeight - 190) });
            }}
        >
            {!loaded && <img key={"t" + photo.url} className={cl("image", "thumb")} src={photo.thumb} alt="" draggable={false} />}
            <img
                key={photo.url}
                ref={image}
                className={cl("image")}
                src={photo.url}
                alt={photo.alt}
                draggable={false}
                data-loaded={loaded}
                onLoad={() => setLoaded(true)}
                onError={e => e.currentTarget.src !== photo.thumb && (e.currentTarget.src = photo.thumb)}
            />

            <div className={cl("bar")}>
                {photos.length > 1 && <span className={cl("count")}>{index + 1} of {photos.length}</span>}
                <button type="button" aria-label="Save" title="Save" onClick={() => savePhoto(photo.url)}><Icon d="M12 4v11M7 10l5 5 5-5M5 20h14" /></button>
                <button type="button" aria-label="Copy link" title="Copy link" onClick={() => copyWithToast(photo.url, "Link copied")}><Icon d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700l-1.500 1.500M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700l1.500-1.500" /></button>
                <button type="button" aria-label="Open in browser" title="Open in browser" onClick={() => VencordNative.native.openExternal(photo.url)}><Icon d="M14 4h6v6M20 4l-8 8M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4" /></button>
                <button type="button" aria-label="Close" title="Close" onClick={onClose}><Icon d="M6 6l12 12M18 6L6 18" /></button>
            </div>

            {menu && (
                <div className={cl("menu")} role="menu" style={{ left: menu.x, top: menu.y }}>
                    {([["Save picture", () => savePhoto(photo.url)], ["Copy picture", () => copyPhoto(photo.url)], ["Copy link", () => copyWithToast(photo.url, "Link copied")], ["Open in browser", () => VencordNative.native.openExternal(photo.url)]] as const).map(([label, run]) => (
                        <button key={label} type="button" role="menuitem" onClick={() => {
                            setMenu(null);
                            run();
                        }}>{label}</button>
                    ))}
                </div>
            )}

            {index > 0 && <button type="button" className={cl("side", "left")} aria-label="Previous" onClick={() => go(-1)}><Icon d="M15 5l-7 7 7 7" /></button>}
            {index < photos.length - 1 && <button type="button" className={cl("side", "right")} aria-label="Next" onClick={() => go(1)}><Icon d="M9 5l7 7-7 7" /></button>}

            {photos.length > 1 && !zoomed && (
                <div className={cl("strip")}>
                    {photos.map((p, i) => (
                        <button
                            key={p.url}
                            type="button"
                            aria-label={`Photo ${i + 1}`}
                            aria-current={i === index}
                            onClick={() => {
                                if (i === index) return;
                                setLoaded(false);
                                setIndex(i);
                            }}
                        >
                            <img src={p.thumb} alt="" draggable={false} />
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
