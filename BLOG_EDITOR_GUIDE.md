# HER Club Blog Studio — Capabilities & Features Guide

A practical guide for writers and contributors covering everything supported by the **HER Club Blog Editor** (`/blog-editor`).

---

## 1. Editor View Modes

Switch between three modes at any time from the top-left tab bar:

- **Visual Mode:** Rich WYSIWYG editing with inline formatting, scientific block builders, and drag-and-drop block reordering (`⋮⋮` gutter handle).
- **Markdown + Preview Mode:** Side-by-side canonical Markdown + LaTeX source editor with live rendered preview (KaTeX, Mermaid, and syntax highlighting). On smaller screens, toggle between **Source** and **Live Preview**.
- **Present Mode:** Full reader preview matching how the published article will look on `/blog/:id`, complete with hero banner, document outline, and article metrics.

---

## 2. Top Bar Controls

- **Import:** Upload an existing Markdown (`.md`) file from your computer (max **5 MB**). If the editor already has content, it asks for confirmation before replacing it.
- **Publish:** Opens a confirmation step, uploads any local cover image to Cloudinary, and publishes the article to the backend.
- **Help (`?`):** Opens the in-editor help and keyboard shortcuts reference.

---

## 3. Article Header & Metadata

In the top hero banner you can configure:

- **Domain Theme:** Choose a visual gradient theme matching one of the 7 HER Club verticals (Quantum, AI & Vision, Remote Sensing, Hardware & Cybersecurity, Nanoelectronics & VLSI, Spintronics, Robotics).
- **Cover Image:**
  - Paste a direct image URL into the cover image box, **or**
  - Click **Upload Cover** (or drag and drop an image directly onto the banner).
  - Supported formats: PNG, JPEG, WebP, GIF, AVIF.
  - Local cover images are automatically compressed and uploaded to **Cloudinary** only when you click **Publish** (900 KB limit after compression).
- **Blog Title:** Entered directly in the `ENTER BLOG TITLE...` banner field.
- **Author & Date:** Automatically filled from your signed-in account and today's date (read-only).
- **Tags:** Searchable tag selector backed by the database (`GET /api/tags`). Supports smart/fuzzy matching for typos and acronyms. You can also add custom tags (prompts for confirmation before saving to the database).

---

## 4. Text Formatting Toolbar

Available in **Visual** mode:

| Category | Options |
| :--- | :--- |
| **History** | Undo (`Ctrl+Z`), Redo (`Ctrl+Y`) |
| **Inline Styling** | Bold (`Ctrl+B`), Italic (`Ctrl+I`), Underline, Strikethrough, Superscript (`x²`), Subscript (`x₂`), Highlight (`==text==`), Inline Code, Hyperlink (`Ctrl+K`), Clear Formatting |
| **Headings & Text** | `H1`, `H2`, `H3`, `H4`, Normal Paragraph (`P`) |
| **Lists & Structure** | Bullet List, Numbered List, Task Checklist, Blockquote, Horizontal Divider |
| **Search** | **Find & Replace** (`Ctrl+F`) — Find Next, Replace, Replace All |

---

## 5. Scientific & Technical Blocks

Use the insert buttons in the toolbar to add rich research content:

### Formula (LaTeX / KaTeX)
- Supports **inline math** (`$E = mc^2$` or `\(...\)`) and **display equations** (`$$...$$` or `\[...\]`).
- Supports numbered equations using `\tag{1}`:
  ```latex
  $$|+\rangle = \frac{1}{\sqrt{2}}(|0\rangle + |1\rangle) \tag{1}$$
  ```
- Math inside inline code or fenced code blocks is safely ignored.

### Code Blocks
Syntax-highlighted fenced code blocks supporting:
`python`, `cpp`, `c`, `javascript`, `typescript`, `bash`, `verilog`, `rust`, `json`, `sql`, `latex`, `plaintext`.

### Flowchart & Diagrams (Mermaid)
Create flowcharts and technical diagrams directly using Mermaid syntax:
````markdown
```mermaid
flowchart LR
    A["Input"] --> B["Process"] --> C["Output"]
```
````

### Callouts
Highlight key sections using styled academic callout blocks:
`ABSTRACT`, `THEOREM`, `DEFINITION`, `NOTE`, `TIP`, `WARNING`, `CAUTION`, `IMPORTANT`.

Example:
```markdown
> [!ABSTRACT]
> Brief summary of the article's core findings.
```

### Collapsible Derivation / Proof
Hide long proofs or optional derivations inside expandable `<details>` blocks:
```markdown
<details>
<summary>Expand Derivation</summary>

Step-by-step math goes here...

</details>
```

### Tables
Insert structured Markdown data tables for benchmarks, comparisons, and experimental results.

### Citations / Footnotes
Add academic footnotes (`[^1]`) with automatic reference extraction and linking.

### Auto Table of Contents (`[TOC]`)
Insert `[TOC]` anywhere in the article to automatically generate a clickable outline from your `H2` / `H3` headings.

---

## 6. Writing in an External Markdown Editor & Importing (`.md`)

If you prefer writing in **VS Code, Obsidian, Typora, Notion (exported as Markdown),** or any plain-text editor, you can import your `.md` file directly using the **Import** button in the top bar.

### File Requirements
- File extension must be **`.md`**.
- **UTF-8** plain text, maximum **5 MB**.
- Importing into an editor that already has content will ask for confirmation before replacing it.

### Optional Frontmatter (Top of File)
You can optionally include metadata at the very top of your `.md` file. The editor automatically reads it on import:

```yaml
---
title: Your Article Title
tags: [Quantum Computing, IBM Qiskit]
cover: https://example.com/your-cover-image.png
---
```

*(Author name and publication date are automatically taken from your signed-in account when publishing.)*

### Supported Markdown Syntax Reference
Everything below renders cleanly when imported into the Blog Studio and on the published blog page:

- **Headings:** `# H1`, `## H2`, `### H3`, `#### H4`
- **Emphasis & Inline:** `**bold**`, `*italic*`, `~~strikethrough~~`, `==highlight==`, `` `inline code` ``
- **Links:** `[Link text](https://example.com)`
- **Lists:** `- bullet item`, `1. numbered item`, `- [x] done` / `- [ ] todo`
- **Blockquote & Divider:** `> quote text`, `---`
- **Math (KaTeX):**
  - Inline: `$E = mc^2$` or `\(...\)`
  - Display: `$$...$$` or `\[...\]` (use `\tag{1}` for numbered equations)
- **Code Blocks:** Triple backticks with language name (e.g. ```` ```python ````, ```` ```cpp ````, ```` ```verilog ````, ```` ```sql ````)
- **Flowcharts (Mermaid):** Fenced block with ```` ```mermaid ````
- **Callouts:** Blockquote starting with `[!ABSTRACT]`, `[!THEOREM]`, `[!DEFINITION]`, `[!NOTE]`, `[!TIP]`, `[!WARNING]`, `[!CAUTION]`, or `[!IMPORTANT]`
- **Collapsible Proofs / Derivations:** `<details><summary>Title</summary> ... </details>`
- **Tables:** Standard GitHub Flavored Markdown tables (`| Col 1 | Col 2 |`)
- **Footnotes / Citations:** `text[^1]` with `[^1]: Reference details.` at the bottom
- **Table of Contents:** Put `[TOC]` on its own line

### What to Avoid When Writing Externally
- **Local image paths** (like `./images/pic.png` or `C:\...`): external readers cannot access files on your computer. Use a hosted HTTPS URL or upload your cover image via **Upload Cover** in the editor.
- **Unsafe links or inline SVG data URLs:** stripped automatically by DOMPurify for security.
- **Raw `<script>` tags or untrusted HTML:** sanitized automatically.

---

## 7. Helpful Keyboard Shortcuts & Tips

- **`Ctrl+B` / `Ctrl+I` / `Ctrl+K`:** Bold, Italic, Insert Link.
- **`Ctrl+Z` / `Ctrl+Y`:** Undo, Redo.
- **`Ctrl+F`:** Open Find & Replace bar.
- **`Tab` (in Markdown source):** Inserts 2 spaces.
- **Drag & Drop Blocks:** Hover over a block in Visual mode and drag the `⋮⋮` handle to reorder sections.
- **Editing / Deleting Published Blogs:** Open your own published blog from your Profile page (`/profile`) to access the **Edit** and **Delete** options.
- **Safe HTML Handling:** All rendered Markdown is sanitized with DOMPurify, and unsafe protocols/SVG data URLs are blocked automatically.
