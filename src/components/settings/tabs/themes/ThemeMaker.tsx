/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { isColor } from "@api/GlassThemes/css";
import { paletteFromColor } from "@api/GlassThemes/palette";
import { CUSTOM, getGlows, getPreset, parseCustom } from "@api/GlassThemes/presets";
import { Settings } from "@api/Settings";
import { Button } from "@components/Button";
import { Flex } from "@components/Flex";
import { Heading } from "@components/Heading";
import { Margins } from "@components/margins";
import { Paragraph } from "@components/Paragraph";
import { TextInput, useEffect, useRef, useState } from "@webpack/common";

const SLOTS = ["Accent", "Glow 1", "Glow 2", "Glow 3", "Dark background", "Light background"];

interface Hsv {
    h: number;
    s: number;
    v: number;
}

const clamp = (n: number, min = 0, max = 1) => Math.min(max, Math.max(min, Number.isFinite(n) ? n : min));

export function hexToHsv(hex: string): Hsv {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
    const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h * 60, s: max ? d / max : 0, v: max };
}

export function hsvToHex({ h, s, v }: Hsv) {
    const f = (n: number) => {
        const k = (n + h / 60) % 6;
        return Math.round(clamp(v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, "0");
    };
    return `#${f(5)}${f(3)}${f(1)}`;
}

/** Saturation and brightness in a square, the hue in a bar under it */
export function ColorPicker({ value, onChange }: { value: string; onChange(hex: string): void; }) {
    const [hsv, setHsv] = useState(() => hexToHsv(value));
    const [text, setText] = useState(value);
    // A grey has no hue of its own, so the one picked last is kept
    useEffect(() => {
        if (hsvToHex(hsv) === value.toLowerCase()) return;
        const next = hexToHsv(value);
        setHsv(next.s && next.v ? next : { ...next, h: hsv.h });
        setText(value);
    }, [value]);

    const set = (next: Hsv) => {
        const fixed = { h: clamp(next.h, 0, 359.9), s: clamp(next.s), v: clamp(next.v) };
        setHsv(fixed);
        const hex = hsvToHex(fixed);
        setText(hex);
        onChange(hex);
    };
    const drag = (move: (x: number, y: number) => void) => (e: React.PointerEvent<HTMLDivElement>) => {
        const el = e.currentTarget;
        el.setPointerCapture(e.pointerId);
        const at = (ev: { clientX: number; clientY: number; }) => {
            const b = el.getBoundingClientRect();
            move((ev.clientX - b.left) / b.width, (ev.clientY - b.top) / b.height);
        };
        at(e);
        el.onpointermove = ev => at(ev);
        el.onpointerup = el.onpointercancel = () => el.onpointermove = null;
    };
    const keys = (step: (dx: number, dy: number) => void) => (e: React.KeyboardEvent) => {
        const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
        if (!d) return;
        e.preventDefault();
        step(d[0] * (e.shiftKey ? 10 : 1), d[1] * (e.shiftKey ? 10 : 1));
    };
    const pure = hsvToHex({ h: hsv.h, s: 1, v: 1 });

    return (
        <div className="vc-maker-picker">
            <div
                className="vc-maker-square"
                style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, ${pure})` }}
                role="slider"
                tabIndex={0}
                aria-label="Saturation and brightness"
                aria-valuetext={`${Math.round(hsv.s * 100)}% saturation, ${Math.round(hsv.v * 100)}% brightness`}
                onPointerDown={drag((x, y) => set({ ...hsv, s: x, v: 1 - y }))}
                onKeyDown={keys((dx, dy) => set({ ...hsv, s: hsv.s + dx / 100, v: hsv.v - dy / 100 }))}
            >
                <i style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%`, background: value }} />
            </div>
            <div
                className="vc-maker-hue"
                role="slider"
                tabIndex={0}
                aria-label="Hue"
                aria-valuemin={0}
                aria-valuemax={360}
                aria-valuenow={Math.round(hsv.h)}
                onPointerDown={drag(x => set({ ...hsv, h: x * 360 }))}
                onKeyDown={keys(dx => set({ ...hsv, h: (hsv.h + dx * 2 + 360) % 360 }))}
            >
                <i style={{ left: `${hsv.h / 360 * 100}%`, background: pure }} />
            </div>
            <TextInput
                value={text}
                placeholder="#7c5cff"
                error={isColor(text) ? undefined : "Use a 6 digit hex code like #7c5cff"}
                onChange={(v: string) => {
                    setText(v);
                    if (isColor(v)) {
                        setHsv(hexToHsv(v));
                        onChange(v.toLowerCase());
                    }
                }}
            />
        </div>
    );
}

/** The colors of what is shown now, to start from */
function getStart() {
    const { preset, custom } = Settings.glassTheme;
    if (parseCustom(custom)) return custom.split(",");
    const p = getPreset(preset);
    return [p.accent, ...p.glows, p.dark, p.light];
}

export function ThemeMaker({ onClose }: { onClose(): void; }) {
    const [colors, setColors] = useState(getStart);
    const [slot, setSlot] = useState(0);
    const pending = useRef<ReturnType<typeof setTimeout>>(undefined);

    // Dragging changes colors many times a second. Saving once it settles is enough
    const apply = (next: string[]) => {
        setColors(next);
        clearTimeout(pending.current);
        pending.current = setTimeout(() => {
            Object.assign(Settings.glassTheme, { custom: next.join(","), preset: CUSTOM, customAccent: "", enabled: true });
        }, 120);
    };
    useEffect(() => {
        apply(colors);
        return () => clearTimeout(pending.current);
    }, []);

    const preview = parseCustom(colors.join(","))!;
    return (
        <section className="vc-maker">
            <Heading>Your own theme</Heading>
            <Paragraph className={Margins.bottom8}>Pick a color, then change it. Discord changes along with it.</Paragraph>
            <div className="vc-maker-preview" style={{ background: `${getGlows(preview)}, ${preview.dark}` }}>
                <span style={{ background: preview.accent }} />
                <b>My theme</b>
            </div>
            <div className="vc-maker-slots" role="radiogroup" aria-label="Colors">
                {SLOTS.map((label, i) => (
                    <button key={label} type="button" role="radio" aria-checked={slot === i} onClick={() => setSlot(i)}>
                        <i style={{ background: colors[i] }} />
                        {label}
                    </button>
                ))}
            </div>
            <ColorPicker key={slot} value={colors[slot]} onChange={hex => apply(colors.map((c, i) => i === slot ? hex : c))} />
            <Flex gap="8px" className={Margins.top8}>
                <Button size="small" variant="secondary" onClick={() => apply(paletteFromColor(colors[slot]).split(","))}>Match everything to this color</Button>
                <Button size="small" onClick={onClose}>Done</Button>
            </Flex>
        </section>
    );
}
