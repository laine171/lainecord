/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Avatar, COLORS, SKINS } from "./options";

type Ctx = CanvasRenderingContext2D;

export type Mood = "normal" | "happy" | "love" | "sad" | "sleepy" | "party";

export interface Pose {
    time: number;
    walking?: boolean;
    sitting?: boolean;
    sleeping?: boolean;
    dancing?: boolean;
    waving?: boolean;
    talking?: boolean;
    /** -1 left, 1 right */
    facing?: number;
    mood?: Mood;
}

const shade = (hex: string, amount: number) => {
    const to = amount < 0 ? 0 : 255, p = Math.abs(amount);
    return "#" + [1, 3, 5].map(i => {
        const v = parseInt(hex.slice(i, i + 2), 16);
        return Math.round(v * (1 - p) + to * p).toString(16).padStart(2, "0");
    }).join("");
};

function oval(ctx: Ctx, x: number, y: number, rx: number, ry: number, color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
}

function box(ctx: Ctx, x: number, y: number, w: number, h: number, r: number | number[], color: string) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
}

function line(ctx: Ctx, color: string, width: number, path: () => void) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = ctx.lineJoin = "round";
    ctx.beginPath();
    path();
    ctx.stroke();
}

function shape(ctx: Ctx, color: string, path: () => void) {
    ctx.fillStyle = color;
    ctx.beginPath();
    path();
    ctx.closePath();
    ctx.fill();
}

// Everything is drawn around the head at 0, HEAD, and stands on 0, 0
const HEAD = -60;
const R = 23;

function hairBack(ctx: Ctx, style: number, color: string, sway: number) {
    const dark = shade(color, -0.18);
    if (style === 3) box(ctx, -26, HEAD - 14, 52, 40, [20, 20, 14, 14], dark);
    else if (style === 4) box(ctx, -27, HEAD - 14, 54, 62, [22, 22, 16, 16], dark);
    else if (style === 5) {
        shape(ctx, dark, () => {
            ctx.moveTo(6, HEAD - 22);
            ctx.bezierCurveTo(44, HEAD - 30, 40 + sway, HEAD + 14, 26 + sway, HEAD + 34);
            ctx.bezierCurveTo(22 + sway, HEAD + 10, 24, HEAD - 2, 10, HEAD - 8);
        });
    } else if (style === 11) {
        for (const s of [-1, 1]) shape(ctx, dark, () => {
            ctx.moveTo(s * 18, HEAD - 14);
            ctx.bezierCurveTo(s * 46, HEAD - 16, s * 40 + sway, HEAD + 26, s * 30 + sway, HEAD + 38);
            ctx.bezierCurveTo(s * 22 + sway, HEAD + 22, s * 26, HEAD + 4, s * 16, HEAD - 2);
        });
    } else if (style === 6) {
        for (let i = 0; i < 9; i++) {
            const a = Math.PI * (0.92 + i / 8 * 1.16);
            oval(ctx, Math.cos(a) * 23, HEAD + Math.sin(a) * 22, 10, 10, dark);
        }
    }
}

function cap(ctx: Ctx, color: string, fringe: () => void, top = 92) {
    shape(ctx, color, () => {
        ctx.moveTo(-24.5, HEAD + 3);
        ctx.bezierCurveTo(-29, HEAD + 60 - top, 29, HEAD + 60 - top, 24.5, HEAD + 3);
        fringe();
    });
}

function hairFront(ctx: Ctx, style: number, color: string) {
    const light = shade(color, 0.14);
    switch (style) {
        case 1:
            return cap(ctx, color, () => {
                ctx.quadraticCurveTo(22, HEAD - 11, 10, HEAD - 12);
                ctx.quadraticCurveTo(-2, HEAD - 7, -14, HEAD - 11);
                ctx.quadraticCurveTo(-22, HEAD - 9, -24.5, HEAD + 3);
            });
        case 2:
            ctx.globalAlpha *= 0.85;
            cap(ctx, color, () => {
                ctx.quadraticCurveTo(20, HEAD - 13, 0, HEAD - 14);
                ctx.quadraticCurveTo(-20, HEAD - 13, -24.5, HEAD + 3);
            }, 88);
            ctx.globalAlpha /= 0.85;
            return;
        case 3:
            return cap(ctx, color, () => {
                ctx.lineTo(24, HEAD + 10);
                ctx.quadraticCurveTo(17, HEAD + 2, 17, HEAD - 6);
                ctx.quadraticCurveTo(0, HEAD - 4, -17, HEAD - 6);
                ctx.quadraticCurveTo(-17, HEAD + 2, -24, HEAD + 10);
            });
        case 4:
            return cap(ctx, color, () => {
                ctx.lineTo(25, HEAD + 16);
                ctx.quadraticCurveTo(17, HEAD + 4, 16, HEAD - 8);
                ctx.quadraticCurveTo(4, HEAD - 16, -2, HEAD - 17);
                ctx.quadraticCurveTo(-12, HEAD - 12, -17, HEAD - 4);
                ctx.quadraticCurveTo(-18, HEAD + 6, -25, HEAD + 16);
            });
        case 5:
        case 7:
        case 11:
            cap(ctx, color, () => {
                ctx.quadraticCurveTo(20, HEAD - 8, 8, HEAD - 15);
                ctx.quadraticCurveTo(-6, HEAD - 8, -18, HEAD - 8);
                ctx.quadraticCurveTo(-23, HEAD - 5, -24.5, HEAD + 3);
            });
            if (style === 7) {
                oval(ctx, 0, HEAD - 27, 11, 10, color);
                oval(ctx, -3, HEAD - 29, 4, 3, light);
            }
            return;
        case 6:
            for (let i = 0; i < 8; i++) {
                const a = Math.PI * (1.06 + i / 7 * 0.88);
                oval(ctx, Math.cos(a) * 19, HEAD - 2 + Math.sin(a) * 19, 9, 8.5, i % 2 ? color : light);
            }
            return;
        case 8:
            return shape(ctx, color, () => {
                ctx.moveTo(-6, HEAD - 14);
                ctx.bezierCurveTo(-15, HEAD - 30, -8, HEAD - 44, 0, HEAD - 40);
                ctx.bezierCurveTo(12, HEAD - 44, 14, HEAD - 28, 6, HEAD - 14);
            });
        case 9:
            return cap(ctx, color, () => {
                ctx.quadraticCurveTo(23, HEAD - 8, 18, HEAD - 13);
                ctx.bezierCurveTo(6, HEAD - 2, -14, HEAD - 6, -20, HEAD + 2);
                ctx.quadraticCurveTo(-23, HEAD, -24.5, HEAD + 6);
            }, 96);
        case 10:
            return shape(ctx, color, () => {
                ctx.moveTo(-25, HEAD + 2);
                const points = [[-30, -14], [-20, -13], [-21, -31], [-9, -23], [-2, -38], [7, -24], [20, -32], [19, -15], [30, -15], [25, 2]];
                for (const [x, y] of points) ctx.lineTo(x, HEAD + y);
                ctx.quadraticCurveTo(14, HEAD - 9, 5, HEAD - 12);
                ctx.lineTo(-3, HEAD - 6);
                ctx.lineTo(-11, HEAD - 12);
            });
    }
}

function eyes(ctx: Ctx, style: number, mood: Mood, time: number) {
    const ink = "#221f2b", y = HEAD + 3, x = 8.5;
    const arc = (cx: number, up: boolean) => line(ctx, ink, 2.6, () => ctx.arc(cx, y + (up ? 2 : -2), 4, up ? Math.PI * 1.1 : Math.PI * 0.1, up ? Math.PI * 1.9 : Math.PI * 0.9));
    if (mood === "love") {
        for (const s of [-1, 1]) heart(ctx, s * x, y, 5.5, "#ff375f");
        return;
    }
    if (mood === "sleepy") return [-1, 1].forEach(s => arc(s * x, false));
    if (mood === "happy" || mood === "party") return [-1, 1].forEach(s => arc(s * x, true));
    // Everybody blinks now and then
    if ((time + style) % 4.2 < 0.12) return [-1, 1].forEach(s => line(ctx, ink, 2.6, () => {
        ctx.moveTo(s * x - 4, y);
        ctx.lineTo(s * x + 4, y);
    }));

    for (const s of [-1, 1]) {
        const cx = s * x;
        if (style === 1) arc(cx, true);
        else if (style === 2) {
            oval(ctx, cx, y + 1, 4, 3.2, ink);
            line(ctx, ink, 2, () => {
                ctx.moveTo(cx - 5, y - 1.5);
                ctx.lineTo(cx + 5, y - 1.5);
            });
        } else if (style === 3 && s > 0) arc(cx, true);
        else if (style === 5) oval(ctx, cx, y, 2.6, 2.6, ink);
        else {
            oval(ctx, cx, y, 4.4, 5.4, ink);
            oval(ctx, cx + 1.4, y - 2, 1.7, 1.9, "#ffffff");
            if (style === 4) {
                oval(ctx, cx - 1.4, y + 2, 1, 1, "#ffffff");
                oval(ctx, cx, y + 3, 3, 1.6, "rgb(255 255 255 / 0.25)");
            }
            if (style === 6) line(ctx, ink, 1.8, () => {
                ctx.moveTo(cx + s * 3, y - 4);
                ctx.lineTo(cx + s * 7, y - 7);
            });
        }
    }
}

function mouth(ctx: Ctx, style: number, mood: Mood, talk: number) {
    const ink = "#3a2430", y = HEAD + 13;
    if (talk > 0) {
        const open = 1.6 + talk * 4.6;
        oval(ctx, 0, y, 5.6 - talk * 0.8, open, "#7a2436");
        if (open > 4) {
            ctx.save();
            ctx.beginPath();
            ctx.ellipse(0, y, 5, open, 0, 0, Math.PI * 2);
            ctx.clip();
            oval(ctx, 0, y + open * 0.75, 3.4, 2.6, "#ff8b9b");
            ctx.restore();
        }
        return;
    }
    if (mood === "sad") return line(ctx, ink, 2.4, () => ctx.arc(0, y + 5, 5, Math.PI * 1.2, Math.PI * 1.8));
    if (mood === "sleepy") return oval(ctx, 0, y + 1, 2.4, 2.8, ink);
    const open = mood === "happy" || mood === "party" || mood === "love" || style === 1;
    if (open) {
        shape(ctx, "#7a2436", () => ctx.arc(0, y - 2, 6.5, 0, Math.PI));
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, y - 2, 6.5, 0, Math.PI);
        ctx.clip();
        oval(ctx, 0, y + 4, 4, 3, "#ff8b9b");
        ctx.restore();
        return box(ctx, -5, y - 2, 10, 2, 1, "#ffffff");
    }
    if (style === 0) return line(ctx, ink, 2.4, () => ctx.arc(0, y - 4, 6, Math.PI * 0.2, Math.PI * 0.8));
    if (style === 2) return line(ctx, ink, 2.4, () => {
        ctx.moveTo(-4.5, y);
        ctx.lineTo(4.5, y);
    });
    if (style === 3) return oval(ctx, 0, y, 2.6, 2.4, ink);
    if (style === 4) {
        line(ctx, ink, 2.4, () => ctx.arc(0, y - 4, 6, Math.PI * 0.15, Math.PI * 0.85));
        return box(ctx, -2, y + 1, 6, 6, [0, 0, 3, 3], "#ff7a8f");
    }
    line(ctx, ink, 2.2, () => {
        ctx.arc(-3.5, y - 2, 3.5, 0, Math.PI * 0.9);
        ctx.moveTo(7, y - 2);
        ctx.arc(3.5, y - 2, 3.5, 0, Math.PI * 0.9);
    });
}

export function heart(ctx: Ctx, x: number, y: number, size: number, color: string) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size / 10, size / 10);
    shape(ctx, color, () => {
        ctx.moveTo(0, 9);
        ctx.bezierCurveTo(-16, -3, -8, -14, 0, -5);
        ctx.bezierCurveTo(8, -14, 16, -3, 0, 9);
    });
    ctx.restore();
}

function extras(ctx: Ctx, style: number, hairColor: string) {
    const y = HEAD + 9;
    if (style === 1) for (const s of [-1, 1]) oval(ctx, s * 14, y, 4.5, 2.8, "rgb(255 90 120 / 0.45)");
    else if (style === 2) for (const s of [-1, 1]) for (const [dx, dy] of [[11, -1], [14.5, 0.5], [12.5, 3]]) oval(ctx, s * dx, y + dy, 1, 1, "rgb(120 60 30 / 0.55)");
    else if (style === 3) shape(ctx, hairColor, () => {
        ctx.moveTo(-22.5, HEAD + 4);
        ctx.quadraticCurveTo(-21, HEAD + 30, 0, HEAD + 30);
        ctx.quadraticCurveTo(21, HEAD + 30, 22.5, HEAD + 4);
        ctx.quadraticCurveTo(14, HEAD + 12, 9, HEAD + 8);
        ctx.quadraticCurveTo(0, HEAD + 6, -9, HEAD + 8);
        ctx.quadraticCurveTo(-14, HEAD + 12, -22.5, HEAD + 4);
    });
    else if (style === 4) for (const s of [-1, 1]) oval(ctx, s * 4.5, HEAD + 9.5, 5.2, 2.2, hairColor);
    else if (style === 5) star(ctx, 14, y - 1, 4.5, "#ffd23d");
    else if (style === 6) {
        ctx.save();
        ctx.translate(-13, y);
        ctx.rotate(-0.5);
        box(ctx, -6, -2.2, 12, 4.4, 2.2, "#f0c9a0");
        ctx.restore();
    }
}

export function star(ctx: Ctx, x: number, y: number, size: number, color: string) {
    shape(ctx, color, () => {
        for (let i = 0; i < 10; i++) {
            const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? size * 0.45 : size;
            ctx.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
        }
    });
}

function glasses(ctx: Ctx, style: number) {
    if (!style) return;
    const y = HEAD + 3;
    if (style === 4) {
        for (const s of [-1, 1]) heart(ctx, s * 9, y, 8.5, "#ff4f86");
    } else if (style === 3) {
        for (const s of [-1, 1]) box(ctx, s * 9 - 7.5, y - 5, 15, 11, [3, 3, 6, 6], "#1b1a22");
    } else for (const s of [-1, 1]) line(ctx, "#2a2733", 2, () => {
        if (style === 1) ctx.arc(s * 9, y, 7.2, 0, Math.PI * 2);
        else ctx.roundRect(s * 9 - 7, y - 6, 14, 12, 2.5);
    });
    line(ctx, style === 4 ? "#ff4f86" : "#2a2733", 2, () => {
        ctx.moveTo(-2, y - 1);
        ctx.lineTo(2, y - 1);
    });
}

function hat(ctx: Ctx, style: number, color: string, time: number) {
    const dark = shade(color, -0.22), light = shade(color, 0.2);
    switch (style) {
        case 1:
            shape(ctx, color, () => {
                ctx.moveTo(-25, HEAD - 8);
                ctx.bezierCurveTo(-25, HEAD - 38, 25, HEAD - 38, 25, HEAD - 8);
            });
            return box(ctx, -4, HEAD - 11, 36, 7, 4, dark);
        case 2:
            shape(ctx, color, () => {
                ctx.moveTo(-25, HEAD - 6);
                ctx.bezierCurveTo(-26, HEAD - 42, 26, HEAD - 42, 25, HEAD - 6);
            });
            box(ctx, -27, HEAD - 14, 54, 11, 5, dark);
            return oval(ctx, 0, HEAD - 34, 7, 7, light);
        case 3:
            return shape(ctx, "#ffc93d", () => {
                ctx.moveTo(-17, HEAD - 16);
                for (const [x, y] of [[-19, -36], [-9, -26], [0, -40], [9, -26], [19, -36], [17, -16]]) ctx.lineTo(x, HEAD + y);
            });
        case 4:
            for (const s of [-1, 1]) {
                shape(ctx, color, () => {
                    ctx.moveTo(s * 23, HEAD - 8);
                    ctx.lineTo(s * 23, HEAD - 35);
                    ctx.lineTo(s * 5, HEAD - 20);
                });
                shape(ctx, "#ffb3c6", () => {
                    ctx.moveTo(s * 20, HEAD - 13);
                    ctx.lineTo(s * 20, HEAD - 28);
                    ctx.lineTo(s * 10, HEAD - 20);
                });
            }
            return;
        case 5:
            for (const s of [-1, 1]) {
                ctx.save();
                ctx.translate(s * 10, HEAD - 18);
                ctx.rotate(s * 0.22 + Math.sin(time * 2 + s) * 0.04);
                oval(ctx, 0, -18, 7, 20, color);
                oval(ctx, 0, -16, 3.6, 14, "#ffb3c6");
                ctx.restore();
            }
            return;
        case 6:
            line(ctx, dark, 5, () => ctx.arc(0, HEAD - 2, 26, Math.PI * 1.05, Math.PI * 1.95));
            for (const s of [-1, 1]) box(ctx, s * 25 - 6, HEAD - 9, 12, 20, 6, color);
            return;
        case 7:
            return line(ctx, "#ffe07a", 4, () => ctx.ellipse(0, HEAD - 35 + Math.sin(time * 2) * 1.5, 17, 5, 0, 0, Math.PI * 2));
        case 8:
            for (const s of [-1, 1]) shape(ctx, color, () => {
                ctx.moveTo(12, HEAD - 21);
                ctx.quadraticCurveTo(12 + s * 8, HEAD - 35, 12 + s * 17, HEAD - 27);
                ctx.quadraticCurveTo(12 + s * 18, HEAD - 14, 12, HEAD - 21);
            });
            return oval(ctx, 12, HEAD - 21, 4, 4, dark);
        case 9:
            for (const s of [-1, 1]) shape(ctx, color, () => {
                ctx.moveTo(s * 8, HEAD - 20);
                ctx.quadraticCurveTo(s * 12, HEAD - 34, s * 23, HEAD - 37);
                ctx.quadraticCurveTo(s * 22, HEAD - 22, s * 18, HEAD - 13);
            });
            return;
        case 10:
            shape(ctx, color, () => {
                ctx.moveTo(-15, HEAD - 17);
                ctx.lineTo(2, HEAD - 52);
                ctx.lineTo(17, HEAD - 17);
            });
            for (const [x, y] of [[-5, -24], [6, -28], [1, -38]]) oval(ctx, x, HEAD + y, 2.6, 2.6, light);
            return star(ctx, 2, HEAD - 53, 7, "#ffd23d");
        case 11:
            shape(ctx, "#ffc93d", () => {
                ctx.moveTo(-21, HEAD - 12);
                for (const [x, y] of [[-25, -38], [-13, -27], [0, -46], [13, -27], [25, -38], [21, -12]]) ctx.lineTo(x, HEAD + y);
            });
            box(ctx, -22, HEAD - 18, 44, 9, 4, "#e0a423");
            for (const [x, c] of [[-13, "#ff375f"], [0, "#2f8dff"], [13, "#30b65a"]] as const) oval(ctx, x, HEAD - 13.5, 3.2, 3.2, c);
            return;
        case 12:
            for (const [c, w, h] of [["#ff6a2b", 20, 46], ["#ffa52e", 14, 34], ["#ffe08a", 8, 22]] as const) shape(ctx, c, () => {
                const tip = Math.sin(time * 6 + w) * 4;
                ctx.moveTo(-w, HEAD - 14);
                ctx.quadraticCurveTo(-w - 2, HEAD - 12 - h * 0.6, tip, HEAD - 14 - h);
                ctx.quadraticCurveTo(w + 2, HEAD - 12 - h * 0.6, w, HEAD - 14);
            });
            return;
        case 13:
            for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
                ctx.save();
                ctx.translate(s * 22, HEAD - 8);
                ctx.rotate(s * (0.5 + i * 0.42 + Math.sin(time * 3) * 0.08));
                oval(ctx, s * 2, -17 + i * 2, 6, 18 - i * 3, i % 2 ? "#eef4ff" : "#ffffff");
                ctx.restore();
            }
    }
}

function body(ctx: Ctx, a: Avatar, skin: string, p: Pose, stride: number) {
    const color = COLORS[a.outfitColor], dark = shade(color, -0.2), pants = COLORS[a.pants];
    const low = p.sitting || p.sleeping;
    const armSwing = p.walking ? stride * 0.7 : p.dancing ? Math.sin(p.time * 8) * 7 : Math.sin(p.time * 2) * 0.8;

    // Legs
    if (low) {
        for (const s of [-1, 1]) {
            line(ctx, a.outfit === 3 ? skin : pants, 9, () => {
                ctx.moveTo(s * 5, -9);
                ctx.lineTo(s * 13, -4);
            });
            oval(ctx, s * 16, -3, 6, 4, "#2a2733");
        }
    } else for (const s of [-1, 1]) {
        line(ctx, a.outfit === 3 ? skin : pants, 9, () => {
            ctx.moveTo(s * 6, -18);
            ctx.lineTo(s * 6 + stride * s * 0.6, -6);
        });
        oval(ctx, s * 6.5 + stride * s * 0.7, -3.5, 7, 4.2, "#2a2733");
    }

    // The arm behind the body
    const sleeve = a.outfit === 0 || a.outfit === 3 || a.outfit === 6 ? skin : color;
    const arm = (s: number) => {
        const raised = p.waving && s > 0 || p.mood === "party";
        const handX = raised ? s * (24 + Math.sin(p.time * 9) * 5) : s * 19 + armSwing * s * 0.5;
        const handY = raised ? -54 : p.sitting ? -13 : -17;
        line(ctx, sleeve, 8, () => {
            ctx.moveTo(s * 12, -33);
            ctx.quadraticCurveTo(s * 20, -30, handX, handY);
        });
        if (sleeve === skin) line(ctx, color, 9, () => {
            ctx.moveTo(s * 11, -33);
            ctx.lineTo(s * 15, -30);
        });
        oval(ctx, handX, handY, 4.6, 4.6, skin);
    };
    arm(-1);
    arm(1);

    if (a.outfit === 3) shape(ctx, color, () => {
        ctx.moveTo(-11, -39);
        ctx.lineTo(11, -39);
        ctx.quadraticCurveTo(15, -22, 21, -12);
        ctx.quadraticCurveTo(0, -7, -21, -12);
        ctx.quadraticCurveTo(-15, -22, -11, -39);
    });
    else box(ctx, -14, -40, 28, 27, [11, 11, 7, 7], color);

    if (a.outfit === 1) {
        box(ctx, -9, -24, 18, 9, 4, dark);
        for (const s of [-1, 1]) line(ctx, "#ffffff", 1.6, () => {
            ctx.moveTo(s * 4, -37);
            ctx.lineTo(s * 4, -30);
        });
    } else if (a.outfit === 2) {
        box(ctx, -5, -39, 10, 26, 2, "#f4f2fa");
        for (const s of [-1, 1]) line(ctx, dark, 2, () => {
            ctx.moveTo(s * 5, -38);
            ctx.lineTo(s * 5, -14);
        });
    } else if (a.outfit === 4) {
        box(ctx, -14, -40, 28, 10, [11, 11, 0, 0], "#f4f2fa");
        for (const s of [-1, 1]) {
            box(ctx, s * 8 - 2, -40, 4, 12, 1, color);
            oval(ctx, s * 8, -29, 1.6, 1.6, "#ffd23d");
        }
    } else if (a.outfit === 5) {
        shape(ctx, "#ffffff", () => {
            ctx.moveTo(-7, -40);
            ctx.lineTo(7, -40);
            ctx.lineTo(0, -24);
        });
        shape(ctx, "#e5383b", () => {
            ctx.moveTo(-2.5, -38);
            ctx.lineTo(2.5, -38);
            ctx.lineTo(0, -25);
        });
    } else if (a.outfit === 6) for (let i = 0; i < 3; i++) box(ctx, -14, -36 + i * 8, 28, 3.4, 0, "rgb(255 255 255 / 0.75)");
}

export function drawPet(ctx: Ctx, kind: number, time: number) {
    const hop = Math.abs(Math.sin(time * 3)) * 2;
    ctx.save();
    ctx.translate(0, -hop);
    const face = (y: number, gap = 4) => {
        for (const s of [-1, 1]) oval(ctx, s * gap, y, 1.6, 1.9, "#221f2b");
    };
    if (kind === 1 || kind === 2 || kind === 3) {
        const color = ["#f2a65a", "#c58b5a", "#f4f0f6"][kind - 1], dark = shade(color, -0.2);
        if (kind === 1) line(ctx, dark, 3, () => {
            ctx.moveTo(9, -4);
            ctx.quadraticCurveTo(18, -6, 15 + Math.sin(time * 3) * 2, -16);
        });
        oval(ctx, 0, -6, 10, 7, color);
        if (kind === 3) for (const s of [-1, 1]) oval(ctx, s * 4, -26, 2.8, 8, color);
        else if (kind === 1) for (const s of [-1, 1]) shape(ctx, color, () => {
            ctx.moveTo(s * 9, -16);
            ctx.lineTo(s * 8, -26);
            ctx.lineTo(s * 2, -20);
        });
        oval(ctx, 0, -14, 9, 8, color);
        if (kind === 2) for (const s of [-1, 1]) oval(ctx, s * 9, -14, 3, 6.5, dark);
        face(-15);
        oval(ctx, 0, -11.5, 1.6, 1.2, kind === 3 ? "#ff9ec2" : "#3a2430");
    } else if (kind === 4) {
        ctx.translate(0, -5 + Math.sin(time * 2) * 3);
        shape(ctx, "rgb(250 250 255 / 0.92)", () => {
            ctx.moveTo(-9, 0);
            ctx.bezierCurveTo(-11, -30, 11, -30, 9, 0);
            ctx.quadraticCurveTo(6, -5, 3, 0);
            ctx.quadraticCurveTo(0, -5, -3, 0);
            ctx.quadraticCurveTo(-6, -5, -9, 0);
        });
        face(-14);
    } else if (kind === 5) {
        const squash = 1 + Math.sin(time * 4) * 0.08;
        ctx.scale(squash, 2 - squash);
        shape(ctx, "rgb(88 214 141 / 0.9)", () => {
            ctx.moveTo(-12, 0);
            ctx.bezierCurveTo(-13, -22, 13, -22, 12, 0);
        });
        oval(ctx, -4, -13, 3, 2, "rgb(255 255 255 / 0.6)");
        face(-8);
    } else if (kind === 6) {
        oval(ctx, 0, -8, 8, 8, "#4aa8ff");
        oval(ctx, -5, -7, 4, 5 + Math.sin(time * 8), "#2f7fd0");
        shape(ctx, "#ffb13d", () => {
            ctx.moveTo(7, -10);
            ctx.lineTo(13, -8);
            ctx.lineTo(7, -6);
        });
        oval(ctx, 4, -11, 1.7, 1.7, "#221f2b");
    } else if (kind === 7) {
        for (const s of [-1, 1]) shape(ctx, "#1f9e5a", () => {
            ctx.moveTo(s * 6, -16);
            ctx.lineTo(s * 20, -28 + Math.sin(time * 8) * 4);
            ctx.lineTo(s * 17, -10);
        });
        oval(ctx, 0, -8, 11, 9, "#35c77a");
        oval(ctx, 0, -7, 6, 6, "#c9f7d8");
        oval(ctx, 0, -20, 10, 9, "#35c77a");
        for (const s of [-1, 1]) shape(ctx, "#ffd23d", () => {
            ctx.moveTo(s * 3, -27);
            ctx.lineTo(s * 8, -35);
            ctx.lineTo(s * 8, -25);
        });
        face(-21);
        oval(ctx, 0, -16.5, 3.6, 2.4, "#1f9e5a");
    } else if (kind === 8) {
        box(ctx, -10, -14, 20, 13, 4, "#b9c2d0");
        box(ctx, -11, -30, 22, 16, 5, "#d7deea");
        box(ctx, -8, -27, 16, 9, 3, "#1d2233");
        for (const s of [-1, 1]) oval(ctx, s * 4, -22.5, 2, 2, Math.sin(time * 3) > 0.96 ? "#1d2233" : "#5ee0ff");
        line(ctx, "#8a94a6", 2, () => {
            ctx.moveTo(0, -30);
            ctx.lineTo(0, -35);
        });
        oval(ctx, 0, -36, 2.6, 2.6, Math.sin(time * 4) > 0 ? "#ff375f" : "#7a2436");
        oval(ctx, -3, -7, 2, 2, "#30d158");
    }
    ctx.restore();
}

/** About 60 wide and 100 tall, standing on 0, 0. A picture takes the place of the head */
export function drawAvatar(ctx: Ctx, avatar: Avatar, pose: Pose, picture?: { image: CanvasImageSource | null; letter: string; }) {
    const { time, facing = 1 } = pose;
    const mood = pose.sleeping ? "sleepy" : pose.mood ?? "normal";
    const skin = SKINS[avatar.skin], hairColor = COLORS[avatar.hairColor];
    const stride = pose.walking ? Math.sin(time * 10) * 8 : 0;
    const lift = pose.walking ? Math.abs(Math.sin(time * 10)) * 3 : pose.dancing ? Math.abs(Math.sin(time * 5)) * 7 : Math.sin(time * 2.2) * 0.8;

    ctx.save();
    if (pose.sleeping) {
        ctx.translate(0, -6);
        ctx.rotate(1.35 * facing);
        ctx.translate(0, 24);
    } else if (pose.dancing) ctx.rotate(Math.sin(time * 5) * 0.12);
    else if (pose.walking) ctx.rotate(0.05 * facing);
    ctx.translate(0, (pose.sitting ? 8 : 0) - lift);
    ctx.scale(facing < 0 ? -1 : 1, 1);

    if (!picture) hairBack(ctx, avatar.hair, hairColor, Math.sin(time * 2) * 2 - stride * 0.3);
    body(ctx, avatar, skin, pose, stride);

    if (picture) {
        oval(ctx, 0, HEAD - 1, 25, 25, "#ffffff");
        ctx.save();
        ctx.beginPath();
        ctx.arc(0, HEAD - 1, 22.5, 0, Math.PI * 2);
        ctx.clip();
        // Pictures aren't mirrored
        ctx.scale(facing < 0 ? -1 : 1, 1);
        if (picture.image) ctx.drawImage(picture.image, -22.5, HEAD - 23.5, 45, 45);
        else {
            ctx.fillStyle = COLORS[avatar.outfitColor];
            ctx.fillRect(-23, HEAD - 24, 46, 46);
            ctx.fillStyle = "#ffffff";
            ctx.font = '700 22px "Segoe UI", sans-serif';
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(picture.letter, 0, HEAD);
        }
        ctx.restore();
    } else {
        for (const s of [-1, 1]) oval(ctx, s * 22, HEAD + 4, 5, 6, shade(skin, -0.06));
        oval(ctx, 0, HEAD, R, 22.5, skin);
        extras(ctx, avatar.extra, hairColor);
        eyes(ctx, avatar.eyes, mood, time);
        mouth(ctx, avatar.mouth, mood, pose.talking ? Math.abs(Math.sin(time * 11) * Math.sin(time * 4.3 + 1)) + 0.08 : 0);
        if (mood === "sad") for (const s of [-1, 1]) oval(ctx, s * 10, HEAD + 12, 2, 3.4, "#6fc3ff");
        hairFront(ctx, avatar.hair, hairColor);
        glasses(ctx, avatar.glasses);
        hat(ctx, avatar.hat, COLORS[avatar.hatColor], time);
    }
    ctx.restore();
}
