/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { openSheet, SheetButton } from "@components/GlassSheet";
import { copyWithToast, insertTextIntoChatInputBox } from "@utils/discord";
import { SelectedChannelStore, useEffect, useRef, UserStore, useState } from "@webpack/common";

import { getName } from "../../voiceIsland/parts";
import { COLORS } from "../avatar/options";
import { getAvatar, getDefault, getMine, settings } from "../avatar/store";
import { pasteCode } from "../paste";
import { isUnlocked, LOCKED_ITEMS, recordStat } from "../unlocks";
import { drawItem, drawRoom, getPosition, Guest, itemAt, ROOM_H, ROOM_W, toGrid } from "./drawRoom";
import { clampGrid, decodeRoom, DEFAULT_ROOM, encodeRoom, FLOORS, ITEMS, Kind, LIGHTS, MAX_ITEMS, Placed, Room } from "./room";

export const getMyRoom = (): Room => decodeRoom(settings.store.room) ?? DEFAULT_ROOM;
export const getRoomOf = (id: string): Room | null => Object.hasOwn(settings.store.rooms, id) ? decodeRoom(settings.store.rooms[id]) : null;

/** A canvas that keeps moving as long as it can be seen. Guests that walk are asked for before every picture */
export function RoomView({ room, guests, selected = -1, ...props }: { room: Room; guests: Guest[] | (() => Guest[]); selected?: number; } & React.CanvasHTMLAttributes<HTMLCanvasElement>) {
    const ref = useRef<HTMLCanvasElement>(null);
    const current = useRef({ room, guests, selected });
    current.current = { room, guests, selected };
    useEffect(() => {
        const ctx = ref.current?.getContext("2d");
        if (!ctx) return;
        const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
        let id = 0, last = 0;
        const loop = (now: number) => {
            if (now - last > 24) {
                last = now;
                ctx.setTransform(2, 0, 0, 2, 0, 0);
                const { guests: g } = current.current;
                drawRoom(ctx, current.current.room, still ? 1 : now / 1000, typeof g === "function" ? g() : g, current.current.selected);
            }
            id = requestAnimationFrame(loop);
        };
        id = requestAnimationFrame(loop);
        return () => cancelAnimationFrame(id);
    }, []);
    return <canvas ref={ref} className="vc-room" width={ROOM_W * 2} height={ROOM_H * 2} {...props} />;
}

function Thumb({ type, color, locked, label, onPick }: { type: number; color: number; locked: string | null; label: string; onPick(): void; }) {
    const ref = useRef<HTMLCanvasElement>(null);
    useEffect(() => {
        if (ref.current) drawItem(ref.current, type, color);
    }, [type, color]);
    return (
        <button type="button" aria-label={locked ? `${label}, locked: ${locked}` : label} title={locked ?? label} disabled={!!locked} onClick={onPick}>
            <canvas ref={ref} width={120} height={120} aria-hidden />
            {locked && <span className="vc-lock">🔒</span>}
        </button>
    );
}

const TABS: [label: string, kinds: Kind[]][] = [["Furniture", ["floor"]], ["Wall", ["wall"]], ["Rugs and lights", ["rug", "ceiling"]], ["Room", []]];

function Swatches({ label, value, onPick }: { label: string; value: number; onPick(i: number): void; }) {
    return (
        <div className="vc-ava-colors" role="radiogroup" aria-label={label}>
            {COLORS.map((c, i) => <button key={c} type="button" role="radio" aria-checked={value === i} aria-label={`${label} ${i + 1}`} style={{ background: c }} onClick={() => onPick(i)} />)}
        </div>
    );
}

function Editor({ close }: { close(): void; }) {
    const [room, setRoom] = useState<Room>(getMyRoom);
    const [selected, setSelected] = useState(-1);
    const [tab, setTab] = useState(0);
    const drag = useRef<{ dx: number; dy: number; } | null>(null);
    const item: Placed | undefined = room.items[selected];
    const me = UserStore.getCurrentUser()?.id ?? "0";
    const guests: Guest[] = [{ avatar: getMine() ?? getDefault(me), x: ROOM_W / 2, y: 408 }];

    const change = (c: Partial<Placed>) => setRoom(r => ({ ...r, items: r.items.map((it, i) => i === selected ? { ...it, ...c } : it) }));
    const toRoom = (e: React.PointerEvent) => {
        const b = e.currentTarget.getBoundingClientRect();
        return { x: (e.clientX - b.left) / b.width * ROOM_W, y: (e.clientY - b.top) / b.height * ROOM_H };
    };
    const save = () => settings.store.room = encodeRoom(room);

    function add(type: number) {
        if (room.items.length >= MAX_ITEMS) return;
        setRoom({ ...room, items: [...room.items, { type, x: 10 + room.items.length * 5 % 17, y: 14, color: [16, 13, 11, 4, 8][room.items.length % 5], flip: false }] });
        setSelected(room.items.length);
    }

    return (
        <div className="vc-room-edit">
            <RoomView
                room={room}
                guests={guests}
                selected={selected}
                tabIndex={0}
                role="application"
                aria-label={item ? `${ITEMS[item.type].label}. Arrow keys move it, Delete removes it` : "Your room"}
                onPointerDown={e => {
                    const p = toRoom(e), i = itemAt(room, p.x, p.y);
                    setSelected(i);
                    if (i < 0) return;
                    const at = getPosition(room.items[i]);
                    drag.current = { dx: p.x - at.x, dy: p.y - at.y };
                    e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={e => {
                    if (!drag.current || !item) return;
                    const p = toRoom(e), g = toGrid(ITEMS[item.type].kind, p.x - drag.current.dx, p.y - drag.current.dy);
                    change({ x: clampGrid(g.x), y: clampGrid(g.y) });
                }}
                onPointerUp={() => drag.current = null}
                onKeyDown={e => {
                    if (!item) return;
                    const move = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key];
                    if (move) change({ x: clampGrid(item.x + move[0]), y: clampGrid(item.y + move[1]) });
                    else if (e.key === "Delete" || e.key === "Backspace") {
                        setRoom({ ...room, items: room.items.filter((_, i) => i !== selected) });
                        setSelected(-1);
                    } else return;
                    e.preventDefault();
                }}
            />
            <div className="vc-room-side">
                {item
                    ? (
                        <>
                            <div className="vc-sheet-row">
                                <b style={{ flex: 1 }}>{ITEMS[item.type].label}</b>
                                <SheetButton className="vc-sheet-button vc-sheet-small" onClick={() => change({ flip: !item.flip })}>Flip</SheetButton>
                                <SheetButton className="vc-sheet-button vc-sheet-small" onClick={() => {
                                    setRoom({ ...room, items: room.items.filter((_, i) => i !== selected) });
                                    setSelected(-1);
                                }}>Remove</SheetButton>
                                <SheetButton className="vc-sheet-button vc-sheet-small" onClick={() => setSelected(-1)}>Done</SheetButton>
                            </div>
                            <Swatches label="Color" value={item.color} onPick={color => change({ color })} />
                            <p>Drag it to where you want it.</p>
                        </>
                    )
                    : (
                        <>
                            <div className="vc-ava-tabs" role="tablist">
                                {TABS.map(([label], i) => <button key={label} type="button" role="tab" aria-selected={tab === i} onClick={() => setTab(i)}>{label}</button>)}
                            </div>
                            {tab < 3 && (
                                <div className="vc-room-items">
                                    {ITEMS.map((it, type) => TABS[tab][1].includes(it.kind) && (
                                        <Thumb key={it.id} type={type} color={16} label={it.label} locked={isUnlocked(LOCKED_ITEMS[it.id]) ? null : LOCKED_ITEMS[it.id]!.how} onPick={() => add(type)} />
                                    ))}
                                </div>
                            )}
                            {tab === 3 && (
                                <>
                                    <b>Wall</b>
                                    <Swatches label="Wall" value={room.wall} onPick={wall => setRoom({ ...room, wall })} />
                                    <b>Floor</b>
                                    <div className="vc-focus-chips">{FLOORS.map((f, i) => <button key={f} type="button" aria-pressed={room.floor === i} onClick={() => setRoom({ ...room, floor: i })}>{f}</button>)}</div>
                                    <b>Light</b>
                                    <div className="vc-focus-chips">{LIGHTS.map((f, i) => <button key={f} type="button" aria-pressed={room.light === i} onClick={() => setRoom({ ...room, light: i })}>{f}</button>)}</div>
                                </>
                            )}
                            <p>{room.items.length} of {MAX_ITEMS} things</p>
                        </>
                    )}
            </div>
            <div className="vc-sheet-row vc-sheet-end">
                <SheetButton onClick={() => pasteCode(text => {
                    const pasted = decodeRoom(text);
                    if (pasted) {
                        setRoom(pasted);
                        setSelected(-1);
                    }
                    return !!pasted;
                })}>Paste code</SheetButton>
                <SheetButton onClick={() => {
                    save();
                    copyWithToast(encodeRoom(room), "Code copied");
                }}>Copy code</SheetButton>
                {SelectedChannelStore.getChannelId() && <SheetButton onClick={() => {
                    save();
                    close();
                    setTimeout(() => insertTextIntoChatInputBox(`My room: ${encodeRoom(room)} `), 60);
                }}>Put in chat box</SheetButton>}
                <SheetButton primary onClick={() => {
                    save();
                    close();
                }}>Save</SheetButton>
            </div>
        </div>
    );
}

export const openMyRoom = () => openSheet("Your room", "Friends can visit it once they have its code", close => <Editor close={close} />, undefined, "vc-room-sheet");

function Visit({ id, room }: { id: string; room: Room; }) {
    const [waved, setWaved] = useState(false);
    const me = UserStore.getCurrentUser()?.id ?? "0";
    useEffect(() => recordStat("visits"), []);
    const guests: Guest[] = [
        { avatar: getAvatar(id, false) ?? getDefault(id), x: ROOM_W * 0.42, y: 396, name: getName(id), pose: { waving: waved, mood: "happy", facing: 1 } },
        { avatar: getMine() ?? getDefault(me), x: ROOM_W * 0.6, y: 418, name: "You", pose: { facing: -1, waving: waved } }
    ];
    return (
        <>
            <RoomView room={room} guests={guests} role="img" aria-label={`The room of ${getName(id)}`} />
            <div className="vc-sheet-row vc-sheet-end">
                <SheetButton onClick={() => {
                    setWaved(true);
                    setTimeout(() => setWaved(false), 2500);
                }}>Wave</SheetButton>
                <SheetButton primary onClick={openMyRoom}>My room</SheetButton>
            </div>
        </>
    );
}

export function openRoomOf(id: string, room = getRoomOf(id)) {
    if (room) openSheet(`${getName(id)}'s room`, undefined, () => <Visit id={id} room={room} />, undefined, "vc-room-sheet");
}
