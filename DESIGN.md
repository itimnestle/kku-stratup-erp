---
name: KKU Startup ERP
description: Campus wayfinding for a student club. White sign panels on a warm light ground, near-black ink, and the club's brick red only where you should act or look.
colors:
  brand: "#c0361a"
  brand-hover: "#a52d14"
  brand-ink: "#9a2a12"
  brand-soft: "#f9e8e1"
  brand-on-ink: "#ff9b80"
  go: "#0f7040"
  go-soft: "#e3f3ea"
  ink: "#1c1d21"
  ink-2: "#464950"
  ink-3: "#6b6e76"
  paper: "#ffffff"
  ground: "#f2f1ee"
  ground-2: "#e9e8e4"
  rule: "#dcdbd6"
  rule-soft: "#ebeae6"
typography:
  figure-live:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "44px"
    fontWeight: 700
    lineHeight: 1
    fontFeature: "'tnum' 1, 'lnum' 1"
  figure-display:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "40px"
    fontWeight: 700
    lineHeight: 1.25
    fontFeature: "'tnum' 1, 'lnum' 1"
  headline-lg:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 700
    lineHeight: 1.2
  plate-title-lg:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "30px"
    fontWeight: 700
    lineHeight: 1.25
  headline:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "28px"
    fontWeight: 700
    lineHeight: 1.2
  plate-title:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "26px"
    fontWeight: 700
    lineHeight: 1.25
  figure-time:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "25px"
    fontWeight: 700
    lineHeight: 1.25
    fontFeature: "'tnum' 1, 'lnum' 1"
  title-sheet:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "22px"
    fontWeight: 700
    lineHeight: 1.25
  figure-amount:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 700
    lineHeight: 1.25
    fontFeature: "'tnum' 1, 'lnum' 1"
  section:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "19px"
    fontWeight: 700
    lineHeight: 1.4
  title-lg:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 600
    lineHeight: 1.375
  title:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 600
    lineHeight: 1.375
  title-sm:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "16.5px"
    fontWeight: 600
    lineHeight: 1.375
  body:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 400
    lineHeight: 1.55
  control:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "15.5px"
    fontWeight: 600
    lineHeight: 1.5
  body-sm:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 500
    lineHeight: 1.5
  meta:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "14.5px"
    fontWeight: 400
    lineHeight: 1.5
  label:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.5
  small:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "13.5px"
    fontWeight: 600
    lineHeight: 1.375
  small-figure:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 500
    lineHeight: 1.375
    fontFeature: "'tnum' 1, 'lnum' 1"
  micro:
    fontFamily: "Anuphan, system-ui, sans-serif"
    fontSize: "12.5px"
    fontWeight: 600
    lineHeight: 1.25
rounded:
  check: "6px"
  control-sm: "12px"
  picto: "13px"
  control: "14px"
  tile: "16px"
  tile-lg: "18px"
  panel: "20px"
  sheet: "24px"
  pill: "9999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  page-x: "16px"
  lg: "20px"
  xl: "24px"
  page-x-lg: "40px"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.paper}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.brand-hover}"
  button-secondary:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
    padding: "0 18px"
    height: "48px"
  button-dark:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    height: "48px"
  button-ghost:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.control}"
    height: "48px"
  button-danger:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.brand-ink}"
    rounded: "{rounded.control}"
    height: "48px"
  button-sm:
    typography: "{typography.body-sm}"
    padding: "0 14px"
    height: "44px"
  button-lg:
    padding: "0 24px"
    height: "54px"
  icon-button:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.control-sm}"
    size: "44px"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "12px 14px"
    height: "50px"
  card:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "20px"
  picto:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.picto}"
    size: "44px"
  count:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.paper}"
    typography: "{typography.small-figure}"
    rounded: "{rounded.pill}"
    height: "24px"
  tag-neutral:
    backgroundColor: "{colors.ground-2}"
    textColor: "{colors.ink-2}"
    typography: "{typography.small}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  tag-brand:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-ink}"
    typography: "{typography.small}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  tag-go:
    backgroundColor: "{colors.go-soft}"
    textColor: "{colors.go}"
    typography: "{typography.small}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
  status-go:
    backgroundColor: "{colors.go-soft}"
    textColor: "{colors.go}"
    typography: "{typography.meta}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  status-neutral:
    backgroundColor: "{colors.ground-2}"
    textColor: "{colors.ink-2}"
    typography: "{typography.meta}"
    rounded: "{rounded.pill}"
    padding: "4px 12px"
  tab:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink-2}"
    typography: "{typography.control}"
    rounded: "{rounded.pill}"
    padding: "0 16px"
    height: "44px"
  tab-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
  nav-rail-item:
    textColor: "{colors.ink-2}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "0 14px"
    height: "50px"
  nav-rail-item-active:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.ink}"
  nav-tab-active:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    rounded: "{rounded.pill}"
    height: "36px"
    width: "56px"
  next-plate:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.plate-title}"
    rounded: "{rounded.sheet}"
    padding: "20px"
  sheet:
    backgroundColor: "{colors.paper}"
    typography: "{typography.title-sheet}"
    rounded: "{rounded.sheet}"
    padding: "16px 20px 24px"
---

# Design System: KKU Startup ERP

## Overview

**Creative North Star: "Campus Wayfinding"**

Every screen is a sign system. One reversed ink plate says where you are going next. Everything else is a calm white panel on a warm light ground, set large enough to read at arm's length on a phone at an event door. The club's brick red is a pointer, not a decoration. It appears on the thing to press, the number of things waiting, and the thing that has gone wrong (overdue, over budget). The eye can find the next step on any screen by looking for the red.

The system is deliberately quiet. It has one typeface, one accent, one success colour, a small set of neutrals, flat panels with a hairline of shadow, and pictograms drawn as ink tiles with white symbols, like the signage they are named after. Density is generous: 16px body, 44px minimum touch targets, and 20px panel padding. Requests are never a bare status word. They are a route with stops (sent, committee review, decided), so people can see where something is instead of guessing.

The world replaced an earlier paper-slip theme that the user rejected for being busy, small, and multicoloured. That rejection holds. There are no per-module colours, stamps, paper textures, or perforations.

**Key Characteristics:**
- Warm light ground (#f2f1ee) with white 20px sign panels.
- One reversed ink plate per screen for the next thing to do.
- Brick red only for actions, attention, waiting counts, overdue, and over budget.
- Green only for done, approved, and attended.
- Anuphan throughout, 16px body, tabular figures for every number.
- Ink pictogram tiles instead of module colours.
- Route lines instead of status words for anything that moves through approval.

## Colors

The palette is a near-monochrome sign system with a single warm pointer colour and a single confirmation colour.

### Primary
- **Club Brick** (brand): the KKU Startup logo's red. Used for the primary button, the round arrow on the next plate, count bubbles, the current stop on a route (as a ring), the focus outline, the text caret, required-field asterisks, and the over-budget segment of a capacity bar. It is never used for a module, a heading, or a decoration.
- **Brick Pressed** (brand-hover): hover and pressed state of red buttons only.
- **Brick Ink** (brand-ink): red as text on white or on brick wash, at a contrast that passes for body sizes. Used for error messages, the over-budget figure, a negative balance, inline text links, and the danger button label.
- **Brick on Ink** (brand-on-ink, #ff9b80): the per-kind counts inside the next plate's chips; brand red lifted for legibility on ink (8:1). Used nowhere else.
- **Brick Wash** (brand-soft): pale red ground for attention tags (due tomorrow, overdue), the danger button hover, form error banners, text selection, and the desktop rail's current-location panel.

### Secondary
- **Go Green** (go): done, approved, received, returned, attended, and registered. It also fills route segments and stops that have been passed, and the done dot on the task board. Income amounts are not green. Money is ink.
- **Go Wash** (go-soft): background of green status pills and tags.

### Neutral
- **Sign Ink** (ink): all primary text, the next plate, pictogram tiles, avatars, the active filter tab, the active bottom-bar pill, the solid spent segment of a capacity bar, and the success toast.
- **Ink Two** (ink-2): secondary text, field labels, inactive nav labels, and neutral pill text.
- **Ink Three** (ink-3): meta lines, placeholders, units, document numbers, inactive bottom-bar labels, and the stopped (X) route stop.
- **Sign White** (paper): panels, sheets, inputs, and the bottom bar.
- **Campus Ground** (ground): the page background, the disabled input fill, soft pictogram tiles, and the menu sheet's tiles.
- **Ground Two** (ground-2): neutral pill and count-chip fill, and the empty capacity track.
- **Rule** (rule): input strokes, secondary button strokes, route segments still to come, and the sheet grab handle.
- **Soft Rule** (rule-soft): dividers between list rows, the sidebar edge, and sheet footers.

### Named Rules
**The Red Means Act Rule.** Brick red marks only what the user should press or look at: actions, attention, waiting counts, overdue, and over budget. If removing the red would not hide a call to action or a problem, the red should not be there.

**The Neutral No Rule.** Pending is a neutral grey pill with a clock. Rejected is a neutral grey pill with an X, and a rejected route stop is an ink-3 disc with a white X. A "no" is an outcome, not an alarm, so it is never red.

**The Ink Money Rule.** Amounts are always ink with tabular figures. Direction is shown by sign (+ or −), never by colour. The only coloured amounts are a negative balance and an over-budget figure, which use brick ink because they need attention.

## Typography

**Display Font:** Anuphan (with system-ui, sans-serif)
**Body Font:** Anuphan (with system-ui, sans-serif)

**Character:** One Thai-Latin sans used at every level. Hierarchy comes from size and weight (400 to 700), never from a second family. Figures are tabular and lining everywhere numbers appear (money, counts, times, dates, document numbers).

### Hierarchy
- **Live figure** (700, 44px, line-height 1): the check-in counter on the attendance plate.
- **Display figure** (700, 40px, 1.25): the club balance and event headcounts.
- **Headline** (700, 28px on phones and 34px from 768px, 1.2): page titles, one per page.
- **Plate title** (700, 26px on phones and 30px from 768px, 1.25): the statement on the next plate.
- **Time figure** (700, 25px, 1.25): event start time on the departures board.
- **Sheet title** (700, 22px, 1.25): the heading of a bottom or side sheet.
- **Amount figure** (700, 20px, 1.25): card amounts, and the person name and announcement title in detail views.
- **Section** (700, 19px): section heads, which are optionally followed by a count bubble.
- **Title large** (600 to 700, 18px): team names, empty-state titles, and sheet subjects.
- **Title** (600, 17px, 1.375): card and event titles. Task rows and the logo wordmark use 16.5px.
- **Body** (400, 16px, 1.55): default text, input text, descriptions (max 62ch), and rail nav labels.
- **Control** (600, 15.5px): filter tabs, toasts, empty-state body, and inline links. Small buttons and chips on the plate use 15px.
- **Meta** (400, 14.5px): card meta lines, event place, and medium Status pills. Hints, field errors, and read-only field labels use 14px.
- **Label** (600, 14px): form field labels.
- **Small** (600, 13.5px): tags, small Status pills, route stop labels, and the role line under a name.
- **Small figure** (500 to 700, 13px): count bubbles, document numbers, currency units, and the logo subline.
- **Micro** (600, 12.5px): route stop sub-labels (who and when) and bottom-bar tab labels.

The 12.5px to 13.5px sizes are reserved for badges, route sub-labels, and meta. Readable content never goes below 14px.

### Named Rules
**The One Face Rule.** Anuphan is the only typeface. Do not add a display face, a mono, or a serif.

**The Tabular Rule.** Every number is set with tabular, lining figures (`.num` or `.docno`), so columns of money and times line up.

## Layout

The layout is mobile-first and has two shells. Below 768px, content is a single column with 16px side padding (24px from 640px), a fixed 5-tab bottom bar, and the logo and avatar above the page title. From 768px, a sticky 264px white rail replaces the bottom bar, and content sits in a centred 1200px column with 40px side padding from 1024px. Page headers start 16px from the top on phones and 40px on desktop. The body starts 24px below the header.

On the overview at 1024px and up, the main column sits beside a 360px right column that holds the departures board and the club money panel. Quick actions are a 4-column grid on every width. Approval cards form a 2-column grid on wide screens and stack on phones. Page actions fill the width on phones (each button flexes equally) and shrink to their content from 640px.

Spacing rhythm: 10px between sibling cards and buttons, 14px inside card headers, 20px panel padding, and 24px between page sections. Rows inside a panel are separated by a 1.5px soft rule rather than gaps.

## Elevation & Depth

The system is flat at rest. Panels sit on the ground with a barely visible hairline shadow, and depth comes from the white-on-warm tonal step. Shadow is added only to show state (a hoverable card lifting) or a layer above the page (sheets and toasts).

### Shadow Vocabulary
- **Panel** (`box-shadow: 0 1px 2px rgb(28 29 33 / 0.04)`): every card and panel at rest.
- **Lift** (`box-shadow: 0 1px 2px rgb(28 29 33 / 0.05), 0 12px 28px -14px rgb(28 29 33 / 0.28)`): hover on clickable cards, and toasts.
- **Sheet** (`box-shadow: 0 -12px 48px -16px rgb(28 29 33 / 0.35)`): bottom and side sheets, over a 45% ink scrim.

Strokes are inset box-shadows (1.5px rule, 2px ink on focus) rather than borders, so controls keep their exact size across states.

### Named Rules
**The Flat Sign Rule.** Panels never carry a drop shadow heavier than the panel hairline at rest. Lift is a response to hover, not a resting style.

## Shapes

Everything is softly rounded, and radius grows with the size of the surface: 12px for icon buttons, 13px for pictogram tiles, 14px for buttons, inputs, and rail rows, 16px for toasts and profile tiles, 18px for menu tiles and inset summary blocks, 20px for panels, and 24px for the next plate and sheets. Sheets round only their leading edge (top on phones, left on desktop). Pills (fully round) are used for tags, Status, count bubbles, filter tabs, the bottom-bar active marker, and route stops. The native checkbox is 6px.

Route lines are 4px rounded bars joining 26px stop discs. The capacity bar is a 10px rounded track. The pending part of a budget is hatched with 45° stripes in 40% ink, which is the system's only pattern.

## Components

### Buttons
Large, solid, and unambiguous. Only one red button should be visible per decision.
- **Shape:** gently rounded (14px), with semibold labels and 19px icons at a 2.25 stroke.
- **Primary:** brick red with white text, 48px tall with 18px side padding. Use it for the one thing to do next, such as approve, submit, or write a request.
- **Secondary:** white with a 1.5px inset rule stroke and ink text. The stroke darkens to ink-3 on hover. Use it for reject, cancel, and every other alternative.
- **Dark:** ink with white text, for strong non-action emphasis.
- **Ghost:** ink-2 text on nothing, with a 6% ink wash on hover.
- **Danger:** white with a brick stroke and brick-ink text, with a brick wash on hover. Use it for destructive actions inside sheets.
- **Sizes:** small is 44px tall (15px text), medium is 48px (16px), and large is 54px (17px). Nothing interactive is shorter than 44px.
- **Hover / Focus:** 150ms colour and shadow transition, scale to 98% on press, and a 2.5px brick focus outline offset by 2px. Disabled buttons drop to 45% opacity.
- **Icon button:** 44px square with a 12px radius and ink-2 icons, and a 6% ink wash on hover.

### Chips (Tags and Status)
- **Tag:** a pill of small semibold text in four tones: neutral (ground-2 and ink-2), brand (brick wash and brick ink, for due soon or overdue), go (go wash and go), and dark (ink and white).
- **Status:** a decided state shown as a pill with an icon, followed by who and when in ink-3 tabular figures. Done states are green with a check. Pending (clock) and rejected (X) are neutral grey. It comes in small (13.5px), medium (14.5px), and large (17px) sizes. A freshly decided Status pops in with a scale animation.
- **Count bubble:** a 24px brick-red circle with white bold tabular figures, capped at 99+. It appears in rail rows, menu tiles, and section heads. The bottom bar uses a 20px version with a white ring. The overview, events, and announcements never carry one.

### Cards / Containers
- **Corner Style:** 20px.
- **Background:** white on the warm ground.
- **Shadow Strategy:** Panel at rest, and Lift on hover when the whole card opens something.
- **Border:** none. Inner rows are divided by a 1.5px soft rule.
- **Internal Padding:** 20px, with 14px between the header and body.
- **Anatomy:** an ink pictogram tile, a 17px title, a 14.5px meta line, an optional 13px document number, and an amount aside (20px tabular figure over a 13px unit). The body can hold a route line, a Status, and a footer of buttons.

### Inputs / Fields
- **Style:** white, 50px minimum height, 14px radius, 1.5px inset rule stroke, 16px text, and 12px by 14px padding. Text areas start at 112px. Selects use an ink chevron.
- **Focus:** the stroke becomes 2px ink, and the caret is brick red.
- **Error / Disabled:** errors get a 2px brick stroke with a 14px brick-ink message below. Disabled fields fill with ground and ink-3 text.
- **Labels:** 14px semibold ink-2 above the field, with a brick asterisk when required. Hints are 14px ink-3.

### Navigation
- **Desktop rail:** a 264px white column with a 1.5px soft-rule edge, holding the logo, grouped destination rows (50px tall, 14px radius, 22px icon, 16px semibold label, count bubble at the end), and the profile and sign-out at the bottom. Hovering a row fills it with ground. The current row sits on a brick-wash panel with an ink label and a brick icon.
- **Mobile bottom bar:** 5 equal tabs (overview, tasks, events, assets, and a menu) on 95% white with a backdrop blur, a soft-rule top edge, and safe-area padding. The active tab's icon sits in a 56 by 36px ink pill. Labels are 12.5px semibold, ink when active and ink-3 otherwise.
- **Menu sheet:** a bottom sheet with a 24px top radius and a 3-column grid of 88px tiles (18px radius, ground fill; the active tile is ink), followed by a profile tile and a sign-out tile.
- **Filter tabs:** 44px pills in a horizontally scrolling row. The active tab is ink with white text. Inactive tabs are white with a rule stroke. A count chip sits inside each tab.

### Next Plate (signature)
One reversed ink sign per screen: a 24px-radius ink panel with a 26 to 30px white title stating the next thing, and a 60px round brick button with a white arrow as the only call to action. When the next thing is an approval queue, white-outline pill chips beneath the title break it down by kind. The attendance screen reuses the plate for its live count.

### Route Line (signature)
Each request (money, loan, or application) shows its stops in equal columns. A done stop is a green disc with a white check and green incoming segment. The current stop is a white disc with a 4px brick ring. A stop that ended is an ink-3 disc with a white X. A stop still to come is a white disc with a 3px rule ring and rule segment. Stop labels are 13.5px semibold, with 12.5px ink-3 tabular sub-labels for who and when.

### Departures Board (signature)
Event rows show a 76px time column (a 14px ink-3 weekday and date above a 25px bold tabular time), then a 17px title with a pinned place line, then attendance on the right: tabular registered count over capacity, a green check for "registered", or a green pill for "attended".

### Capacity Bar
A budget line shows its name and what remains, above a 10px track. The track shows spent in solid ink, pending in hatched 40% ink, remaining as empty ground-2, and any overspend as a brick segment past a white ceiling tick. When over, the figure switches to bold brick ink reading "over budget".

### Sheet
Sheets rise from the bottom on phones (24px top radius, 94dvh maximum, grab handle) and slide in from the right on desktop (24px left radius, full height, 540px wide or 680px when wide), over a 45% ink scrim. The sticky form footer pairs a secondary cancel with a red submit at twice its width on phones.

### Motion
Motion uses one ease-out curve (cubic-bezier(0.16, 1, 0.3, 1)): rise-in at 360ms for the plate and toasts, pop at 360ms for a fresh Status, settle-out for cleared rows, and sheet-in at 320ms (up on phones, from the right on desktop). Reduced motion collapses all of these.

## Do's and Don'ts

### Do:
- **Do** keep brick red (#c0361a) to actions, attention, waiting counts, overdue, and over budget. Use one red button per decision.
- **Do** pair every approve with an outline secondary reject in a 2-column row.
- **Do** show requests as a route line with stops, not as a status word alone.
- **Do** set every number with tabular figures, and show money in ink with a + or − sign.
- **Do** keep every touch target at least 44px. Small buttons are 44px, inputs are 50px, and rail rows are 50px.
- **Do** mark modules with ink pictogram tiles (44px, 13px radius, white 22px icon).
- **Do** use 20px for panels, 14px for controls, and 24px for sheets and the next plate.

### Don't:
- **Don't** colour modules, sections, or categories. Distinction comes from pictograms and labels.
- **Don't** use red for rejected, pending, or income. "No" is neutral grey with an X.
- **Don't** use green for anything that is not done, approved, received, returned, or attended.
- **Don't** add stamps, paper textures, perforations, carbon-copy tints, or a second typeface.
- **Don't** put a small label line above a heading or plate title. The title states the thing, and dates or due times belong in the title or meta line.
- **Don't** put a count badge on the overview, events, or announcements.
- **Don't** set readable content below 14px. The 12.5px to 13.5px sizes are for badges, route sub-labels, and meta only.
