# Graph Report - kku-stratup-erp  (2026-12-24)

## Corpus Check
- Corpus is ~42,266 words - fits in a single context window. You may not need a graph.

## Summary
- 601 nodes · 2141 edges · 27 communities (21 shown, 6 thin omitted)
- Extraction: 99% EXTRACTED · 1% INFERRED · 0% AMBIGUOUS · INFERRED: 26 edges (avg confidence: 0.88)
- Token cost: 91,272 input · 0 output

## Community Hubs (Navigation)
- Frontend Pages & UI Kit
- Date & Format Helpers
- App Shell & Routing
- Ops API Routes (Assets/Events/Finance)
- Work Routes & Shared Types
- SQL Query Layer
- Core ERP Schema (001)
- Server Bootstrap & DB Env
- Dev Dependencies
- Auth & JWT Verification
- Runtime Dependencies
- TypeScript Config
- Core Team Page
- Approved Design Mock
- Product Roles & Stack Docs
- Signature Components
- Vite Build Plugins
- Club Modules (PRODUCT.md)
- Brand Colour Rules
- npm Scripts
- Design Direction Contract
- Route Line & Status Chips
- Task Slips Migration (002)

## God Nodes (most connected - your core abstractions)
1. `cx()` - 45 edges
2. `Button` - 44 edges
3. `useSession()` - 41 edges
4. `HttpError` - 35 edges
5. `FinancePage()` - 28 edges
6. `EmptyState()` - 28 edges
7. `sql` - 27 edges
8. `errorMessage()` - 27 edges
9. `PageHeader()` - 26 edges
10. `Tag()` - 26 edges

## Surprising Connections (you probably didn't know these)
- `Club Brick brand red (#c0361a)` --semantically_similar_to--> `Mock Signal Orange (#ff5a1f)`  [EXTRACTED] [semantically similar]
  DESIGN.md → .impeccable/mocks/mock.html
- `Mock Next-for-you Plate (.next)` --implements--> `Next Plate (signature component)`  [INFERRED]
  .impeccable/mocks/mock.html → DESIGN.md
- `Mock Route Line (.route/.stop)` --implements--> `Route Line (signature component)`  [INFERRED]
  .impeccable/mocks/mock.html → DESIGN.md
- `Mock Phone View (#phone, 5-tab bottom bar)` --implements--> `Mobile Bottom Bar (5 tabs)`  [INFERRED]
  .impeccable/mocks/mock.html → DESIGN.md
- `Mock Desktop View (#desk, 264px sidebar)` --implements--> `Desktop Rail (264px navigation)`  [INFERRED]
  .impeccable/mocks/mock.html → DESIGN.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Campus Wayfinding signature components** — design_next_plate, design_route_line, design_departures_board, design_count_bubble, _impeccable_surfaces_src_app_tsx_approval_card [EXTRACTED 1.00]
- **Server-enforced data access architecture** — readme_express_api, readme_supabase_postgres, readme_supabase_auth_google, readme_rls_lockout [EXTRACTED 1.00]
- **Colour discipline rules (red=act, neutral no, ink money)** — design_red_means_act_rule, design_neutral_no_rule, design_ink_money_rule, design_club_brick, design_go_green [EXTRACTED 1.00]

## Communities (27 total, 6 thin omitted)

### Community 0 - "Frontend Pages & UI Kit"
Cohesion: 0.08
Nodes (106): lucide-react, react, Gate(), PageLoading(), PageBody(), PageHeader(), api(), ApiError (+98 more)

### Community 1 - "Date & Format Helpers"
Cohesion: 0.08
Nodes (55): dateShort(), dateTimeTH(), dayParts(), daysUntil(), fromLocalInput(), greeting(), initials(), money() (+47 more)

### Community 2 - "App Shell & Routing"
Cohesion: 0.07
Nodes (47): AnnouncementsPage, App(), AssetsPage, CheckinPage, DocumentsPage, ErrorBoundary, EventsPage, FinancePage (+39 more)

### Community 3 - "Ops API Routes (Assets/Events/Finance)"
Cohesion: 0.16
Nodes (36): HttpError, transactions(), assetFields(), eventFields(), budgetFields(), announcementFields(), documentFields(), taskAccess() (+28 more)

### Community 4 - "Work Routes & Shared Types"
Cohesion: 0.08
Nodes (27): Body, ANNOUNCEMENT_CATEGORIES, AnnouncementCategory, ASSET_CONDITIONS, AssetCondition, Audience, BOARD_POSITIONS, DEPARTMENT_POSITIONS (+19 more)

### Community 5 - "SQL Query Layer"
Cohesion: 0.12
Nodes (25): sql, announcements(), assets(), events(), financeSummary(), loans(), profileById(), profiles() (+17 more)

### Community 6 - "Core ERP Schema (001)"
Cohesion: 0.16
Nodes (23): announcements_list_idx, events_starts_idx, loans_one_open_per_asset, loans_status_idx, profiles_status_idx, public.announcements, public.assets, public.budgets (+15 more)

### Community 7 - "Server Bootstrap & DB Env"
Cohesion: 0.10
Nodes (14): express, usesTransactionPooler, env, app, root, server, dir, assets (+6 more)

### Community 8 - "Dev Dependencies"
Cohesion: 0.12
Nodes (23): devDependencies, autoprefixer@^10.4.21, esbuild@^0.25.0, tailwindcss@^4.3.3, tsx@^4.21.0, @types/express@^4.17.21, @types/node@^22.14.0, @types/react@^19.3.0 (+15 more)

### Community 9 - "Auth & JWT Verification"
Cohesion: 0.14
Nodes (22): attachUser(), AuthUser, displayNameFrom(), Express, Request, fromAuthServer(), fromClaims(), jwks (+14 more)

### Community 10 - "Runtime Dependencies"
Cohesion: 0.11
Nodes (18): dependencies, dotenv@^17.2.3, eslint@^10.17.0, express@^4.21.2, jose@^6.3.1, lucide-react@^0.546.0, postgres@^4.3.0, react@^19.0.1 (+10 more)

### Community 11 - "TypeScript Config"
Cohesion: 0.11
Nodes (17): compilerOptions, allowImportingTsExtensions, allowJs, experimentalDecorators, isolatedModules, jsx, lib, module (+9 more)

### Community 12 - "Core Team Page"
Cohesion: 0.17
Nodes (15): SessionValue, BoardCard(), DepartmentCard(), HolderList(), Holders, PositionLine(), Roster(), tierLabel() (+7 more)

### Community 13 - "Approved Design Mock"
Cohesion: 0.18
Nodes (12): KKU Startup Approved Mock (mock.html), Mock Approval Card (.ask), Mock Desktop View (#desk, 264px sidebar), Mock Next-for-you Plate (.next), Mock Phone View (#phone, 5-tab bottom bar), Mock Quick Actions Grid (.quick), Mock Signal Orange (#ff5a1f), Mock view switch script (?view= / width<700) (+4 more)

### Community 14 - "Product Roles & Stack Docs"
Cohesion: 0.19
Nodes (10): Module: Member Registry (ทะเบียนสมาชิก), System roles (admin / committee / member), Stack: React 19 + Vite + Tailwind 4, Express API, Supabase, KKU Startup README, BOOTSTRAP_ADMIN_EMAIL admin bootstrap, npm run db:migrate (server/migrations, schema_migrations), Express API server (single port 8080), Pending applicant approval flow (profiles.role) (+2 more)

### Community 15 - "Signature Components"
Cohesion: 0.20
Nodes (9): Mock Departures Board (.board/.dep), Surface Brief: KKU Startup ERP app shell & all modules, Approval Card (signature component), Departures Board (signature component), Motion system (single ease-out curve), Next Plate (signature component), Ink Pictogram Tile, Sheet (bottom/side sheet) (+1 more)

### Community 16 - "Vite Build Plugins"
Cohesion: 0.20
Nodes (6): @tailwindcss/vite@^4.3.3, vite@^8.3.0, @vitejs/plugin-react@^6.1.1, @tailwindcss/vite, vite, @vitejs/plugin-react

### Community 17 - "Club Modules (PRODUCT.md)"
Cohesion: 0.25
Nodes (8): Product brief (PRODUCT.md), KKU Startup student club (Khon Kaen University), Module: Announcements (ประกาศ), Module: Document Library (คลังเอกสาร), Module: Equipment / Loans (ครุภัณฑ์), Module: Finance / Budget (การเงิน), Module: Startup Teams / Showcase, Module: Tasks / Projects (งาน)

### Community 18 - "Brand Colour Rules"
Cohesion: 0.25
Nodes (6): Mock Ledger Budget Bar (.money/.bar), Campus Ground (#f2f1ee), Capacity Bar (budget track), Club Brick brand red (#c0361a), index.html SPA entry (KKU Startup ระบบบริหารชมรม), Club-supplied KKU Startup logo assets

### Community 19 - "npm Scripts"
Cohesion: 0.25
Nodes (8): scripts, build, clean, db:migrate, dev, lint, preview, start

### Community 21 - "Route Line & Status Chips"
Cohesion: 0.40
Nodes (4): Mock Route Line (.route/.stop), Go Green (#0f7040), Route Line (signature component), Status / Tag Chips

## Knowledge Gaps
- **11 isolated node(s):** `Mock Quick Actions Grid (.quick)`, `Go Green (#0f7040)`, `Campus Ground (#f2f1ee)`, `Ink Pictogram Tile`, `Status / Tag Chips` (+6 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 140 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **6 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `Frontend Pages & UI Kit` to `Date & Format Helpers`, `App Shell & Routing`, `Dev Dependencies`, `Runtime Dependencies`, `Core Team Page`?**
  _High betweenness centrality (0.055) - this node is a cross-community bridge._
- **What connects `Mock Quick Actions Grid (.quick)`, `Go Green (#0f7040)`, `Campus Ground (#f2f1ee)` to the rest of the system?**
  _11 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Frontend Pages & UI Kit` be split into smaller, more focused modules?**
  _Cohesion score 0.07717904680120223 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `Frontend Pages & UI Kit` to `Date & Format Helpers`, `App Shell & Routing`, `Dev Dependencies`, `Runtime Dependencies`?**
  _High betweenness centrality (0.039) - this node is a cross-community bridge._
- **Should `Date & Format Helpers` be split into smaller, more focused modules?**
  _Cohesion score 0.08018648018648018 - nodes in this community are weakly interconnected._
- **Why does `express` connect `Server Bootstrap & DB Env` to `Ops API Routes (Assets/Events/Finance)`, `Work Routes & Shared Types`, `SQL Query Layer`, `Dev Dependencies`, `Auth & JWT Verification`, `Runtime Dependencies`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Should `App Shell & Routing` be split into smaller, more focused modules?**
  _Cohesion score 0.07205513784461152 - nodes in this community are weakly interconnected._