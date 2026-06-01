# VCutter Design System

## Design Direction

Modern, clean, professional light-themed desktop tool. Inspired by polished SaaS applications and professional media tools. Uses a soft neutral base with a blue-indigo primary accent and a restrained coral/rose accent for destructive actions only.

### Principles
- **Clarity first** — every element has purpose and visual hierarchy
- **Spacious** — generous padding, no cramped panels
- **Light + airy** — white/light-gray backgrounds with subtle depth
- **Professional** — not playful, not dark, not neon
- **Accessible** — WCAG AA contrast, clear states, keyboard-friendly

---

## Color Tokens

| Token | Value | Usage |
|---|---|---|
| `--bg-app` | `#f4f5f7` | Main app background |
| `--bg-panel` | `#ffffff` | Sidebar/panel backgrounds |
| `--bg-card` | `#ffffff` | Card/surface backgrounds |
| `--bg-elevated` | `#ffffff` | Modal/dropdown surfaces |
| `--bg-input` | `#ffffff` | Input field backgrounds |
| `--bg-hover` | `#f0f1f3` | Hover state backgrounds |
| `--bg-selected` | `#eef1ff` | Selected item backgrounds |
| `--border` | `#d0d5dd` | Default borders |
| `--border-muted` | `#e4e7ec` | Subtle/divider borders |
| `--border-focus` | `#4f6ef7` | Focus ring color |
| `--primary` | `#4f6ef7` | Primary accent (blue-indigo) |
| `--primary-hover` | `#3b5ae0` | Primary hover |
| `--primary-soft` | `#eef1ff` | Primary background tint |
| `--primary-text` | `#ffffff` | Text on primary backgrounds |
| `--text-primary` | `#1a1d23` | Primary body text |
| `--text-secondary` | `#5f6775` | Secondary/label text |
| `--text-muted` | `#9ca3af` | Muted/placeholder text |
| `--success` | `#16a34a` | Success status |
| `--success-soft` | `#dcfce7` | Success background tint |
| `--warning` | `#d97706` | Warning status |
| `--warning-soft` | `#fef3c7` | Warning background tint |
| `--danger` | `#dc2626` | Danger/destructive |
| `--danger-soft` | `#fef2f2` | Danger background tint |
| `--info` | `#2563eb` | Info status |

### Dark Theme (future)
Not currently implemented. The app uses a single light theme.

---

## Typography

Font stack: `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`

Monospace: `"SF Mono", "Consolas", "Liberation Mono", monospace`

### Size scale
| Token | Size | Usage |
|---|---|---|
| `--fs-xs` | `11px` | Meta, timestamps |
| `--fs-sm` | `12px` | Labels, secondary info |
| `--fs-base` | `13px` | Body text, inputs |
| `--fs-md` | `14px` | Card titles, buttons |
| `--fs-lg` | `16px` | Section headings |
| `--fs-xl` | `18px` | Page titles |
| `--fs-2xl` | `24px` | Hero/empty state |

### Line heights
- Body: `1.5`
- Tight (buttons, labels): `1.3`
- Relaxed (empty state): `1.6`

---

## Spacing

4px base scale:
- `--space-1` = `4px`
- `--space-2` = `8px`
- `--space-3` = `12px`
- `--space-4` = `16px`
- `--space-5` = `20px`
- `--space-6` = `24px`
- `--space-8` = `32px`
- `--space-10` = `40px`
- `--space-12` = `48px`

---

## Radius

| Token | Value | Usage |
|---|---|---|
| `--radius-sm` | `4px` | Small inputs, badges |
| `--radius-md` | `6px` | Cards, panels, buttons |
| `--radius-lg` | `8px` | Modals, large containers |
| `--radius-xl` | `12px` | Page-level containers |

---

## Shadows

| Token | Value | Usage |
|---|---|---|
| `--shadow-sm` | `0 1px 2px rgba(0,0,0,0.05)` | Cards |
| `--shadow-md` | `0 2px 8px rgba(0,0,0,0.08)` | Elevated panels |
| `--shadow-lg` | `0 4px 16px rgba(0,0,0,0.12)` | Modals, dropdowns |
| `--shadow-focus` | `0 0 0 3px rgba(79,110,247,0.15)` | Focus rings |

---

## Button Styles

### Primary
- Background: `--primary`
- Text: white
- Hover: `--primary-hover`
- Active: darker shade
- Disabled: 40% opacity, no hover

### Secondary
- Background: transparent
- Border: `--border`
- Text: `--text-primary`
- Hover: `--bg-hover`

### Destructive
- Background: `--danger`
- Text: white
- Hover: darker red

### Ghost
- No background/border
- Text: `--text-secondary`
- Hover: `--bg-hover`

### Sizes
- Small: `28px` height, `--fs-sm`, `--space-2`/`--space-3` padding
- Default: `36px` height, `--fs-base`, `--space-3`/`--space-4` padding
- Large: `44px` height, `--fs-md`, `--space-4`/`--space-6` padding

---

## Card Styles

- Background: `--bg-card`
- Border: `1px solid --border`
- Radius: `--radius-lg`
- Shadow: `--shadow-sm`
- Padding: `--space-4` `--space-5`

---

## Form Styles

### Input
- Height: `36px`
- Background: `--bg-input`
- Border: `1px solid --border`
- Radius: `--radius-md`
- Padding: `0 --space-3`
- Text: `--fs-base`, `--text-primary`
- Placeholder: `--text-muted`
- Focus: `--border-focus` border + `--shadow-focus`
- Disabled: `--bg-hover`, 50% opacity

### Label
- `--fs-sm`, `--text-secondary`, `--space-2` bottom margin

### Select
Same as input, with custom dropdown arrow.

### Checkbox/Radio
- Accent color: `--primary`
- Minimum 16px touch target

---

## Status Badges

| Status | Background | Text | Border |
|---|---|---|---|
| default | `--bg-hover` | `--text-secondary` | none |
| queued | `--warning-soft` | `--warning` | none |
| exporting | `--primary-soft` | `--primary` | none |
| done/success | `--success-soft` | `--success` | none |
| error/danger | `--danger-soft` | `--danger` | none |

---

## Layout Rules

- App header: `48px` fixed height, white background, bottom border
- Main content: fills remaining height, scrolls if needed
- Editor: 3-column layout (source list | preview + controls | clip list/overlays)
- Export: 2-column layout (settings | progress)
- Responsive: min-width `900px`, flexible grids, no horizontal scroll

---

## Accessibility Notes

- All text meets WCAG AA contrast (4.5:1 normal, 3:1 large)
- Focus rings visible on all interactive elements
- Disabled states use reduced opacity + no hover effects
- Status not conveyed by color alone (text labels accompany badges)
- Buttons have `:focus-visible` ring in addition to `:hover`
- Inputs remain fully keyboard accessible
- Minimum touch target `32px` for interactive elements

---

## Component Status Colors

| Component | States | Colors |
|---|---|---|
| Telegram queue item | pending/waiting | `--text-secondary` |
| Telegram queue item | uploading | `--primary` |
| Telegram queue item | published | `--success` |
| Telegram queue item | failed/missed | `--danger` |
| Telegram queue item | blocked | `--warning` |
| Telegram queue item | skipped | `--text-muted` |
| Clip export status | none | hidden |
| Clip export status | pending | `--warning` |
| Clip export status | exporting | `--primary` |
| Clip export status | done | `--success` |
| Clip export status | error | `--danger` |

---

## Migration Notes

- Previous theme was a dark theme (`--bg-primary: #1a1a2e`, etc.)
- New theme replaces all color variables
- The `[data-theme="light"]` block is removed (light is now default)
- All existing CSS selectors remain functional; only color/ spacing/sizing changes applied
- No component restructuring needed
