---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: []
---

# KKU Startup ERP — app shell & all modules

Scope: the whole authenticated app (login, application, role-based overview, 8 modules, check-in). Mode: Operate.
Audience/job: club members and committee, mostly on phones (at events, between classes), sometimes on laptops in meetings; approve, record, check in, lend, assign.
Constraints: Thai-first; phone is the primary device; no fabricated real data; avoid "rigid corporate ERP", menu overload, small dense type, many competing colours.
Redesign (2026-12-24): replaces the earlier slip/stamp world, which the user rejected ("ธีมใบงาน/ตราปั๊ม, สีเยอะ ลายตา, ตัวเล็ก แน่นเกินไป, เมนูซ้ายหนัก"). Nothing from it is kept.
Memorable moment: opening the app and seeing one dark sign that says exactly what to do next, with a red arrow that takes you there.

## Direction contract

THESIS: Campus wayfinding. Each screen is a sign system: one reversed ink plate says where you are going next, and everything else is a calm white panel you can read at arm's length. Red, taken from the club logo, appears only where the user should act or look.

OWN-WORLD: A light warm ground (#f2f1ee) with white sign panels at 20px radius. Ink is near-black (#1c1d21). Brand brick red (#c0361a) comes from the KKU Startup logo and is used only for actions, attention, and waiting counts. Go-green (#0f7040) marks done. Rejected is neutral grey with an X, never red. Pictograms are ink tiles with white icons. The typeface is Anuphan at 16px body with tabular figures. There are no module colours, stamps, paper textures, or perforations.

STORY: Users open the app and see the next thing on a dark plate. They act with one large button, and they follow every request along a route line (sent, committee review, approved) instead of guessing its state.

FIRST VIEWPORT: On a phone, the logo mark and avatar sit above the greeting. Under them are the ink next-step plate (aria-label "ถัดไปของคุณ") with a round red arrow, a 4-cell quick-action grid, then approval cards with a full-width red approve button beside an outline reject button. A 5-tab bottom bar has an ink pill for the active tab and red count badges. On desktop, a light 264px sidebar with pictogram, label, and count rows replaces the bottom bar, and a right column holds the departures-board event list and the club money panel.

FORM: #5 (assigned "ป้ายบอกทาง", campus wayfinding). Seed key 8646c28b. Code-led, built from the approved mock (.impeccable/mocks/mock.html), with the mock's orange replaced by the logo's brick red.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Signature components

- NextPlate: one reversed ink sign per screen; the title states the next thing (context such as a due time sits below it, never as a label above), and the round red arrow button is the only CTA.
- RouteLine: every request (money, loan, application) shows its stops: done is green with a check, the current stop is a red ring, a stop that ended is grey with an X, and stops still to come are a grey ring.
- Departures board: events show the date small, the time large, then the title and place, with attendance on the right.
- Count bubbles: red circles with white tabular numbers, in the sidebar, the bottom bar, and section heads.
- Approval card: Picto, title, meta, amount aside, then a 2-column approve/reject pair in which approve is the only red.
