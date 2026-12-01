/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { ComponentType, ReactNode } from "react";

import type { IconName } from "./store";

interface Props {
    size?: number;
}

// Takes a function because React isn't available yet when this file loads
const icon = (children: () => ReactNode) => ({ size = 20 }: Props) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        {children()}
    </svg>
);

const solid = (children: () => ReactNode) => ({ size = 22 }: Props) => (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" stroke="none" aria-hidden>
        {children()}
    </svg>
);

export const PlaySolid = solid(() => <path d="M7 4.600c0-1.200 1.300-1.900 2.300-1.300l11.300 7.400c.9.6.9 2 0 2.600L9.300 20.700c-1 .6-2.300-.1-2.300-1.300z" />);
export const PauseSolid = solid(() => <>
    <rect x="5.500" y="3.500" width="4.800" height="17" rx="1.600" />
    <rect x="13.700" y="3.500" width="4.800" height="17" rx="1.600" />
</>);
export const NextSolid = solid(() => <path d="M3 6.200c0-1 1.100-1.600 1.900-1L12 10V6.200c0-1 1.100-1.600 1.900-1l8 5.800c.8.5.8 1.600 0 2.100l-8 5.700c-.8.6-1.900 0-1.900-1V14l-7.100 4.800c-.8.6-1.900 0-1.900-1z" />);
export const PrevSolid = solid(() => <path d="M21 6.200c0-1-1.100-1.600-1.900-1L12 10V6.200c0-1-1.100-1.600-1.900-1l-8 5.800c-.8.5-.8 1.600 0 2.100l8 5.700c.8.6 1.900 0 1.900-1V14l7.100 4.800c.8.6 1.900 0 1.900-1z" />);

export const MicIcon = icon(() => <>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
</>);

export const MicOffIcon = icon(() => <>
    <path d="M9 9V6a3 3 0 0 1 6 0v5M5 11a7 7 0 0 0 11 5.7M19 11a7 7 0 0 1-.4 2.3M12 18v3M4 4l16 16" />
</>);

export const HeadphonesIcon = icon(() => <>
    <path d="M4 15v-3a8 8 0 0 1 16 0v3" />
    <rect x="3" y="14" width="5" height="7" rx="2" />
    <rect x="16" y="14" width="5" height="7" rx="2" />
</>);

export const DeafIcon = icon(() => <>
    <path d="M4 15v-3a8 8 0 0 1 2-5.3M9 4.6A8 8 0 0 1 20 12v3M4 4l16 16" />
    <rect x="3" y="14" width="5" height="7" rx="2" />
</>);

export const OpenIcon = icon(() => <path d="M14 4h6v6M20 4l-8 8M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4" />);

export const HangUpIcon = icon(() => <path d="M3 14.5c5-4.7 13-4.7 18 0l-2.3 2.6-3.7-1.6v-2.6a12 12 0 0 0-6 0v2.6l-3.7 1.6z" />);

export const AcceptIcon = icon(() => <path d="M6 3h3l2 5-2.5 1.8a12 12 0 0 0 5.7 5.7L16 13l5 2v3a3 3 0 0 1-3 3A15 15 0 0 1 3 6a3 3 0 0 1 3-3z" />);

export const SendIcon = icon(() => <path d="M12 20V5M5 12l7-7 7 7" />);

export const RoomIcon = icon(() => <path d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1zM10 20v-5h4v5" />);
export const CloseIcon = icon(() => <path d="M6 6l12 12M18 6L6 18" />);

export const ExpandIcon = icon(() => <path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" />);

export const SlidersIcon = icon(() => <>
    <path d="M4 8h9M19 8h1M4 16h1M11 16h9" />
    <circle cx="16" cy="8" r="2.5" />
    <circle cx="8" cy="16" r="2.5" />
</>);

export const MoonIcon = icon(() => <path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z" />);

export const EyeOffIcon = icon(() => <path d="M4 4l16 16M10 6.2A9.6 9.6 0 0 1 21 12a13 13 0 0 1-2.4 3.2M6.5 7.8A13 13 0 0 0 3 12a9.6 9.6 0 0 0 12 5.3M10 10.2a2.8 2.8 0 0 0 3.8 3.8" />);

export const LockIcon = icon(() => <>
    <rect x="5" y="11" width="14" height="9" rx="3" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
</>);

export const ShieldIcon = icon(() => <path d="M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z" />);

export const SpeakerIcon = icon(() => <path d="M4 10v4h3l5 4V6l-5 4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />);

export const PlayIcon = icon(() => <path d="M8 5v14l11-7z" fill="currentColor" />);

export const PauseIcon = icon(() => <path d="M8 5v14M16 5v14" strokeWidth={4} />);

export const NextIcon = icon(() => <path d="M5 5v14l10-7zM19 5v14" fill="currentColor" />);

const TimerIcon = icon(() => <>
    <circle cx="12" cy="13" r="8" />
    <path d="M12 9v4l2.5 2M9 2h6" />
</>);

const UploadIcon = icon(() => <path d="M12 16V4M7 9l5-5 5 5M5 20h14" />);

const ScreenIcon = icon(() => <>
    <rect x="3" y="4" width="18" height="13" rx="3" />
    <path d="M9 21h6M12 14V8M9.5 10.5L12 8l2.5 2.5" />
</>);

const PaletteIcon = icon(() => <path d="M12 3a9 9 0 1 0 0 18c1.7 0 2-1.3 1.3-2.3-.8-1.2 0-2.7 1.7-2.7h2a4 4 0 0 0 4-4c0-5-4-9-9-9zM7.5 12h.01M9.5 8h.01M14.5 8h.01" />);

const CopyIcon = icon(() => <>
    <rect x="9" y="9" width="11" height="11" rx="3" />
    <path d="M5 15a2 2 0 0 1-1-2V6a2 2 0 0 1 2-2h7a2 2 0 0 1 2 1" />
</>);

export const ICONS: Record<IconName, ComponentType<Props>> = {
    timer: TimerIcon,
    upload: UploadIcon,
    screen: ScreenIcon,
    mic: MicIcon,
    micOff: MicOffIcon,
    headphones: HeadphonesIcon,
    deaf: DeafIcon,
    palette: PaletteIcon,
    copy: CopyIcon,
    moon: MoonIcon
};
