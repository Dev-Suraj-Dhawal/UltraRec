# UltraRec — Design System & Studio Architecture (Phase 1)

> **Product:** UltraRec — Zero-upload, in-browser screen recorder & video studio  
> **Audience:** Software engineers, product designers, educators, and technical creators  
> **Stack:** React 19, TypeScript 5.8, Vite 6, CSS Custom Properties, FFmpeg.wasm  

---

## 1. Color Discipline (60–30–10 Rule)

Pure `#000000` and `#FFFFFF` are strictly prohibited on main backgrounds. All surfaces use tinted neutrals with `1px` translucent borders for depth instead of heavy drop shadows.

### Dark Mode (Default Studio Theme)
| Role | Token | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| **60% Base Canvas** | `--bg-canvas` | `#0E1013` | Root viewport background (cool obsidian charcoal) |
| **30% Elevated Surface 1** | `--bg-surface-1` | `#15181E` | Primary studio panels, header bar |
| **30% Elevated Surface 2** | `--bg-surface-2` | `#1C2028` | Nested cards, toolbars, segmented tracks |
| **30% Elevated Surface 3** | `--bg-surface-3` | `#242933` | Active segmented pills, hover states |
| **Hairline Border** | `--border-subtle` | `rgba(235, 240, 250, 0.08)` | Panel and control boundaries |
| **Interactive Border** | `--border-hover` | `rgba(235, 240, 250, 0.16)` | Hover container strokes |
| **Focus / Active Border** | `--border-strong` | `rgba(235, 240, 250, 0.32)` | Active / keyboard focus strokes |
| **Primary Text** | `--text-primary` | `#ECEEF2` | Headings, active labels (~15.4:1 contrast on `#0E1013`, WCAG AAA) |
| **Secondary Text** | `--text-secondary` | `#A2AAB8` | Descriptions, metadata (~7.5:1 contrast on `#0E1013`, WCAG AAA) |
| **Muted Text** | `--text-muted` | `#7E8796` | Section kickers, timestamps, hints (~5.0:1 contrast on `#0E1013`, WCAG AA) |
| **10% Primary Accent** | `--accent` | `#2F6FED` | Primary CTAs, active toggles, scrub fill, focus rings |
| **Accent Hover** | `--accent-hover` | `#437EF2` | Hover state for primary CTA |
| **Semantic: Live REC** | `--status-live` | `#E5484D` | Strictly reserved for active recording indicator & stop action |
| **Semantic: Paused** | `--status-warn` | `#E5A00D` | Pause state & resume action |
| **Semantic: Ready** | `--status-ok` | `#30A46C` | Local-ready indicator dot |

### Light Mode (Editorial Paper Theme)
| Role | Token | Hex / Value | Usage |
| :--- | :--- | :--- | :--- |
| **60% Base Canvas** | `--bg-canvas` | `#F5F4F0` | Warm stone off-white root background |
| **30% Elevated Surface 1** | `--bg-surface-1` | `#FAF9F6` | Primary studio panels, header bar |
| **30% Elevated Surface 2** | `--bg-surface-2` | `#EEEDE7` | Nested cards, toolbars, segmented tracks |
| **30% Elevated Surface 3** | `--bg-surface-3` | `#E4E2DA` | Active segmented pills, hover states |
| **Hairline Border** | `--border-subtle` | `rgba(20, 24, 31, 0.09)` | Panel and control boundaries |
| **Interactive Border** | `--border-hover` | `rgba(20, 24, 31, 0.18)` | Hover container strokes |
| **Focus / Active Border** | `--border-strong` | `rgba(20, 24, 31, 0.36)` | Active / keyboard focus strokes |
| **Primary Text** | `--text-primary` | `#14171C` | Headings, active labels (~16.1:1 contrast on `#F5F4F0`, WCAG AAA) |
| **Secondary Text** | `--text-secondary` | `#4A515E` | Descriptions, metadata (~7.1:1 contrast on `#F5F4F0`, WCAG AAA) |
| **Muted Text** | `--text-muted` | `#626A78` | Section kickers, timestamps (~4.9:1 contrast on `#F5F4F0`, WCAG AA) |
| **10% Primary Accent** | `--accent` | `#255ED6` | Primary CTAs, active toggles, focus rings |

---

## 2. Typography & Modular Scale

- **Display Font:** `Space Grotesk` (weights `600`, `700`) — geometric, technical precision for `h1`, `h2`, and studio titles.
- **Body Font:** `Plus Jakarta Sans` (weights `400`, `500`, `600`) — clean, legible UI copy (`1.5`–`1.6` line-height).
- **Monospace Font:** `JetBrains Mono` (weights `500`, `600`) with `font-variant-numeric: tabular-nums;` strictly enforced on all recording timers, video timecodes, bitrates, and pixel dimensions.

| Role | Size | Line Height | Letter Spacing | Weight |
| :--- | :--- | :--- | :--- | :--- |
| **Display (`h1`)** | `28px` (`1.75rem`) | `1.15` | `-0.03em` | `700` |
| **Section Title (`h2`)** | `18px` (`1.125rem`) | `1.25` | `-0.02em` | `600` |
| **Body Default** | `15px` (`0.9375rem`) | `1.55` | `0em` | `400` |
| **UI Control / Label** | `13px` (`0.8125rem`) | `1.4` | `0em` | `500` / `600` |
| **Kicker / Overline** | `11px` (`0.6875rem`) | `1.2` | `0.08em` | `700` |
| **Timecode (Mono)** | `12px`–`28px` | `1.1` | `-0.02em` | `600` |

---

## 3. Spacing, Radius & Motion Rules

- **8px Spacing Grid:** `4px`, `8px`, `12px`, `16px`, `24px`, `32px`, `48px`, `64px`, `96px`.
- **Strict Border-Radius Scale:**
  - `--radius-control: 6px` (buttons, inputs, badges, segmented pills)
  - `--radius-card: 10px` (cards, toolbars, capture source tiles, preset items)
  - `--radius-modal: 14px` (modals, primary studio panels, media stage)
- **Borders over Shadows:** Primary depth comes from `1px solid var(--border-subtle)` and surface stepping (`surface-1` → `surface-2`). No heavy blurred drop shadows or glowing background blobs.
- **Motion:** Restrained `180ms cubic-bezier(0.22, 1, 0.36, 1)` transitions for hover, focus, and active states. One signature interaction: the live recording ring pulse during active capture.
- **Icons:** Single uniform `1.5px`-stroke vector icon set (no Unicode emojis in UI controls).

---

## 4. Layout Map (Asymmetric Studio Split)

```text
+-----------------------------------------------------------------------+
| Header (56px): [Mark] UltraRec   [Local · 60fps]  [Alt+R / Alt+P] [☀] |
+-----------------------------------------------------------------------+
| Left Console (368px fixed)      | Right Editorial Stage (1fr)         |
| ------------------------------- | ----------------------------------- |
| • Status Dial & Timecode        | • Stage Header + Action Toolbar     |
| • Primary Capture CTA           |   (Snapshot · Trim · Resize · Export) |
| • Format & Bitrate Segmented    | • Dynamic Aspect Media Player       |
| • 2x2 Capture Source Matrix     |   (16:9 / 9:16 / 1:1 / 4:5 / 4:3)     |
|   (Mic, System, Cam PiP, Timer) | • Contextual Drawer (Trim / Resize) |
| • Engine Status Readout         | • Recorded Clips Library (truncate) |
+-----------------------------------------------------------------------+
| Footer: Privacy & local-execution statement                           |
+-----------------------------------------------------------------------+
```

- **Mobile (`<= 960px`):** Stacks cleanly into a single column (`Console` → `Stage`) with `16px` outer gutters and zero horizontal overflow.
- **UI States:** Every interactive primitive supports `default`, `hover`, `focus-visible` (2px `--accent` outline with 2px offset), `disabled`, `loading` (skeleton/progress), `empty`, and `error` (inline validation).
