/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useEffect, useLayoutEffect, useRef, useState } from "@webpack/common";

import { crop, Point, Rect, render, Shape, Tool, toRect } from "./draw";

const COLORS = ["#ff3b30", "#ff9f0a", "#ffd60a", "#30d158", "#0a84ff", "#bf5af2", "#ffffff", "#000000"];
const COLOR_NAMES = ["Red", "Orange", "Yellow", "Green", "Blue", "Purple", "White", "Black"];
const SIZES = [0.6, 1, 1.8];
const TOOLS: [Tool, string, string][] = [
    ["pen", "Pen", "M4 20l1-4L16 5l3 3L8 19zM14 7l3 3"],
    ["marker", "Highlighter", "M9 14l6-9 4 3-6 9zM9 14l-1 5 5-2M4 21h9"],
    ["arrow", "Arrow", "M5 19L19 5M10 5h9v9"],
    ["box", "Box", "M5 6h14v12H5z"],
    ["text", "Text", "M5 6h14M12 6v13M9 19h6"],
    ["blur", "Hide", "M4 4h5v5H4zM15 4h5v5h-5zM9.5 9.5h5v5h-5zM4 15h5v5H4zM15 15h5v5h-5z"],
    ["crop", "Crop", "M7 2v15h15M2 7h15v15"]
];

interface State {
    image: HTMLCanvasElement;
    shapes: Shape[];
}

const Icon = ({ path }: { path: string; }) => (
    <svg viewBox="0 0 24 24" width={20} height={20} fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={path} /></svg>
);

export function Editor({ image, onDone, onCancel }: { image: HTMLCanvasElement; onDone(canvas: HTMLCanvasElement): void; onCancel(): void; }) {
    const canvas = useRef<HTMLCanvasElement>(null);
    const [state, setState] = useState<State>({ image, shapes: [] });
    const [past, setPast] = useState<State[]>([]);
    const [tool, setTool] = useState<Tool>("pen");
    const [color, setColor] = useState(COLORS[0]);
    const [size, setSize] = useState(1);
    const [draft, setDraft] = useState<Point[] | null>(null);
    const [typing, setTyping] = useState<{ point: Point; text: string; } | null>(null);

    const scale = Math.max(2, Math.min(state.image.width, state.image.height) / 160);
    const width = scale * SIZES[size];

    const toShape = (points: Point[]): Shape | null => tool === "crop" || tool === "text" ? null : { tool, color, size: width, points };

    useLayoutEffect(() => {
        if (!canvas.current) return;
        const shape = draft && toShape(draft);
        render(canvas.current, state.image, shape ? [...state.shapes, shape] : state.shapes);
    }, [state, draft, typing]);

    function commit(next: State) {
        setPast(p => [...p, state].slice(-60));
        setState(next);
    }

    function undo() {
        setTyping(null);
        setPast(p => {
            if (p.length) setState(p.at(-1)!);
            return p.slice(0, -1);
        });
    }

    function finishText() {
        if (typing?.text.trim()) commit({ ...state, shapes: [...state.shapes, { tool: "text", color, size: width, points: [typing.point], text: typing.text }] });
        setTyping(null);
    }

    function toPoint(e: React.PointerEvent): Point {
        const box = canvas.current!.getBoundingClientRect();
        return { x: (e.clientX - box.left) / box.width * state.image.width, y: (e.clientY - box.top) / box.height * state.image.height };
    }

    function onDown(e: React.PointerEvent) {
        if (e.button !== 0) return;
        if (typing) return finishText();
        const point = toPoint(e);
        if (tool === "text") {
            e.preventDefault();
            return setTyping({ point, text: "" });
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        setDraft([point]);
    }

    function onMove(e: React.PointerEvent) {
        if (!draft) return;
        const point = toPoint(e);
        setDraft(tool === "pen" || tool === "marker" ? [...draft, point] : [draft[0], point]);
    }

    function onUp() {
        if (!draft) return;
        const [a] = draft, b = draft.at(-1)!;
        setDraft(null);
        if (tool === "crop") {
            const flat = document.createElement("canvas");
            render(flat, state.image, state.shapes);
            const cut = crop(flat, toRect(a, b));
            if (cut) commit({ image: cut, shapes: [] });
            return;
        }
        // A click isn't an arrow or a box
        if (tool !== "pen" && tool !== "marker" && Math.hypot(a.x - b.x, a.y - b.y) < scale * 3) return;
        const shape = toShape(draft);
        if (shape) commit({ ...state, shapes: [...state.shapes, shape] });
    }

    function done() {
        const shapes = typing?.text.trim() ? [...state.shapes, { tool: "text" as const, color, size: width, points: [typing.point], text: typing.text }] : state.shapes;
        const flat = document.createElement("canvas");
        render(flat, state.image, shapes);
        onDone(flat);
    }

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            e.stopImmediatePropagation();
            if (e.key === "Escape") {
                e.preventDefault();
                if (typing) setTyping(null);
                else onCancel();
            } else if (e.ctrlKey && e.code === "KeyZ") {
                e.preventDefault();
                undo();
            }
        };
        window.addEventListener("keydown", onKeyDown, true);
        return () => window.removeEventListener("keydown", onKeyDown, true);
    });

    const percent = (p: Point) => ({ left: `${p.x / state.image.width * 100}%`, top: `${p.y / state.image.height * 100}%` });
    const selection: Rect | null = draft && tool === "crop" ? toRect(draft[0], draft.at(-1)!) : null;

    return (
        <div className="vc-mark" role="dialog" aria-modal aria-label="Mark up picture">
            <header>
                <button type="button" onClick={onCancel}>Cancel</button>
                <button type="button" disabled={!past.length} onClick={undo}>Undo</button>
                <button type="button" className="vc-mark-done" onClick={done}>Done</button>
            </header>
            <div className="vc-mark-stage">
                <div className="vc-mark-frame" style={{ aspectRatio: `${state.image.width} / ${state.image.height}`, "--ratio": state.image.width / state.image.height } as React.CSSProperties}>
                    <canvas ref={canvas} data-tool={tool} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDraft(null)} />
                    {selection && <span className="vc-mark-crop" style={{ ...percent(selection), width: `${selection.width / state.image.width * 100}%`, height: `${selection.height / state.image.height * 100}%` }} />}
                    {typing && (
                        <textarea
                            autoFocus
                            aria-label="Text"
                            rows={1}
                            maxLength={300}
                            style={{ ...percent(typing.point), color }}
                            value={typing.text}
                            onChange={e => setTyping({ ...typing, text: e.currentTarget.value })}
                        />
                    )}
                </div>
            </div>
            <footer>
                <div role="group" aria-label="Tools">
                    {TOOLS.map(([id, label, path]) => (
                        <button key={id} type="button" aria-label={label} title={label} aria-pressed={tool === id} onClick={() => {
                            finishText();
                            setTool(id);
                        }}><Icon path={path} /></button>
                    ))}
                </div>
                {tool !== "crop" && tool !== "blur" && (
                    <>
                        <div role="group" aria-label="Colors">
                            {COLORS.map((c, i) => <button key={c} type="button" className="vc-mark-color" aria-label={COLOR_NAMES[i]} aria-pressed={color === c} style={{ background: c }} onClick={() => setColor(c)} />)}
                        </div>
                        <div role="group" aria-label="Size">
                            {SIZES.map((s, i) => <button key={s} type="button" aria-label={["Thin", "Medium", "Thick"][i]} aria-pressed={size === i} onClick={() => setSize(i)}><i style={{ width: 6 + i * 5, height: 6 + i * 5 }} /></button>)}
                        </div>
                    </>
                )}
            </footer>
        </div>
    );
}
