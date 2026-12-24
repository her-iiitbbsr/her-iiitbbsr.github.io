# HER Club Frontend Developer Guide

A comprehensive technical reference for the **HER Club (Higher Education, Entrepreneurship and Research)** web application at IIIT Bhubaneswar.

---

## 1. Architecture Overview

This is a **zero-build Single Page Application (SPA)** written in vanilla **HTML, CSS, and ES Modules (JavaScript)**. There is no bundler (`vite`/`webpack`) or framework (`React`/`Vue`) — browsers load `index.html` and dynamically import view modules on navigation.

### Core Stack
- **UI & Layout:** Bootstrap 5, Bootstrap Icons, custom architectural monochrome + gradient CSS (`style.css` and `styles/*.css`).
- **Routing:** Custom History API router (`components/router.js`) supporting clean paths (`/about`, `/quantum`, `/blog/12`) and GitHub Pages subpath hosting (`/herclub/`).
- **Rich Scientific Content:** `marked`, `DOMPurify`, `KaTeX` (math), `Mermaid` (flowcharts), and `highlight.js` (code blocks), loaded in `index.html`.
- **Auth & Security:** Google Identity Services (GSI) + Web Crypto **ECDSA P-256** request signing (`components/auth.js`).
- **Backend:** FastAPI service configured via `js/api-config.js` (`https://her-test.onrender.com`).
- **Media Storage:** Direct unsigned cover image uploads to **Cloudinary** triggered only on blog publish.

---

## 2. Directory Structure

```text
herclub/
├── index.html                  # SPA shell: loads global styles, vendor libs, auth, api-client, navbar, and js/app.js
├── 404.html                    # GitHub Pages SPA redirect helper (redirects deep links back into index.html)
├── style.css                   # Global design tokens (:root, dark mode), navbar/announcement/home styles
├── js/
│   ├── api-config.js           # Central config: API_BASE_URL, GOOGLE_CLIENT_ID, Cloudinary preset/cloud
│   ├── base-path.js            # Runtime basePath detector ('/' locally, '/herclub/' on GitHub Pages)
│   └── app.js                  # Route table (ROUTES), Router instantiation, and navbar sync
├── components/
│   ├── her-navbar.js           # <her-navbar> Web Component (links, dropdowns, theme toggle, auth menu)
│   ├── navbar.css              # Scoped navbar styles
│   ├── router.js               # History API SPA router + view lifecycle manager + scroll/auth guards
│   ├── auth.js                 # HerAuth: Google Sign-In, ECDSA P-256 signing, session storage
│   ├── blog_feed.js            # Reusable paginated BlogFeed component (Recent Blogs + load more)
│   └── blog_feed.css           # BlogFeed card styles
├── lib/
│   ├── api-client.js           # window.HERApi: typed HTTP wrapper for all FastAPI endpoints
│   ├── view-styles.js          # mountViewStyles(): attaches/detaches per-view CSS cleanly on navigation
│   ├── dialog.js               # In-app showAlertModal() & showConfirmModal() (replaces browser alert/confirm)
│   ├── tag-picker.js           # Searchable tag picker, smart fuzzy matcher (findSmartTagMatches), vertical picker
│   ├── domain-view-factory.js  # Shared class factory for the 7 research vertical pages
│   ├── channel-view-factory.js # Shared class factory for the 3 channel pages
│   ├── blog-renderer.js        # Shared Markdown/LaTeX/Mermaid/Callout/Footnote parser & serializer
│   └── blog-editor-engine.js   # Visual WYSIWYG + Split Markdown editor, Cloudinary upload, publish/edit flow
├── styles/                     # Per-view stylesheets loaded dynamically via mountViewStyles()
│   ├── about.css
│   ├── blog.css
│   ├── blog-editor.css
│   ├── channels.css
│   ├── domain.css
│   ├── error404.css
│   ├── login.css
│   ├── matchmaking.css
│   ├── profile.css
│   ├── resources.css
│   └── search.css
├── views/                      # 20 flattened SPA views; each has strictly template.html + script.js
│   ├── home/                   # Landing page: Announcements, Hero, Channels, Domains Hex, Perks, People, Join
│   ├── about/                  # About HER Club, vision, flagship matchmaking overview, and pathways Q&A
│   ├── search/                 # Full-text Blog Search (Title/Headings/Content/Tags/Author, dropdown filters, A–Z sort)
│   ├── login/                  # Google Sign-In + new-member onboarding form
│   ├── profile/                # Student profile (/profile & /profile/:studentId), edit modal, published blogs
│   ├── matchmaking/            # PI Matchmaking: live Gemini semantic matching + tag filtering + pitch requests
│   ├── resources/              # Resource Folder cards + detail modal
│   ├── blog/                   # Scientific Blog Reader (/blog & /blog/:slug) with edit/delete for author
│   ├── blog-editor/            # Visual/Markdown Blog Studio (/blog-editor)
│   ├── higher-studies/         # Channel: Higher Studies
│   ├── entrepreneurship/       # Channel: Entrepreneurship
│   ├── research-and-dev/       # Channel: Research & Development
│   ├── quantum/                # Domain: Quantum Information and Computation
│   ├── ai-vision/              # Domain: AI and Computer Vision
│   ├── remote-sensing/         # Domain: Geoscience and Remote Sensing
│   ├── hardware-security/      # Domain: Hardware Security and Cybersecurity
│   ├── nanoelectronics-vlsi/   # Domain: Nanoelectronics and VLSI
│   ├── spintronics/            # Domain: Spintronics and Quantum Materials
│   ├── robotics/               # Domain: Robotics, Drones and Autonomous Systems
│   └── not-found/              # Custom 404 page
└── tests/
    └── blog_editor.test.js     # Unit/regression tests for blog-renderer.js
```

---

## 3. Configuration & Hosting (`js/api-config.js` & `js/base-path.js`)

### `js/api-config.js`
Exposes `window.HER_CONFIG`:
- `API_BASE_URL`: Base URL of the FastAPI backend (`https://her-test.onrender.com`).
- `GOOGLE_CLIENT_ID`: Google OAuth 2.0 Web Client ID for Google Identity Services.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_UPLOAD_PRESET`, `CLOUDINARY_FOLDER`, `MAX_COVER_UPLOAD_BYTES`: Used by `lib/blog-editor-engine.js` to compress and upload local cover images to Cloudinary right before publishing.

### `js/base-path.js` & Subpath Hosting
The app works identically at `/` (local dev server) and `/herclub/` (GitHub Pages):
- `basePath` inspects `window.location.pathname` and resolves to `'/'` or `'/herclub/'`.
- `404.html` catches direct refreshes on deep routes (e.g. `/herclub/about` or `/herclub/blog/15`) on static hosting and redirects to `index.html`, where `Router` restores the route cleanly.

---

## 4. Routing & View Lifecycle (`js/app.js` & `components/router.js`)

### Route Table (`ROUTES` in `js/app.js`)
Every route maps a clean URL pattern to a folder in `views/<view>/`:
- Public routes: `/`, `/about`, `/search`, `/login`, `/profile/:studentId`, `/blog`, `/blog/:slug`, `/higher-studies`, `/entrepreneurship`, `/research-and-dev`, and the 7 domain routes (`/quantum`, `/ai-vision`, `/remote-sensing`, `/hardware-security`, `/nanoelectronics-vlsi`, `/spintronics`, `/robotics`).
- Protected routes (`requiresAuth: true`): `/profile`, `/matchmaking`, `/resources`, `/blog-editor`. Unauthenticated visits redirect to `authFallbackRoute` (`/`).

### View Contract
Every `views/<name>/` directory **must** contain strictly:
1. `template.html` — HTML fragment injected into `<main id="app">`.
2. `script.js` — Exports a `default class` with:
   - `constructor({ basePath, container, route, params, router })`
   - `async init()` — Mounts view CSS (`mountViewStyles`), binds DOM events using an `AbortController`, and fetches backend data.
   - `destroy()` — Aborts pending fetches/listeners, clears timers/observers, and unmounts view CSS so no memory or style leaks occur across route changes.

### Navigation Rules
- Internal links should include `data-route="/path"` (e.g., `<a href="/about" data-route="/about">`).
- `router.hydrateLinks(container)` rewrites `href` attributes to include `basePath` while `handleLinkClick` intercepts clicks for SPA navigation.

---

## 5. Authentication & Signed Requests (`components/auth.js`)

`window.HerAuth` manages authentication:
1. **Google Sign-In:** Loads Google Identity Services and sends the Google `id_token` to `POST /api/auth/login`.
2. **ECDSA P-256 Device Keypair:** On sign-in/signup, generates (or loads) a P-256 keypair in `localStorage` and registers the public key with the backend.
3. **Signed Requests:** Protected endpoints (`auth: true` in `lib/api-client.js`) attach:
   - `Authorization: Bearer <token>` (when present)
   - `X-User-Id`
   - `X-Timestamp`
   - `X-Nonce`
   - `X-Signature` (ECDSA signature over `METHOD + PATH + TIMESTAMP + NONCE + BODY`)
4. **Auth Events:** Dispatches `herclub:auth-changed` on `window` so `<her-navbar>` and `Router` update immediately on login/logout.

---

## 6. Backend API Client (`lib/api-client.js`)

`window.HERApi` centralizes all backend calls:

| Area | Methods | Endpoints |
| :--- | :--- | :--- |
| **Auth / Users** | `loginWithGoogle`, `signup`, `getMe`, `updateMe`, `getUserByStudentId` | `/api/auth/login`, `/api/signup`, `/api/me`, `/api/users/:student_id` |
| **Blogs** | `listBlogs`, `getBlog`, `createBlog`, `deleteBlog` | `/api/blogs`, `/api/blogs/:id` |
| **Tags & Verticals** | `listTags`, `createTag`, `listVerticals`, `listVerticalStudents` | `/api/tags`, `/api/verticals`, `/api/verticals/:id/students` |
| **Matchmaking & PIs** | `listPIs`, `matchPIs`, `createPI`, `createPiRequest`, `listMyPiRequests` | `/api/pi`, `/api/pi/match`, `/api/pi/requests`, `/api/pi/requests/me` |
| **Community** | `listAnnouncements`, `listResources`, `subscribeMail` | `/api/announcement`, `/api/resources`, `/api/mail` |

> **Note:** Views connected to the backend do **not** fall back to dummy/sample data when empty or unreachable; they log a clear console warning and render an empty/error state.

---

## 7. Key Shared Modules (`lib/` & `components/`)

### `components/her-navbar.js` (`<her-navbar>`)
- Renders top navigation in the order: **Home, About, Channels, Domains, Resources** (signed in) or **Home, About, Channels, Domains, Partners, Perks, People** (signed out).
- Right action bar: **Matchmaking** (when signed in), **Blogs** (`bi-search` → `/search`), **Write Blog** (`bi-pencil-square` → `/blog-editor`, when signed in), **Theme Toggle** (light/dark), and **Profile Menu / Sign In**.

### `lib/tag-picker.js`
- **`mountTagPicker(container, options)`**: Reusable tag selector backed by `GET /api/tags` and `POST /api/tags`. When creating a new tag not in the database, it prompts with `showConfirmModal()` before saving via `POST /api/tags`.
- **`findSmartTagMatches(items, query, getLabel)`**: Ranks direct matches first (exact, prefix, word-start, substring) and falls back to fuzzy matching (Levenshtein edit distance, acronyms/initials like `qkd`, and multi-word token similarity) under **"Closest Matches"**.
- **`mountVerticalPicker(container, options)`**: Dropdown selector backed by `GET /api/verticals`.

### `views/matchmaking/script.js`
- Sends currently selected tags (`t` query params) to `GET /api/pi/match` for live Gemini embedding similarity scoring.
- Displays PIs matching selected tags first; if none match literally, steps down through Gemini score tiers (`95% → 90% → 85% → ... → >0%`) until matches are found.
- Supports submitting and tracking PI pitch/waitlist requests via `POST /api/pi/requests`.

### `views/search/script.js`
- Indexes blog summaries (`GET /api/blogs`) and full markdown articles (`GET /api/blogs/:id`).
- Supports searching **All**, **Title**, **Headings**, **Content**, **Tags**, or **Author**, filtering by **Author**, **Date Range**, and **Tags** (using `findSmartTagMatches`), and sorting by **Relevance**, **Newest**, **Oldest**, **Title A–Z**, or **Title Z–A**.

### `lib/blog-renderer.js` & `lib/blog-editor-engine.js`
- **Renderer:** Converts Markdown + LaTeX (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`), Mermaid diagrams, callouts (`> [!ABSTRACT]`, `> [!THEOREM]`, etc.), collapsible `<details>` derivations, `==highlights==`, and footnotes (`[^1]`) into sanitized HTML.
- **Editor:** Dual-mode (Visual WYSIWYG + Markdown Split + Reader Present mode), `.md` file import, cover image compression & Cloudinary upload on publish, and tag/domain selection.

### `lib/dialog.js`
- `showAlertModal()` and `showConfirmModal()` provide styled, keyboard-accessible in-app modals instead of native `window.alert` / `window.confirm`.

---

## 8. Design System & Theming (`style.css` & `styles/*.css`)

All views share CSS custom properties defined in `style.css` (`:root` and `[data-theme="dark"]`):
- **Colors:** `--ink`, `--paper`, `--bg`, `--surface`, `--tint`, `--muted`, `--line`, `--subtle-line`, `--grid-line`, `--btn-bg`, `--btn-fg`.
- **Signature Gradients:**
  - `--g-h`: Higher Studies / Quantum (`#00122b → #003a7a → #4aa3b8 → #f9d27a`)
  - `--g-e`: Entrepreneurship / Remote Sensing (`#12151f → #34456b → #b3182f → #ffc2ab`)
  - `--g-r`: Research & Dev / Spintronics (`#1a1450 → #6b3fc0 → #f857d0 → #ffc2c8`)
- **Typography:** `--sans` (`IBM Plex Sans`) for headings/body prose and `--mono` (`IBM Plex Mono`) for kickers, badges, buttons, and metadata.

---

## 9. Running & Testing Locally

### Start a Local Static Server
From the project root (`herclub/`):
```powershell
python -m http.server 8000
```
Open `http://localhost:8000` in your browser. (Avoid `file://` URLs because ES modules and History routing require HTTP.)

> **Note:** Google Sign-In requires `http://localhost:8000` (or your production domain) to be in the authorized JavaScript origins of your Google OAuth Client ID.

### Run Automated Checks
- **Blog renderer & parser unit tests:**
  ```powershell
  node tests/blog_editor.test.js
  ```
- **Syntax-check any edited module:**
  ```powershell
  node --check path/to/file.js
  ```

---

## 10. Common Extension Recipes

### Adding a New Page / Route
1. Create `views/<my-page>/template.html` and `views/<my-page>/script.js` (exporting a default class with `init()` and `destroy()`).
2. Optional: create `styles/<my-page>.css` and load it inside `init()` with `mountViewStyles(this.basePath, 'styles/<my-page>.css', '<my-page>')`.
3. Register `'/my-page': { view: 'my-page', title: '...', navKey: '...' }` in `ROUTES` inside `js/app.js`.
4. Add a link in `components/her-navbar.js` (or any template) with `data-route="/my-page"`.

### Adding a New Backend Endpoint
1. Add a method to `window.HERApi` in `lib/api-client.js` (set `auth: true` if the endpoint requires ECDSA signed headers).
2. Call `window.HERApi.<method>(..., signal)` inside your view's `init()` or event handler, passing the view's `AbortController.signal` so navigation aborts in-flight requests cleanly.
