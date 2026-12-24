/* ==========================================================================
   HER Club · Backend-Ready Scientific Blog Studio
   (other_pages/blog_editor/editor.js)
   - Stateless / Backend-handled model: window.HERBlogStudio.getPayload() / setPayload()
   - Shared parser & sanitizer (../blog/renderer.js)
   - Unified Equation Studio (<math-field> <-> LaTeX, Inline & Display)
   - User-friendly Visual Flowchart Builder (<-> Mermaid)
   - Draggable block reordering (drag handle + keyboard Move Up/Down)
   ========================================================================== */

(function (global) {
  'use strict';

  function mountHERBlogStudio(opts = {}) {
    const abortController = new AbortController();
    const { signal } = abortController;
    const R = global.HERBlogRenderer;
    const rawBase = opts.basePath !== undefined ? String(opts.basePath) : '/';
    const basePath = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
    const ASSET_BASE = opts.assetBase || `${basePath}assets/`;
    const MAX_COVER_BYTES = 2 * 1024 * 1024;
    const MAX_IMPORT_BYTES = 5 * 1024 * 1024;
    const CODE_LANGS = ['python', 'cpp', 'c', 'javascript', 'typescript', 'bash', 'verilog', 'rust', 'json', 'sql', 'latex', 'plaintext'];

  const SAMPLE_ARTICLE = {
    title: 'BB84 QUANTUM KEY DISTRIBUTION',
    author: 'ARMAN RATH',
    authorUrl: 'https://github.com/',
    date: getTodayFormatted(),
    domainToken: 'var(--g-h)',
    tags: ['Quantum Cryptography', 'PQC', 'IBM QISKIT'],
    coverUrl: 'images/blogSamp.png',
    markdown: `# BB84 QUANTUM KEY DISTRIBUTION

[TOC]

> [!ABSTRACT]
> This technical note demonstrates **BB84 Quantum Key Distribution** state preparation on **IBM Qiskit**, evaluating Quantum Bit Error Rate (QBER) thresholds[^1] and hybrid post-quantum encapsulation using ML-KEM-768[^2].

Write naturally in **Visual** mode, or switch to **Markdown + Preview** to inspect and edit the canonical source side-by-side. Highlight ==key findings==, embed inline equations like $Z$ and $X$, or insert numbered display formulas below.

## Circuit Synthesis & Basis Reconciliation

When simulating **BB84 Quantum Key Distribution** in **IBM Qiskit**, Alice encodes classical bits into non-orthogonal quantum states across the rectilinear ($Z$) and diagonal ($X$) bases:

$$|+\\rangle = \\frac{1}{\\sqrt{2}}(|0\\rangle + |1\\rangle), \\qquad |-\\rangle = \\frac{1}{\\sqrt{2}}(|0\\rangle - |1\\rangle) \\tag{1}$$

> [!THEOREM] No-Cloning Theorem (Wootters–Zurek, 1982)
> There exists no unitary operator $U$ capable of copying an arbitrary unknown quantum state $|\\psi\\rangle$ such that $U(|\\psi\\rangle \\otimes |0\\rangle) = |\\psi\\rangle \\otimes |\\psi\\rangle$ for all $|\\psi\\rangle \\in \\mathcal{H}$.

\`\`\`python
from qiskit import QuantumCircuit

qc = QuantumCircuit(1, 1)
qc.h(0)
qc.barrier()
qc.measure(0, 0)
print(qc.draw())
\`\`\`

### Protocol Transmission Pipeline

\`\`\`mermaid
flowchart LR
    N1["Alice: Random Bits"] --> N2["Quantum Channel"]
    N2 --> N3["Bob: Measurement"]
    N3 --> N4["Sifting & QBER Check"]
\`\`\`

<details>
<summary>Expand Derivation: Intercept-Resend QBER Bound</summary>

When an eavesdropper measures in a randomly chosen basis, she guesses incorrectly with probability $P = 0.5$, yielding an overall error rate:

$$\\text{QBER}_{\\text{Eve}} = \\frac{1}{2} \\times \\frac{1}{2} = 0.25 \\quad (25\\%)$$

</details>

### Protocol Benchmarks & Checklist

| Metric | Ideal Channel | With Intercept-Resend Eve | Status |
| :--- | :---: | :---: | ---: |
| Key Sifting Efficiency | $50.0\\%$ | $50.0\\%$ | Verified |
| Expected QBER | $< 1.5\\%$ | $\\approx 25.0\\%$ | Alert |

- [x] Initialize 1024-shot \`AerSimulator\` backend
- [x] Verify sifted key correlation across matching bases
- [ ] Benchmark lattice-based key encapsulation overhead

[^1]: C. H. Bennett and G. Brassard, *"Quantum cryptography: Public key distribution and coin tossing,"* IEEE Proc., pp. 175–179, 1984.
[^2]: NIST FIPS 203, *"Module-Lattice-Based Key-Encapsulation Mechanism Standard (ML-KEM),"* NIST, 2024.`
  };

  function getTodayFormatted() {
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const d = new Date();
    return `${String(d.getDate()).padStart(2, '0')} ${months[d.getMonth()]} ${d.getFullYear()}`;
  }

  function makeId(prefix = 'id') {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  }

  function makeUnicodeSlug(title) {
    const clean = String(title || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-');
    return clean || 'article';
  }

  /* ========================================================================
     DOM REFERENCES & CANONICAL STATE
     ======================================================================== */
  const shell = document.getElementById('editorShell');
  const visualEditor = document.getElementById('visualEditor');
  const blockGutterHandle = document.getElementById('blockGutterHandle');
  const rawCodeArea = document.getElementById('rawMarkdownCode');
  const panelVisual = document.getElementById('panelVisual');
  const panelCode = document.getElementById('panelCode');
  const panelPresent = document.getElementById('panelPresent');
  const codeLivePreview = document.getElementById('codeLivePreview');
  const presentTarget = document.getElementById('presentRenderTarget');
  const wordCountEl = document.getElementById('wordCountStat');
  const toastEl = document.getElementById('editorToast');
  const slashMenu = document.getElementById('slashMenu');
  const floatingSelBar = document.getElementById('floatingSelBar');
  const unsupportedBar = document.getElementById('unsupportedSyntaxBar');
  const depWarningBanner = document.getElementById('depWarningBanner');
  const depWarningText = document.getElementById('depWarningText');

  const titleInput = document.getElementById('heroTitleInput');
  const authorInput = document.getElementById('heroAuthorInput');
  const authorUrlInput = document.getElementById('heroAuthorUrlInput');
  const dateInput = document.getElementById('heroDateInput');
  const metaValidationMsg = document.getElementById('metaValidationMsg');
  const domainSelect = document.getElementById('domainThemeSelect');
  const heroHeader = document.getElementById('editorHeroHeader');
  const coverUrlInput = document.getElementById('heroCoverUrlInput');
  const coverFileInput = document.getElementById('heroCoverFileInput');
  const btnUploadCover = document.getElementById('btnUploadCover');
  const btnResetCover = document.getElementById('btnResetCover');
  const heroBannerImg = document.getElementById('heroBannerImg');
  const tagsContainer = document.getElementById('heroTagsContainer');
  const tagAddInput = document.getElementById('heroTagAddInput');

  const visualMathFieldWrap = document.getElementById('visualMathFieldWrap');
  const visualMathField = document.getElementById('visualMathField');
  const btnToggleMathVkbd = document.getElementById('btnToggleMathVkbd');

  let docState = createEmptyDoc();
  let currentMode = 'visual';
  let visualDirty = false;
  let codeChangedSinceVisual = false;
  let savedRange = null;
  let previewTimer = null;
  let historyTimer = null;
  let toastTimer = null;
  let draggedBlock = null;

  const history = { stack: [], index: -1, max: 80 };

  function createEmptyDoc() {
    return {
      title: '',
      author: '',
      authorUrl: '',
      date: getTodayFormatted(),
      domainToken: 'var(--g-h)',
      tags: [],
      coverUrl: '',
      markdown: ''
    };
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2500);
  }

  function setStatus() {
    // Status pill removed; kept as no-op for internal dirty-state hooks
  }

  /* ========================================================================
     UNDO / REDO HISTORY
     ======================================================================== */
  function pushHistorySnapshot(force = false) {
    const snap = JSON.stringify(docState);
    if (!force && history.stack[history.index] === snap) return;
    history.stack = history.stack.slice(0, history.index + 1);
    history.stack.push(snap);
    if (history.stack.length > history.max) history.stack.shift();
    else history.index++;
  }

  function scheduleHistorySnapshot() {
    clearTimeout(historyTimer);
    historyTimer = setTimeout(() => pushHistorySnapshot(false), 450);
  }

  function applyHistoryIndex(nextIdx) {
    if (nextIdx < 0 || nextIdx >= history.stack.length) return;
    history.index = nextIdx;
    docState = JSON.parse(history.stack[nextIdx]);
    syncDocToUI({ reloadVisual: true });
    setStatus(true);
  }

  function undo() {
    if (currentMode === 'visual' && visualDirty) flushVisualToCanonical();
    pushHistorySnapshot(false);
    if (history.index > 0) {
      applyHistoryIndex(history.index - 1);
      showToast('Undid last change');
    }
  }

  function redo() {
    if (history.index < history.stack.length - 1) {
      applyHistoryIndex(history.index + 1);
      showToast('Redid change');
    }
  }

  /* ========================================================================
     SELECTION & DRAG-AND-DROP HELPERS
     ======================================================================== */
  function saveSelection() {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && visualEditor.contains(sel.anchorNode)) {
      savedRange = sel.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    visualEditor.focus();
    if (savedRange && visualEditor.contains(savedRange.commonAncestorContainer)) {
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(savedRange);
    }
  }

  function insertInlineAtSelection(node) {
    restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && visualEditor.contains(sel.anchorNode)) {
      const range = sel.getRangeAt(0);
      range.deleteContents();
      range.insertNode(node);
      range.setStartAfter(node);
      range.collapse(true);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      const p = document.createElement('p');
      p.appendChild(node);
      visualEditor.appendChild(p);
    }
    savedRange = null;
    onVisualEdited();
  }

  function insertBlockAtSelection(blockNode) {
    restoreSelection();
    const sel = window.getSelection();
    let anchor = sel && sel.rangeCount > 0 ? sel.anchorNode : null;
    while (anchor && anchor.parentNode !== visualEditor) {
      anchor = anchor.parentNode;
    }
    if (anchor && anchor.parentNode === visualEditor) {
      visualEditor.insertBefore(blockNode, anchor.nextSibling);
    } else {
      visualEditor.appendChild(blockNode);
    }
    if (!blockNode.nextElementSibling) {
      const p = document.createElement('p');
      p.innerHTML = '<br>';
      visualEditor.appendChild(p);
    }
    savedRange = null;
    onVisualEdited();
  }

  function makeBlockDraggable(blockEl, handleContainer) {
    blockEl.dataset.draggableBlock = 'true';
    blockEl.draggable = false;

    if (handleContainer) {
      const handle = document.createElement('span');
      handle.className = 've-drag-handle';
      handle.title = 'Drag to reorder block';
      handle.setAttribute('aria-hidden', 'true');
      handle.textContent = '⋮⋮';
      handle.addEventListener('pointerdown', () => { blockEl.draggable = true; });
      handle.addEventListener('mousedown', () => { blockEl.draggable = true; });
      document.addEventListener('pointerup', () => {
        if (!draggedBlock) blockEl.draggable = false;
      }, { signal });
      handleContainer.prepend(handle);
    }

    blockEl.addEventListener('dragstart', (e) => {
      if (!blockEl.draggable || e.target.closest('input, textarea, select')) {
        e.preventDefault();
        return;
      }
      draggedBlock = blockEl;
      blockEl.classList.add('is-dragging');
      e.dataTransfer.effectAllowed = 'move';
      e.dataTransfer.setData('text/plain', 'block');
    });

    blockEl.addEventListener('dragend', () => {
      blockEl.draggable = false;
      blockEl.classList.remove('is-dragging');
      visualEditor.querySelectorAll('.drop-before, .drop-after').forEach(el => {
        el.classList.remove('drop-before', 'drop-after');
      });
      draggedBlock = null;
    });
  }

  // Delegated drop-target handling across ALL top-level blocks in #visualEditor (paragraphs, headings, lists, widgets)
  function getTopLevelBlock(node) {
    let el = node && node.nodeType === 3 ? node.parentElement : node;
    while (el && el.parentNode !== visualEditor) {
      el = el.parentNode;
    }
    return el && el.parentNode === visualEditor ? el : null;
  }

  function clearDropIndicators() {
    visualEditor.querySelectorAll('.drop-before, .drop-after').forEach(el => {
      el.classList.remove('drop-before', 'drop-after');
    });
  }

  visualEditor.addEventListener('dragover', (e) => {
    if (!draggedBlock) return;
    const target = getTopLevelBlock(e.target);
    if (!target || target === draggedBlock) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    clearDropIndicators();
    const rect = target.getBoundingClientRect();
    const isBefore = e.clientY < rect.top + rect.height / 2;
    target.classList.toggle('drop-before', isBefore);
    target.classList.toggle('drop-after', !isBefore);
  });

  visualEditor.addEventListener('dragleave', (e) => {
    if (!visualEditor.contains(e.relatedTarget)) {
      clearDropIndicators();
    }
  });

  visualEditor.addEventListener('drop', (e) => {
    if (!draggedBlock) return;
    const target = getTopLevelBlock(e.target);
    if (!target || target === draggedBlock) {
      clearDropIndicators();
      return;
    }
    e.preventDefault();
    const rect = target.getBoundingClientRect();
    const isBefore = e.clientY < rect.top + rect.height / 2;
    clearDropIndicators();
    if (isBefore) {
      visualEditor.insertBefore(draggedBlock, target);
    } else {
      visualEditor.insertBefore(draggedBlock, target.nextSibling);
    }
    draggedBlock.classList.remove('is-dragging');
    draggedBlock = null;
    onVisualEdited();
  });

  // Hover left-gutter drag handle for normal text blocks (paragraphs, headings, lists, blockquotes, hr)
  let hoveredTextBlock = null;
  panelVisual?.addEventListener('mousemove', (e) => {
    if (!blockGutterHandle || draggedBlock || currentMode !== 'visual') return;
    const target = getTopLevelBlock(e.target);
    if (!target || target.classList.contains('ve-widget') || target.classList.contains('ve-callout-edit') || target.classList.contains('ve-details-edit') || target.classList.contains('ve-raw-source-block')) {
      if (e.target !== blockGutterHandle) {
        blockGutterHandle.style.display = 'none';
        hoveredTextBlock = null;
      }
      return;
    }
    hoveredTextBlock = target;
    const cardRect = panelVisual.getBoundingClientRect();
    const blockRect = target.getBoundingClientRect();
    blockGutterHandle.style.top = `${Math.max(8, blockRect.top - cardRect.top + 2)}px`;
    blockGutterHandle.style.display = 'inline-flex';
  });

  panelVisual?.addEventListener('mouseleave', () => {
    if (blockGutterHandle && !draggedBlock) {
      blockGutterHandle.style.display = 'none';
    }
  });

  blockGutterHandle?.addEventListener('dragstart', (e) => {
    if (!hoveredTextBlock) { e.preventDefault(); return; }
    draggedBlock = hoveredTextBlock;
    hoveredTextBlock.classList.add('is-dragging');
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', 'block');
    if (e.dataTransfer.setDragImage) {
      e.dataTransfer.setDragImage(hoveredTextBlock, 12, 12);
    }
  });

  blockGutterHandle?.addEventListener('dragend', () => {
    if (draggedBlock) draggedBlock.classList.remove('is-dragging');
    clearDropIndicators();
    draggedBlock = null;
  });

  /* ========================================================================
     WIDGETS FOR VISUAL EDITOR
     ======================================================================== */
  function renderKaTeXSafe(el, tex, displayMode) {
    if (window.katex) {
      try {
        window.katex.render(tex, el, { displayMode, throwOnError: false });
        return;
      } catch {}
    }
    el.textContent = displayMode ? `$$${tex}$$` : `$${tex}$`;
  }

  function attachWidgetMoveButtons(actionsEl, widgetEl) {
    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 've-mini-btn';
    upBtn.title = 'Move block up';
    upBtn.setAttribute('aria-label', 'Move block up');
    upBtn.innerHTML = '&uarr;';
    upBtn.addEventListener('click', () => {
      const prev = widgetEl.previousElementSibling;
      if (prev) {
        widgetEl.parentNode.insertBefore(widgetEl, prev);
        onVisualEdited();
      }
    });

    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 've-mini-btn';
    downBtn.title = 'Move block down';
    downBtn.setAttribute('aria-label', 'Move block down');
    downBtn.innerHTML = '&darr;';
    downBtn.addEventListener('click', () => {
      const next = widgetEl.nextElementSibling;
      if (next) {
        widgetEl.parentNode.insertBefore(next, widgetEl);
        onVisualEdited();
      }
    });

    actionsEl.prepend(downBtn);
    actionsEl.prepend(upBtn);
  }

  function createCodeWidget(lang, code) {
    const isMermaid = lang === 'mermaid';
    const wrap = document.createElement('div');
    wrap.className = 've-widget';
    wrap.contentEditable = 'false';
    wrap.dataset.widgetType = isMermaid ? 'mermaid' : 'code';
    wrap.dataset.lang = lang || 'plaintext';

    const bar = document.createElement('div');
    bar.className = 've-widget-bar';

    const leftGroup = document.createElement('span');
    leftGroup.innerHTML = `<i class="bi ${isMermaid ? 'bi-diagram-3' : 'bi-code-square'}" aria-hidden="true"></i> ${isMermaid ? 'FLOWCHART / DIAGRAM' : 'CODE BLOCK'}`;

    const actions = document.createElement('div');
    actions.className = 've-widget-actions';

    const editFlowBtn = document.createElement('button');
    editFlowBtn.type = 'button';
    editFlowBtn.className = 've-mini-btn';
    editFlowBtn.textContent = 'Visual Builder';
    editFlowBtn.style.display = isMermaid ? 'inline-block' : 'none';

    const langSelect = document.createElement('select');
    langSelect.className = 've-lang-select';
    langSelect.setAttribute('aria-label', 'Code language');
    const allLangs = isMermaid ? ['mermaid', ...CODE_LANGS] : CODE_LANGS;
    if (!allLangs.includes(wrap.dataset.lang)) allLangs.unshift(wrap.dataset.lang);
    allLangs.forEach(l => {
      const opt = document.createElement('option');
      opt.value = l;
      opt.textContent = l.toUpperCase();
      if (l === wrap.dataset.lang) opt.selected = true;
      langSelect.appendChild(opt);
    });

    const previewBtn = document.createElement('button');
    previewBtn.type = 'button';
    previewBtn.className = 've-mini-btn';
    previewBtn.textContent = 'Preview';
    previewBtn.style.display = isMermaid ? 'inline-block' : 'none';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 've-mini-btn';
    delBtn.textContent = 'Remove';

    actions.appendChild(editFlowBtn);
    actions.appendChild(langSelect);
    actions.appendChild(previewBtn);
    actions.appendChild(delBtn);
    attachWidgetMoveButtons(actions, wrap);
    bar.appendChild(leftGroup);
    bar.appendChild(actions);
    makeBlockDraggable(wrap, leftGroup);

    const ta = document.createElement('textarea');
    ta.className = 've-code-input';
    ta.setAttribute('aria-label', isMermaid ? 'Mermaid diagram source' : 'Code block source');
    ta.spellcheck = false;
    ta.value = code;
    ta.rows = Math.max(3, code.split('\n').length + 1);

    const mermaidBox = document.createElement('div');
    mermaidBox.className = 've-mermaid-preview-box';
    mermaidBox.style.display = 'none';

    let showingPreview = false;

    ta.addEventListener('input', () => {
      ta.rows = Math.max(3, ta.value.split('\n').length + 1);
      onVisualEdited();
    });

    ta.addEventListener('keydown', (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        const s = ta.selectionStart;
        const end = ta.selectionEnd;
        ta.value = ta.value.substring(0, s) + '  ' + ta.value.substring(end);
        ta.selectionStart = ta.selectionEnd = s + 2;
        onVisualEdited();
      }
    });

    editFlowBtn.addEventListener('click', () => {
      openModal({
        mode: 'mermaid',
        value: ta.value,
        onSave: (src) => {
          ta.value = src;
          ta.rows = Math.max(3, src.split('\n').length + 1);
          if (showingPreview) previewBtn.click();
          onVisualEdited();
        }
      });
    });

    langSelect.addEventListener('change', () => {
      const next = langSelect.value;
      wrap.dataset.lang = next;
      const nowMermaid = next === 'mermaid';
      wrap.dataset.widgetType = nowMermaid ? 'mermaid' : 'code';
      previewBtn.style.display = nowMermaid ? 'inline-block' : 'none';
      editFlowBtn.style.display = nowMermaid ? 'inline-block' : 'none';
      if (!nowMermaid && showingPreview) {
        showingPreview = false;
        mermaidBox.style.display = 'none';
        ta.style.display = 'block';
        previewBtn.textContent = 'Preview';
      }
      onVisualEdited();
    });

    previewBtn.addEventListener('click', async () => {
      showingPreview = !showingPreview;
      if (showingPreview) {
        ta.style.display = 'none';
        mermaidBox.style.display = 'block';
        previewBtn.textContent = 'Edit Source';
        mermaidBox.innerHTML = '';
        if (window.mermaid) {
          try {
            const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
            window.mermaid.initialize({ startOnLoad: false, theme: isDark ? 'dark' : 'neutral', securityLevel: 'strict', fontFamily: 'IBM Plex Mono, monospace' });
            const { svg } = await window.mermaid.render(`ve-mmd-${makeId('g')}`, ta.value.trim() || 'flowchart LR\nA-->B');
            mermaidBox.innerHTML = svg;
          } catch (err) {
            const errEl = document.createElement('span');
            errEl.style.color = '#dc2626';
            errEl.style.fontSize = '0.78rem';
            errEl.textContent = `Diagram syntax error: ${err?.message || 'Invalid diagram'}`;
            mermaidBox.appendChild(errEl);
          }
        }
      } else {
        mermaidBox.style.display = 'none';
        ta.style.display = 'block';
        previewBtn.textContent = 'Preview';
      }
    });

    delBtn.addEventListener('click', () => {
      wrap.remove();
      onVisualEdited();
    });

    wrap.appendChild(bar);
    wrap.appendChild(ta);
    wrap.appendChild(mermaidBox);
    return wrap;
  }

  function createDisplayMathWidget(tex) {
    const wrap = document.createElement('div');
    wrap.className = 've-widget';
    wrap.contentEditable = 'false';
    wrap.dataset.widgetType = 'math-block';
    wrap.dataset.latex = tex;

    const bar = document.createElement('div');
    bar.className = 've-widget-bar';
    const leftSpan = document.createElement('span');
    leftSpan.innerHTML = `<i class="bi bi-calculator" aria-hidden="true"></i> DISPLAY EQUATION`;
    const actions = document.createElement('div');
    actions.className = 've-widget-actions';
    actions.innerHTML = `<button type="button" class="ve-mini-btn" data-act="edit">Edit Formula</button><button type="button" class="ve-mini-btn" data-act="del">Remove</button>`;
    bar.appendChild(leftSpan);
    bar.appendChild(actions);
    makeBlockDraggable(wrap, leftSpan);

    const displayBox = document.createElement('div');
    displayBox.className = 've-display-math-box';
    displayBox.tabIndex = 0;
    displayBox.setAttribute('role', 'button');
    displayBox.setAttribute('aria-label', 'Edit display equation');
    renderKaTeXSafe(displayBox, tex, true);

    const openEdit = () => {
      openModal({
        mode: 'math-block',
        value: wrap.dataset.latex,
        onSave: (newTex, _, __, ___, fMode) => {
          if (fMode === 'inline') {
            wrap.replaceWith(createInlineMathSpan(newTex));
          } else {
            wrap.dataset.latex = newTex;
            renderKaTeXSafe(displayBox, newTex, true);
          }
          onVisualEdited();
        }
      });
    };

    displayBox.addEventListener('click', openEdit);
    displayBox.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEdit(); }
    });
    actions.querySelector('[data-act="edit"]').addEventListener('click', openEdit);
    actions.querySelector('[data-act="del"]').addEventListener('click', () => {
      wrap.remove();
      onVisualEdited();
    });
    attachWidgetMoveButtons(actions, wrap);

    wrap.appendChild(bar);
    wrap.appendChild(displayBox);
    return wrap;
  }

  function createInlineMathSpan(tex) {
    const span = document.createElement('span');
    span.className = 've-inline-math';
    span.contentEditable = 'false';
    span.tabIndex = 0;
    span.setAttribute('role', 'button');
    span.setAttribute('aria-label', 'Edit inline formula');
    span.dataset.latex = tex;
    span.title = 'Click or press Enter to edit formula';
    renderKaTeXSafe(span, tex, false);

    const openEdit = (e) => {
      e.stopPropagation();
      openModal({
        mode: 'math-inline',
        value: span.dataset.latex,
        onSave: (newTex, _, __, ___, fMode) => {
          if (fMode === 'block') {
            const widget = createDisplayMathWidget(newTex);
            const parentBlock = span.closest('p, div');
            if (parentBlock && parentBlock.parentNode === visualEditor) {
              span.remove();
              if (!parentBlock.textContent.trim() && !parentBlock.querySelector('.ve-inline-math, .ve-fn-badge')) {
                parentBlock.replaceWith(widget);
              } else {
                parentBlock.after(widget);
              }
            } else {
              span.replaceWith(widget);
            }
          } else {
            span.dataset.latex = newTex;
            renderKaTeXSafe(span, newTex, false);
          }
          onVisualEdited();
        },
        onDelete: () => {
          span.remove();
          onVisualEdited();
        }
      });
    };

    span.addEventListener('click', openEdit);
    span.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEdit(e); }
    });
    return span;
  }

  function createCalloutWidget(type, title, bodyHtml) {
    const box = document.createElement('div');
    box.className = `ve-callout-edit callout-${type}`;
    box.dataset.calloutType = type;

    const header = document.createElement('div');
    header.className = 'md-callout-header';
    header.contentEditable = 'false';

    const titleInp = document.createElement('input');
    titleInp.type = 'text';
    titleInp.className = 've-callout-title-input';
    titleInp.setAttribute('aria-label', 'Callout title');
    titleInp.value = title;

    const actions = document.createElement('div');
    actions.className = 've-widget-actions';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 've-mini-btn';
    delBtn.textContent = 'Remove';

    actions.appendChild(delBtn);
    attachWidgetMoveButtons(actions, box);
    header.appendChild(titleInp);
    header.appendChild(actions);
    makeBlockDraggable(box, header);

    const body = document.createElement('div');
    body.className = 've-callout-body-edit';
    body.contentEditable = 'true';
    body.innerHTML = R.sanitizeHtml(bodyHtml || '<p>Enter callout content...</p>', { assetBase: ASSET_BASE });
    body.addEventListener('blur', () => {
      if (!body.innerHTML.trim()) body.innerHTML = '<p><br></p>';
    });

    titleInp.addEventListener('input', onVisualEdited);
    delBtn.addEventListener('click', () => {
      box.remove();
      onVisualEdited();
    });

    box.appendChild(header);
    box.appendChild(body);
    return box;
  }

  function createDetailsWidget(summary, bodyHtml) {
    const box = document.createElement('div');
    box.className = 've-details-edit';
    box.dataset.widgetType = 'details';

    const head = document.createElement('div');
    head.className = 've-details-head';
    head.contentEditable = 'false';

    const sumInp = document.createElement('input');
    sumInp.type = 'text';
    sumInp.className = 've-details-summary-input';
    sumInp.setAttribute('aria-label', 'Collapsible summary title');
    sumInp.value = summary || 'Expand Derivation';

    const actions = document.createElement('div');
    actions.className = 've-widget-actions';

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 've-mini-btn';
    delBtn.textContent = 'Remove';

    actions.appendChild(delBtn);
    attachWidgetMoveButtons(actions, box);
    head.appendChild(sumInp);
    head.appendChild(actions);
    makeBlockDraggable(box, head);

    const body = document.createElement('div');
    body.className = 've-details-body-edit';
    body.contentEditable = 'true';
    body.innerHTML = R.sanitizeHtml(bodyHtml || '<p>Write derivation steps here...</p>', { assetBase: ASSET_BASE });
    body.addEventListener('blur', () => {
      if (!body.innerHTML.trim()) body.innerHTML = '<p><br></p>';
    });

    sumInp.addEventListener('input', onVisualEdited);
    delBtn.addEventListener('click', () => {
      box.remove();
      onVisualEdited();
    });

    box.appendChild(head);
    box.appendChild(body);
    return box;
  }

  function createTocWidget() {
    const box = document.createElement('div');
    box.className = 've-widget ve-toc-preview';
    box.contentEditable = 'false';
    box.dataset.widgetType = 'toc';
    const leftSpan = document.createElement('span');
    leftSpan.innerHTML = `<i class="bi bi-list-nested" aria-hidden="true"></i> [TOC] — Auto-Generated Table of Contents`;
    const actions = document.createElement('div');
    actions.className = 've-widget-actions';
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 've-mini-btn';
    delBtn.textContent = 'Remove';
    delBtn.addEventListener('click', () => {
      box.remove();
      onVisualEdited();
    });
    actions.appendChild(delBtn);
    attachWidgetMoveButtons(actions, box);
    box.appendChild(leftSpan);
    box.appendChild(actions);
    makeBlockDraggable(box, leftSpan);
    return box;
  }

  function createRawSourceWidget(rawMd) {
    const wrap = document.createElement('div');
    wrap.className = 've-raw-source-block';
    wrap.contentEditable = 'false';
    wrap.dataset.widgetType = 'raw-source';

    const bar = document.createElement('div');
    bar.className = 've-widget-bar';
    const leftSpan = document.createElement('span');
    leftSpan.innerHTML = `<i class="bi bi-shield-lock" aria-hidden="true"></i> RAW SOURCE BLOCK (Preserved)`;
    const actions = document.createElement('div');
    actions.className = 've-widget-actions';
    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 've-mini-btn';
    delBtn.textContent = 'Remove';
    delBtn.addEventListener('click', () => {
      wrap.remove();
      onVisualEdited();
    });
    actions.appendChild(delBtn);
    attachWidgetMoveButtons(actions, wrap);
    bar.appendChild(leftSpan);
    bar.appendChild(actions);
    makeBlockDraggable(wrap, leftSpan);

    const ta = document.createElement('textarea');
    ta.setAttribute('aria-label', 'Preserved raw source block');
    ta.value = rawMd;
    ta.addEventListener('input', onVisualEdited);

    wrap.appendChild(bar);
    wrap.appendChild(ta);
    return wrap;
  }

  function createTableWidget(tableEl) {
    const wrap = document.createElement('div');
    wrap.className = 've-widget';
    wrap.contentEditable = 'false';
    wrap.dataset.widgetType = 'table';

    const bar = document.createElement('div');
    bar.className = 've-widget-bar';
    const leftSpan = document.createElement('span');
    leftSpan.innerHTML = `<i class="bi bi-table" aria-hidden="true"></i> DATA TABLE`;
    const actions = document.createElement('div');
    actions.className = 've-widget-actions';
    actions.innerHTML = `
      <button type="button" class="ve-mini-btn" data-act="add-row">+ Row</button>
      <button type="button" class="ve-mini-btn" data-act="del-row">- Row</button>
      <button type="button" class="ve-mini-btn" data-act="add-col">+ Col</button>
      <button type="button" class="ve-mini-btn" data-act="del-col">- Col</button>
      <button type="button" class="ve-mini-btn" data-act="del">Remove</button>
    `;
    bar.appendChild(leftSpan);
    bar.appendChild(actions);
    makeBlockDraggable(wrap, leftSpan);

    const scrollWrap = document.createElement('div');
    scrollWrap.className = 've-table-wrap';
    tableEl.querySelectorAll('th, td').forEach(cell => { cell.contentEditable = 'true'; });
    scrollWrap.appendChild(tableEl);

    actions.querySelector('[data-act="add-row"]').addEventListener('click', () => {
      const tbody = tableEl.querySelector('tbody') || tableEl;
      const colCount = tableEl.querySelector('tr')?.children.length || 3;
      const tr = document.createElement('tr');
      for (let i = 0; i < colCount; i++) {
        const td = document.createElement('td');
        td.contentEditable = 'true';
        td.textContent = 'Value';
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
      onVisualEdited();
    });

    actions.querySelector('[data-act="del-row"]').addEventListener('click', () => {
      const tbody = tableEl.querySelector('tbody');
      if (tbody && tbody.children.length > 1) {
        tbody.lastElementChild.remove();
        onVisualEdited();
      }
    });

    actions.querySelector('[data-act="add-col"]').addEventListener('click', () => {
      tableEl.querySelectorAll('tr').forEach((tr, idx) => {
        const cell = document.createElement(idx === 0 ? 'th' : 'td');
        cell.contentEditable = 'true';
        cell.textContent = idx === 0 ? 'Column' : 'Value';
        tr.appendChild(cell);
      });
      onVisualEdited();
    });

    actions.querySelector('[data-act="del-col"]').addEventListener('click', () => {
      const cols = tableEl.querySelector('tr')?.children.length || 0;
      if (cols > 1) {
        tableEl.querySelectorAll('tr').forEach(tr => tr.lastElementChild?.remove());
        onVisualEdited();
      }
    });

    actions.querySelector('[data-act="del"]').addEventListener('click', () => {
      wrap.remove();
      onVisualEdited();
    });
    attachWidgetMoveButtons(actions, wrap);

    wrap.appendChild(bar);
    wrap.appendChild(scrollWrap);
    return wrap;
  }

  function bindFootnoteBadge(badge) {
    badge.contentEditable = 'false';
    badge.tabIndex = 0;
    badge.setAttribute('role', 'button');
    badge.setAttribute('aria-label', 'Edit citation footnote');
    badge.title = 'Click or press Enter to edit citation';

    const openEdit = (e) => {
      e.stopPropagation();
      openModal({
        mode: 'footnote',
        value: badge.dataset.fnText || '',
        onSave: (newCitation) => {
          badge.dataset.fnText = newCitation;
          onVisualEdited();
        },
        onDelete: () => {
          badge.remove();
          onVisualEdited();
        }
      });
    };

    badge.addEventListener('click', openEdit);
    badge.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEdit(e); }
    });
  }

  /* ========================================================================
     MARKDOWN -> VISUAL EDITOR HYDRATION
     ======================================================================== */
  function hydrateContainerForVisual(container, parsed) {
    container.querySelectorAll('blockquote').forEach(bq => {
      const firstP = bq.querySelector('p');
      if (!firstP) return;
      const m = firstP.innerHTML.match(/^\[!(NOTE|ABSTRACT|THEOREM|DEFINITION|TIP|WARNING|CAUTION|IMPORTANT)\](?:[ \t]*([^\n<]+))?(?:<br\s*\/?>|\n)?([\s\S]*)$/i);
      if (!m) return;
      const type = m[1].toLowerCase();
      const title = m[2] ? m[2].trim() : type.toUpperCase();
      firstP.innerHTML = m[3] || '';
      if (!firstP.innerHTML.trim()) firstP.remove();
      bq.replaceWith(createCalloutWidget(type, title, bq.innerHTML));
    });

    container.querySelectorAll('p').forEach(p => {
      const txt = p.textContent.trim();
      if (txt === '@@TOC_PLACEHOLDER@@') {
        p.replaceWith(createTocWidget());
        return;
      }
      let m = txt.match(/^@@CODE_BLOCK_(\d+)@@$/);
      if (m) {
        const item = parsed.codeBlocks[Number(m[1])];
        if (item) p.replaceWith(createCodeWidget(item.lang, item.code));
        return;
      }
      m = txt.match(/^@@MATH_BLOCK_(\d+)@@$/);
      if (m) {
        const rawMath = parsed.mathBlocks[Number(m[1])] || '';
        const cleanTex = rawMath.replace(/^\$\$|\$\$$|^\\\[|\\\]$/g, '').trim();
        p.replaceWith(createDisplayMathWidget(cleanTex));
        return;
      }
      m = txt.match(/^@@DETAILS_BLOCK_(\d+)@@$/);
      if (m) {
        const item = parsed.detailsBlocks[Number(m[1])];
        if (item) {
          const temp = document.createElement('div');
          const sub = R.preprocessScientificMarkdown(item.body, 'det');
          temp.innerHTML = R.sanitizeHtml(window.marked.parse(sub.processedMd), { assetBase: ASSET_BASE });
          hydrateContainerForVisual(temp, sub);
          p.replaceWith(createDetailsWidget(item.summary, temp.innerHTML));
        }
      }
    });

    const walker = document.createTreeWalker(container, 4, null);
    const textNodes = [];
    let n;
    while ((n = walker.nextNode())) {
      if (n.nodeValue && n.nodeValue.includes('@@MATH_INLINE_')) {
        textNodes.push(n);
      }
    }
    textNodes.forEach(tNode => {
      const frag = document.createDocumentFragment();
      const parts = tNode.nodeValue.split(/(@@MATH_INLINE_\d+@@)/g);
      parts.forEach(part => {
        const m = part.match(/^@@MATH_INLINE_(\d+)@@$/);
        if (m) {
          const rawMath = parsed.mathInlines[Number(m[1])] || '';
          const cleanTex = rawMath.replace(/^\$|\$$|^\\\(|\\\)$/g, '').trim();
          frag.appendChild(createInlineMathSpan(cleanTex));
        } else if (part) {
          frag.appendChild(document.createTextNode(part));
        }
      });
      tNode.parentNode.replaceChild(frag, tNode);
    });

    container.querySelectorAll('a.footnote-ref').forEach(a => {
      const fnId = a.dataset.fnId || a.textContent.replace(/\[|\]/g, '');
      const entry = Object.entries(parsed.footnotes).find(([, v]) => v.safeId === fnId);
      const rawId = entry ? entry[0] : fnId;
      const fnText = entry ? entry[1].text : '';

      const badge = document.createElement('sup');
      badge.className = 've-fn-badge';
      badge.dataset.fnId = rawId;
      badge.dataset.fnText = fnText;
      badge.textContent = a.textContent;
      bindFootnoteBadge(badge);
      a.replaceWith(badge);
    });

    container.querySelectorAll('table').forEach(tbl => {
      if (tbl.parentNode?.classList?.contains('ve-table-wrap')) return;
      tbl.replaceWith(createTableWidget(tbl.cloneNode(true)));
    });

    // Enable interactive task checkboxes in Visual Editor
    container.querySelectorAll('li > input[type="checkbox"]').forEach(cb => {
      cb.removeAttribute('disabled');
      cb.addEventListener('change', onVisualEdited);
    });
  }

  function loadMarkdownIntoVisual(md) {
    if (!window.marked || !R) {
      visualEditor.textContent = md;
      return;
    }
    if (!md.trim()) {
      visualEditor.innerHTML = '';
      if (unsupportedBar) unsupportedBar.style.display = 'none';
      return;
    }

    let hasPreserved = false;
    const preservedBlocks = [];
    // Preserve raw HTML blocks (excluding <details>) and external markdown image links
    let safeMd = md.replace(/<(?!\/?(?:details|summary)\b)([a-zA-Z][a-zA-Z0-9-]*)[^>]*>[\s\S]*?<\/\1>/g, (match) => {
      hasPreserved = true;
      const idx = preservedBlocks.push(match) - 1;
      return `\n\n@@RAW_HTML_BLOCK_${idx}@@\n\n`;
    });

    window.marked.setOptions({ gfm: true, breaks: false });
    const parsed = R.preprocessScientificMarkdown(safeMd, 've');
    visualEditor.innerHTML = R.sanitizeHtml(window.marked.parse(parsed.processedMd), { assetBase: ASSET_BASE });

    visualEditor.querySelectorAll('p').forEach(p => {
      const m = p.textContent.trim().match(/^@@RAW_HTML_BLOCK_(\d+)@@$/);
      if (m) p.replaceWith(createRawSourceWidget(preservedBlocks[Number(m[1])]));
    });

    // Preserve any inline <img> from Markdown code as a safe source block so external links round-trip cleanly
    visualEditor.querySelectorAll('img').forEach(img => {
      hasPreserved = true;
      const alt = img.getAttribute('alt') || 'Image';
      const src = img.getAttribute('src') || '';
      const title = img.getAttribute('title');
      const mdImg = title ? `![${alt}](${src} "${title}")` : `![${alt}](${src})`;
      const widget = createRawSourceWidget(mdImg);
      const p = img.parentElement;
      if (p && p.tagName === 'P' && p.childNodes.length === 1) p.replaceWith(widget);
      else img.replaceWith(widget);
    });

    hydrateContainerForVisual(visualEditor, parsed);
    if (unsupportedBar) unsupportedBar.style.display = hasPreserved ? 'flex' : 'none';
    visualDirty = false;
    codeChangedSinceVisual = false;
  }

  /* ========================================================================
     VISUAL EDITOR DOM -> CANONICAL MARKDOWN + LATEX SERIALIZER
     ======================================================================== */
  function serializeInline(node) {
    if (node.nodeType === 3) return node.nodeValue.replace(/\u00A0/g, ' ');
    if (node.nodeType !== 1) return '';

    const tag = node.tagName.toLowerCase();
    if (node.classList.contains('ve-inline-math')) return `$${node.dataset.latex || ''}$`;
    if (node.classList.contains('ve-fn-badge')) return `[^${node.dataset.fnId}]`;

    const inner = Array.from(node.childNodes).map(serializeInline).join('');

    switch (tag) {
      case 'strong':
      case 'b':
        return inner.trim() ? `**${inner}**` : '';
      case 'em':
      case 'i':
        return inner.trim() ? `*${inner}*` : '';
      case 'del':
      case 's':
      case 'strike':
        return inner.trim() ? `~~${inner}~~` : '';
      case 'u':
        return inner.trim() ? `<u>${inner}</u>` : '';
      case 'sup':
        return inner.trim() ? `<sup>${inner}</sup>` : '';
      case 'sub':
        return inner.trim() ? `<sub>${inner}</sub>` : '';
      case 'mark':
        return inner.trim() ? `==${inner}==` : '';
      case 'code':
        return inner ? `\`${inner.replace(/`/g, '\\`')}\`` : '';
      case 'a': {
        const href = R.sanitizeUrl(node.getAttribute('href') || '#') || '#';
        return `[${inner.replace(/\]/g, '\\]')}](${href})`;
      }
      case 'br': {
        if (!node.nextSibling) return '';
        const inTableCell = node.closest && node.closest('td, th');
        return inTableCell ? '<br>' : '  \n';
      }
      default:
        return inner;
    }
  }

  function serializeTable(table) {
    const rows = Array.from(table.querySelectorAll('tr'));
    if (!rows.length) return '';
    const lines = [];
    rows.forEach((tr, rIdx) => {
      const cells = Array.from(tr.children).map(cell =>
        serializeInline(cell).trim().replace(/\|/g, '\\|').replace(/\n+/g, '<br>')
      );
      lines.push(`| ${cells.join(' | ')} |`);
      if (rIdx === 0) {
        const aligns = Array.from(tr.children).map(cell => {
          const align = (cell.getAttribute('align') || cell.style?.textAlign || '').toLowerCase();
          if (align === 'center') return ':---:';
          if (align === 'right') return '---:';
          return ':---';
        });
        lines.push(`| ${aligns.join(' | ')} |`);
      }
    });
    return lines.join('\n');
  }

  function serializeList(listEl, footnotesCollector, depth = 0) {
    const tag = listEl.tagName.toLowerCase();
    const startNum = tag === 'ol' ? Math.max(1, Number(listEl.getAttribute('start') || 1)) : 1;
    const indent = '  '.repeat(depth);
    const lines = [];

    Array.from(listEl.children).forEach((li, idx) => {
      if (li.tagName.toLowerCase() !== 'li') return;
      const cb = li.querySelector(':scope > input[type="checkbox"]');
      const nestedLists = [];
      const inlineClone = document.createElement('span');

      Array.from(li.childNodes).forEach(child => {
        if (child.nodeType === 1 && (child.tagName.toLowerCase() === 'ul' || child.tagName.toLowerCase() === 'ol')) {
          nestedLists.push(child);
        } else if (child !== cb) {
          inlineClone.appendChild(child.cloneNode(true));
        }
      });

      inlineClone.querySelectorAll?.('.ve-fn-badge').forEach(badge => {
        if (badge.dataset.fnId && badge.dataset.fnText && !footnotesCollector[badge.dataset.fnId]) {
          footnotesCollector[badge.dataset.fnId] = badge.dataset.fnText;
        }
      });

      const itemText = serializeInline(inlineClone).trim();
      if (cb) lines.push(`${indent}- [${cb.checked ? 'x' : ' '}] ${itemText}`);
      else if (tag === 'ol') lines.push(`${indent}${startNum + idx}. ${itemText}`);
      else lines.push(`${indent}- ${itemText}`);

      nestedLists.forEach(nl => lines.push(serializeList(nl, footnotesCollector, depth + 1)));
    });

    return lines.join('\n');
  }

  function serializeBlocks(container, footnotesCollector) {
    const blocks = [];

    Array.from(container.childNodes).forEach(node => {
      if (node.nodeType === 3) {
        const txt = node.nodeValue.trim();
        if (txt) blocks.push(txt);
        return;
      }
      if (node.nodeType !== 1) return;

      node.querySelectorAll?.('.ve-fn-badge').forEach(badge => {
        const id = badge.dataset.fnId;
        const text = badge.dataset.fnText;
        if (id && text && !footnotesCollector[id]) footnotesCollector[id] = text;
      });

      const tag = node.tagName.toLowerCase();

      if (node.dataset.widgetType === 'toc') { blocks.push('[TOC]'); return; }
      if (node.dataset.widgetType === 'raw-source') {
        const raw = node.querySelector('textarea')?.value.trim();
        if (raw) blocks.push(raw);
        return;
      }
      if (node.dataset.widgetType === 'math-block') {
        blocks.push(`$$\n${node.dataset.latex || ''}\n$$`);
        return;
      }
      if (node.dataset.widgetType === 'code' || node.dataset.widgetType === 'mermaid') {
        const lang = node.dataset.lang || 'plaintext';
        const code = node.querySelector('textarea')?.value || '';
        const longestRun = (code.match(/`+/g) || []).reduce((m, s) => Math.max(m, s.length), 2);
        const fence = '`'.repeat(Math.max(3, longestRun + 1));
        blocks.push(`${fence}${lang}\n${code}\n${fence}`);
        return;
      }
      if (node.dataset.widgetType === 'table') {
        const tbl = node.querySelector('table');
        if (tbl) blocks.push(serializeTable(tbl));
        return;
      }
      if (node.dataset.widgetType === 'details') {
        const summary = node.querySelector('.ve-details-summary-input')?.value.trim() || 'Details';
        const bodyEl = node.querySelector('.ve-details-body-edit');
        const bodyMd = bodyEl ? serializeBlocks(bodyEl, footnotesCollector) : '';
        blocks.push(`<details>\n<summary>${summary}</summary>\n\n${bodyMd}\n\n</details>`);
        return;
      }
      if (node.classList.contains('ve-callout-edit')) {
        const cType = (node.dataset.calloutType || 'note').toUpperCase();
        const cTitle = node.querySelector('.ve-callout-title-input')?.value.trim() || '';
        const headerLine = cTitle && cTitle.toUpperCase() !== cType ? `> [!${cType}] ${cTitle}` : `> [!${cType}]`;
        const bodyEl = node.querySelector('.ve-callout-body-edit');
        const bodyMd = bodyEl ? serializeBlocks(bodyEl, footnotesCollector) : '';
        blocks.push(`${headerLine}\n${bodyMd.split('\n').map(l => `> ${l}`).join('\n')}`);
        return;
      }
      if (tag === 'table') { blocks.push(serializeTable(node)); return; }
      if (/^h[1-6]$/.test(tag)) {
        const text = serializeInline(node).trim();
        if (text) blocks.push(`${'#'.repeat(Number(tag[1]))} ${text}`);
        return;
      }
      if (tag === 'blockquote') {
        const inner = serializeBlocks(node, footnotesCollector);
        blocks.push(inner.split('\n').map(l => `> ${l}`).join('\n'));
        return;
      }
      if (tag === 'ul' || tag === 'ol') {
        blocks.push(serializeList(node, footnotesCollector, 0));
        return;
      }
      if (tag === 'hr') { blocks.push('---'); return; }

      const inline = serializeInline(node).trim();
      if (inline) blocks.push(inline);
    });

    return blocks.join('\n\n');
  }

  function flushVisualToCanonical() {
    const footnotesCollector = {};
    let md = serializeBlocks(visualEditor, footnotesCollector);

    const fnEntries = Object.entries(footnotesCollector);
    if (fnEntries.length > 0) {
      const fnLines = fnEntries.map(([id, text]) => {
        const indented = String(text).split('\n').map((line, i) => (i === 0 ? line : `    ${line}`)).join('\n');
        return `[^${id}]: ${indented}`;
      });
      md += `\n\n${fnLines.join('\n')}`;
    }

    docState.markdown = md;
    rawCodeArea.value = md;
    visualDirty = false;
    updateWordCountUI(md);
  }

  function onVisualEdited() {
    visualDirty = true;
    flushVisualToCanonical();
    setStatus(true);
    scheduleHistorySnapshot();
  }

  function updateWordCountUI(md) {
    if (!wordCountEl || !R) return;
    const { words, mins } = R.countReadableWords(md);
    wordCountEl.textContent = words === 0
      ? '0 words · 0 min read'
      : `${words} ${words === 1 ? 'word' : 'words'} · ${mins} min read`;
  }

  /* ========================================================================
     MODE SWITCHING
     ======================================================================== */
  async function renderPresentMode() {
    document.getElementById('presentHeroTitle').textContent = docState.title.trim() || 'UNTITLED ARTICLE';

    const metaEl = document.getElementById('presentHeroMeta');
    metaEl.innerHTML = '';
    const authorName = (docState.author.trim() || 'AUTHOR').toUpperCase();
    const safeAuthorUrl = R.sanitizeUrl(docState.authorUrl, { allowDataImage: false });

    if (safeAuthorUrl) {
      const a = document.createElement('a');
      a.href = safeAuthorUrl;
      a.className = 'blog-author-link';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.innerHTML = `<span>${R.escapeHtml(authorName)}</span><i class="bi bi-arrow-up-right" aria-hidden="true"></i>`;
      metaEl.appendChild(a);
    } else {
      const span = document.createElement('span');
      span.textContent = authorName;
      metaEl.appendChild(span);
    }

    const sep = document.createElement('span');
    sep.className = 'meta-sep';
    sep.textContent = '|';
    const dateSpan = document.createElement('span');
    dateSpan.textContent = docState.date.trim() || getTodayFormatted();
    metaEl.appendChild(sep);
    metaEl.appendChild(dateSpan);

    const tagsEl = document.getElementById('presentHeroTags');
    tagsEl.innerHTML = '';
    (docState.tags || []).forEach(t => {
      const s = document.createElement('span');
      s.textContent = t;
      tagsEl.appendChild(s);
    });

    const presentBg = document.getElementById('presentHeroBg');
    if (docState.coverUrl) {
      presentBg.style.display = 'block';
      presentBg.src = R.resolveAssetUrl(docState.coverUrl, ASSET_BASE);
    } else {
      presentBg.style.display = 'none';
    }

    const { headings, eqCount, codeCount } = await R.renderArticleInto(presentTarget, docState.markdown, {
      idPrefix: 'present',
      assetBase: ASSET_BASE,
      headingAnchors: true
    });

    const outlineBox = document.getElementById('presentOutlineList');
    if (outlineBox) {
      if (!headings.length) {
        outlineBox.innerHTML = '<p class="present-outline-empty">Add H2 or H3 headings to populate the outline.</p>';
      } else {
        const ul = document.createElement('ul');
        ul.className = 'present-outline-list';
        headings.forEach(it => {
          const li = document.createElement('li');
          li.className = it.level === 'H3' ? 'outline-h3' : 'outline-h2';
          const a = document.createElement('a');
          a.href = `#${it.id}`;
          a.textContent = it.label;
          li.appendChild(a);
          ul.appendChild(li);
        });
        outlineBox.innerHTML = '';
        outlineBox.appendChild(ul);
      }
    }

    const metricsBox = document.getElementById('presentMetricsBox');
    if (metricsBox) {
      const { words, mins } = R.countReadableWords(docState.markdown);
      metricsBox.innerHTML = `
        <div class="present-metrics-grid">
          <div class="present-metric-item"><span class="present-metric-val">${words}</span><span class="present-metric-lbl">Words</span></div>
          <div class="present-metric-item"><span class="present-metric-val">${mins} min</span><span class="present-metric-lbl">Read Time</span></div>
          <div class="present-metric-item"><span class="present-metric-val">${eqCount}</span><span class="present-metric-lbl">Equations</span></div>
          <div class="present-metric-item"><span class="present-metric-val">${codeCount}</span><span class="present-metric-lbl">Code / Diagrams</span></div>
        </div>
      `;
    }
  }

  function scheduleCodeLivePreview() {
    clearTimeout(previewTimer);
    previewTimer = setTimeout(() => {
      if (currentMode === 'code' && R) {
        R.renderArticleInto(codeLivePreview, docState.markdown, {
          idPrefix: 'codeprev',
          assetBase: ASSET_BASE,
          headingAnchors: true
        });
      }
    }, 220);
  }

  function switchMode(nextMode) {
    if (nextMode === currentMode) return;
    closeSlashMenu();
    hideFloatingSelBar();

    if (currentMode === 'visual' && visualDirty) flushVisualToCanonical();
    if (nextMode === 'visual' && codeChangedSinceVisual) loadMarkdownIntoVisual(docState.markdown);

    currentMode = nextMode;
    document.querySelectorAll('.mode-tab-btn').forEach(b => {
      const active = b.dataset.mode === nextMode;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
      b.setAttribute('tabindex', active ? '0' : '-1');
    });

    shell.classList.toggle('is-presenting', nextMode === 'present');
    panelVisual.hidden = nextMode !== 'visual';
    panelCode.hidden = nextMode !== 'code';
    panelCode.classList.toggle('active', nextMode === 'code');
    panelPresent.hidden = nextMode !== 'present';

    if (nextMode === 'code') {
      rawCodeArea.value = docState.markdown;
      R?.renderArticleInto(codeLivePreview, docState.markdown, { idPrefix: 'codeprev', assetBase: ASSET_BASE, headingAnchors: true });
    } else if (nextMode === 'present') {
      renderPresentMode();
    }
  }

  const modeTabs = Array.from(document.querySelectorAll('.mode-tab-btn'));
  modeTabs.forEach((btn, idx) => {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode));
    btn.addEventListener('keydown', (e) => {
      let targetIdx = null;
      if (e.key === 'ArrowRight') targetIdx = (idx + 1) % modeTabs.length;
      else if (e.key === 'ArrowLeft') targetIdx = (idx - 1 + modeTabs.length) % modeTabs.length;
      else if (e.key === 'Home') targetIdx = 0;
      else if (e.key === 'End') targetIdx = modeTabs.length - 1;
      if (targetIdx !== null) {
        e.preventDefault();
        modeTabs[targetIdx].focus();
        switchMode(modeTabs[targetIdx].dataset.mode);
      }
    });
  });

  const btnMobSrc = document.getElementById('btnMobileSrcPane');
  const btnMobPrev = document.getElementById('btnMobilePrevPane');
  panelCode.classList.add('mobile-show-source');
  btnMobSrc?.addEventListener('click', () => {
    panelCode.classList.add('mobile-show-source');
    panelCode.classList.remove('mobile-show-preview');
    btnMobSrc.classList.add('active');
    btnMobPrev.classList.remove('active');
  });
  btnMobPrev?.addEventListener('click', () => {
    panelCode.classList.add('mobile-show-preview');
    panelCode.classList.remove('mobile-show-source');
    btnMobPrev.classList.add('active');
    btnMobSrc.classList.remove('active');
  });

  /* ========================================================================
     FORMULA STUDIO & VISUAL FLOWCHART BUILDER MODAL
     ======================================================================== */
  const FORMULA_CATEGORIES = {
    structures: [
      { label: 'a / b', sub: 'Fraction', tex: '\\frac{a}{b}' },
      { label: '√x', sub: 'Square Root', tex: '\\sqrt{x}' },
      { label: 'ⁿ√x', sub: 'Nth Root', tex: '\\sqrt[n]{x}' },
      { label: 'xⁿ', sub: 'Power', tex: 'x^{n}' },
      { label: 'xᵢ', sub: 'Subscript', tex: 'x_{i}' },
      { label: '(a + b)', sub: 'Parens', tex: '\\left( a + b \\right)' },
      { label: '|x|', sub: 'Abs', tex: '\\left| x \\right|' },
      { label: 'x̄', sub: 'Mean', tex: '\\bar{x}' },
      { label: 'x̂', sub: 'Hat', tex: '\\hat{x}' }
    ],
    calculus: [
      { label: '∑', sub: 'Sum', tex: '\\sum_{i=1}^{n} x_i' },
      { label: '∏', sub: 'Product', tex: '\\prod_{i=1}^{n} x_i' },
      { label: '∫', sub: 'Integral', tex: '\\int_{a}^{b} f(x)\\,dx' },
      { label: 'lim', sub: 'Limit', tex: '\\lim_{x \\to \\infty} f(x)' },
      { label: 'df/dx', sub: 'Derivative', tex: '\\frac{df}{dx}' },
      { label: '∂f/∂x', sub: 'Partial', tex: '\\frac{\\partial f}{\\partial x}' },
      { label: '∇', sub: 'Nabla', tex: '\\nabla f' }
    ],
    greek: [
      { label: 'α', sub: 'alpha', tex: '\\alpha' },
      { label: 'β', sub: 'beta', tex: '\\beta' },
      { label: 'γ', sub: 'gamma', tex: '\\gamma' },
      { label: 'δ', sub: 'delta', tex: '\\delta' },
      { label: 'θ', sub: 'theta', tex: '\\theta' },
      { label: 'λ', sub: 'lambda', tex: '\\lambda' },
      { label: 'μ', sub: 'mu', tex: '\\mu' },
      { label: 'π', sub: 'pi', tex: '\\pi' },
      { label: 'σ', sub: 'sigma', tex: '\\sigma' },
      { label: 'φ', sub: 'phi', tex: '\\phi' },
      { label: 'ψ', sub: 'psi', tex: '\\psi' },
      { label: 'ω', sub: 'omega', tex: '\\omega' },
      { label: 'Δ', sub: 'Delta', tex: '\\Delta' },
      { label: 'Σ', sub: 'Sigma', tex: '\\Sigma' },
      { label: 'Ω', sub: 'Omega', tex: '\\Omega' },
      { label: 'ℏ', sub: 'h-bar', tex: '\\hbar' }
    ],
    quantum: [
      { label: '|ψ⟩', sub: 'Ket', tex: '|\\psi\\rangle' },
      { label: '⟨φ|', sub: 'Bra', tex: '\\langle\\phi|' },
      { label: '⟨φ|ψ⟩', sub: 'Inner', tex: '\\langle\\phi|\\psi\\rangle' },
      { label: '⊗', sub: 'Tensor', tex: '\\otimes' },
      { label: '†', sub: 'Dagger', tex: '^{\\dagger}' },
      { label: '[A,B]', sub: '2x2 Matrix', tex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}' },
      { label: 'ℋ', sub: 'Hilbert', tex: '\\mathcal{H}' }
    ],
    operators: [
      { label: '≈', sub: 'Approx', tex: '\\approx' },
      { label: '≠', sub: 'Not Eq', tex: '\\neq' },
      { label: '≤', sub: 'Less/Eq', tex: '\\leq' },
      { label: '≥', sub: 'Greater/Eq', tex: '\\geq' },
      { label: '±', sub: 'Plus/Minus', tex: '\\pm' },
      { label: '×', sub: 'Times', tex: '\\times' },
      { label: '·', sub: 'Dot', tex: '\\cdot' },
      { label: '∈', sub: 'In', tex: '\\in' },
      { label: '∞', sub: 'Infinity', tex: '\\infty' },
      { label: '→', sub: 'Maps To', tex: '\\rightarrow' },
      { label: '⇒', sub: 'Implies', tex: '\\Rightarrow' }
    ],
    presets: [
      { label: 'Quadratic Formula', sub: 'Algebra', tex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}', replace: true },
      { label: 'Schrödinger Eq.', sub: 'Quantum', tex: 'i\\hbar \\frac{\\partial}{\\partial t}|\\psi\\rangle = \\hat{H}|\\psi\\rangle', replace: true },
      { label: 'Bell State', sub: 'Quantum', tex: '|\\Phi^+\\rangle = \\frac{1}{\\sqrt{2}}(|00\\rangle + |11\\rangle)', replace: true },
      { label: 'Shannon Entropy', sub: 'Info Theory', tex: 'H(X) = -\\sum_{i=1}^{n} p(x_i)\\log_2 p(x_i)', replace: true }
    ]
  };

  const MERMAID_PRESETS = [
    {
      label: 'Pipeline',
      dir: 'LR',
      outline: '- Input\n  - Process\n    - Output'
    },
    {
      label: 'Decision',
      dir: 'TB',
      outline: '- Start\n  - Valid?\n    - Yes: Accept\n    - No: Reject'
    }
  ];

  const modalBackdrop = document.getElementById('scientificModal');
  const modalTitle = document.getElementById('sciModalTitle');
  const formulaModeRow = document.getElementById('formulaModeRow');
  const btnFormulaDisplay = document.getElementById('btnFormulaDisplay');
  const btnFormulaInline = document.getElementById('btnFormulaInline');
  const formulaBuilderWrap = document.getElementById('formulaBuilderWrap');
  const fbTabs = document.getElementById('fbTabs');
  const fbPalette = document.getElementById('fbPalette');
  const flowchartBuilderWrap = document.getElementById('flowchartBuilderWrap');
  const fcCustomNotice = document.getElementById('fcCustomNotice');
  const fcDirectionSelect = document.getElementById('fcDirectionSelect');
  const fcOutlineInput = document.getElementById('fcOutlineInput');
  const mermaidTemplatePalette = document.getElementById('mermaidTemplatePalette');
  const modalSelectWrap = document.getElementById('sciModalSelectWrap');
  const modalSelectLabel = document.getElementById('sciModalSelectLabel');
  const modalSelect = document.getElementById('sciModalSelect');
  const modalPrimaryWrap = document.getElementById('sciModalPrimaryInputWrap');
  const modalPrimaryLabel = document.getElementById('sciModalPrimaryInputLabel');
  const modalPrimary = document.getElementById('sciModalPrimaryInput');
  const modalTextareaWrap = document.getElementById('sciModalTextareaWrap');
  const modalLabel = document.getElementById('sciModalLabel');
  const modalTextarea = document.getElementById('sciModalTextarea');
  const modalExtraWrap = document.getElementById('sciModalExtraWrap');
  const modalExtraLabel = document.getElementById('sciModalExtraLabel');
  const modalExtraInput = document.getElementById('sciModalExtraInput');
  const modalError = document.getElementById('sciModalError');
  const modalConfirmMsg = document.getElementById('sciModalConfirmMsg');
  const modalPreview = document.getElementById('sciModalPreview');
  const modalDeleteBtn = document.getElementById('sciModalDelete');
  const modalSaveBtn = document.getElementById('sciModalSave');

  let modalCallbacks = { onSave: null, onDelete: null };
  let currentModalMode = '';
  let activeFormulaMode = 'block';
  let lastFocusedBeforeModal = null;
  let fcState = { dir: 'LR', nodes: [], edges: [] };

  function trapFocusInModal(backdropEl, closeFn) {
    backdropEl.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.preventDefault(); closeFn(); return; }
      if (e.key !== 'Tab') return;
      const focusables = Array.from(backdropEl.querySelectorAll('button, input, select, textarea, math-field, [tabindex]:not([tabindex="-1"])'))
        .filter(el => el.offsetParent !== null && !el.disabled);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });
  }

  function showModalError(msg) {
    if (!modalError) return;
    modalError.textContent = msg || '';
    modalError.style.display = msg ? 'block' : 'none';
  }

  // Nested-Bullet Outline <-> Mermaid Flowchart
  function outlineToMermaid(outlineText, dir) {
    const lines = String(outlineText || '').split('\n').filter(l => l.trim());
    if (!lines.length) return `flowchart ${dir || 'LR'}\n    N1["Start"]`;

    const out = [`flowchart ${dir || 'LR'}`];
    const stack = []; // { indent, id }
    let counter = 0;

    lines.forEach(rawLine => {
      const m = rawLine.match(/^(\s*)(?:[-*]|\d+\.)?\s*(.+)$/);
      if (!m) return;
      const indent = m[1].replace(/\t/g, '  ').length;
      let text = m[2].trim();
      if (!text) return;

      let edgeLabel = '';
      const colonIdx = text.indexOf(':');
      if (colonIdx > 0 && colonIdx < text.length - 1 && stack.length > 0) {
        edgeLabel = text.slice(0, colonIdx).trim();
        text = text.slice(colonIdx + 1).trim();
      }

      counter++;
      const id = `N${counter}`;
      const safeLbl = text.replace(/"/g, "'");
      const isDecision = text.endsWith('?');
      const nodeDef = isDecision ? `${id}{"${safeLbl}"}` : `${id}["${safeLbl}"]`;

      while (stack.length > 0 && stack[stack.length - 1].indent >= indent) {
        stack.pop();
      }

      if (stack.length === 0) {
        out.push(`    ${nodeDef}`);
      } else {
        const parent = stack[stack.length - 1];
        const arrow = edgeLabel ? `-->|"${edgeLabel.replace(/"/g, "'")}"|` : '-->';
        out.push(`    ${parent.id} ${arrow} ${nodeDef}`);
      }

      stack.push({ indent, id });
    });

    return out.join('\n');
  }

  function syncOutlineToMermaid() {
    if (!fcOutlineInput) return;
    modalTextarea.value = outlineToMermaid(fcOutlineInput.value, fcDirectionSelect?.value || 'LR');
    modalTextarea.dispatchEvent(new Event('input'));
  }

  fcDirectionSelect?.addEventListener('change', syncOutlineToMermaid);
  fcOutlineInput?.addEventListener('input', syncOutlineToMermaid);

  fcOutlineInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = fcOutlineInput.selectionStart;
      const val = fcOutlineInput.value;
      const lineStart = val.lastIndexOf('\n', s - 1) + 1;
      if (e.shiftKey) {
        if (val.slice(lineStart, lineStart + 2) === '  ') {
          fcOutlineInput.value = val.slice(0, lineStart) + val.slice(lineStart + 2);
          fcOutlineInput.selectionStart = fcOutlineInput.selectionEnd = Math.max(lineStart, s - 2);
        }
      } else {
        fcOutlineInput.value = val.slice(0, lineStart) + '  ' + val.slice(lineStart);
        fcOutlineInput.selectionStart = fcOutlineInput.selectionEnd = s + 2;
      }
      syncOutlineToMermaid();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const s = fcOutlineInput.selectionStart;
      const val = fcOutlineInput.value;
      const lineStart = val.lastIndexOf('\n', s - 1) + 1;
      const indentMatch = val.slice(lineStart, s).match(/^(\s*)/);
      const indent = indentMatch ? indentMatch[1] : '';
      const insert = `\n${indent}- `;
      fcOutlineInput.value = val.slice(0, s) + insert + val.slice(fcOutlineInput.selectionEnd);
      fcOutlineInput.selectionStart = fcOutlineInput.selectionEnd = s + insert.length;
      syncOutlineToMermaid();
    }
  });

  document.getElementById('btnFcAddStep')?.addEventListener('click', () => {
    if (!fcOutlineInput) return;
    const prefix = fcOutlineInput.value.trim() ? '\n' : '';
    fcOutlineInput.value += `${prefix}- Next Step`;
    syncOutlineToMermaid();
    fcOutlineInput.focus();
  });

  document.getElementById('btnFcAddSubStep')?.addEventListener('click', () => {
    if (!fcOutlineInput) return;
    const lines = fcOutlineInput.value.split('\n');
    const last = lines[lines.length - 1] || '';
    const indent = (last.match(/^(\s*)/)?.[1] || '') + '  ';
    const prefix = fcOutlineInput.value.trim() ? '\n' : '';
    fcOutlineInput.value += `${prefix}${indent}- Sub-step`;
    syncOutlineToMermaid();
    fcOutlineInput.focus();
  });

  function renderFormulaPalette(cat) {
    const items = FORMULA_CATEGORIES[cat] || [];
    fbPalette.innerHTML = '';
    items.forEach(item => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'fb-btn';
      btn.innerHTML = `<span>${R.escapeHtml(item.label)}</span><span class="fb-sub">${R.escapeHtml(item.sub)}</span>`;
      btn.addEventListener('click', () => {
        if (visualMathField && typeof visualMathField.insert === 'function' && visualMathFieldWrap.style.display !== 'none') {
          if (item.replace) visualMathField.value = item.tex;
          else visualMathField.insert(item.tex, { selectionMode: 'placeholder' });
          visualMathField.focus();
          modalTextarea.value = visualMathField.value;
          modalTextarea.dispatchEvent(new Event('input'));
          return;
        }
        if (item.replace) modalTextarea.value = item.tex;
        else {
          const s = modalTextarea.selectionStart ?? modalTextarea.value.length;
          const end = modalTextarea.selectionEnd ?? modalTextarea.value.length;
          modalTextarea.value = modalTextarea.value.slice(0, s) + item.tex + modalTextarea.value.slice(end);
        }
        modalTextarea.focus();
        modalTextarea.dispatchEvent(new Event('input'));
      });
      fbPalette.appendChild(btn);
    });
  }

  fbTabs?.querySelectorAll('.fb-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      fbTabs.querySelectorAll('.fb-tab').forEach(t => {
        t.classList.remove('active');
        t.setAttribute('aria-selected', 'false');
      });
      tab.classList.add('active');
      tab.setAttribute('aria-selected', 'true');
      renderFormulaPalette(tab.dataset.cat);
    });
  });

  btnToggleMathVkbd?.addEventListener('click', () => {
    if (window.mathVirtualKeyboard) {
      window.mathVirtualKeyboard.visible = !window.mathVirtualKeyboard.visible;
      visualMathField?.focus();
    } else {
      showToast('Math virtual keypad unavailable offline');
    }
  });

  function openModal(opts) {
    lastFocusedBeforeModal = document.activeElement;
    currentModalMode = opts.mode;
    modalCallbacks = { onSave: opts.onSave || null, onDelete: opts.onDelete || null };

    formulaModeRow.style.display = 'none';
    formulaBuilderWrap.style.display = 'none';
    if (visualMathFieldWrap) visualMathFieldWrap.style.display = 'none';
    flowchartBuilderWrap.style.display = 'none';
    modalSelectWrap.style.display = 'none';
    modalPrimaryWrap.style.display = 'none';
    modalTextareaWrap.style.display = 'block';
    modalExtraWrap.style.display = 'none';
    modalConfirmMsg.style.display = 'none';
    modalPreview.style.display = 'none';
    showModalError('');
    modalDeleteBtn.style.display = opts.onDelete ? 'inline-flex' : 'none';
    modalSaveBtn.textContent = 'Apply';
    modalTextarea.oninput = null;
    modalExtraInput.oninput = null;
    if (visualMathField) visualMathField.oninput = null;

    modalTextarea.value = opts.value || '';
    modalPrimary.value = opts.primary || '';
    modalExtraInput.value = opts.extra || '';

    if (opts.mode === 'math-inline' || opts.mode === 'math-block') {
      activeFormulaMode = opts.mode === 'math-inline' ? 'inline' : 'block';
      modalTitle.textContent = 'Equation Studio';
      modalLabel.textContent = 'Generated LaTeX Code (Two-way sync)';
      formulaModeRow.style.display = 'flex';
      formulaBuilderWrap.style.display = 'block';
      if (visualMathFieldWrap) visualMathFieldWrap.style.display = 'block';
      renderFormulaPalette(fbTabs.querySelector('.fb-tab.active')?.dataset.cat || 'structures');

      const tagMatch = modalTextarea.value.match(/\\tag\{([^}]*)\}\s*$/);
      if (tagMatch) {
        modalExtraInput.value = tagMatch[1];
        modalTextarea.value = modalTextarea.value.replace(/\\tag\{[^}]*\}\s*$/, '').trim();
      }

      const updateFormulaModeUI = () => {
        const isBlock = activeFormulaMode === 'block';
        btnFormulaDisplay.classList.toggle('active', isBlock);
        btnFormulaInline.classList.toggle('active', !isBlock);
        modalExtraWrap.style.display = isBlock ? 'block' : 'none';
        modalExtraLabel.textContent = 'Equation Number (Optional, e.g. 1)';
        modalExtraInput.placeholder = 'e.g. 1';
      };

      const refreshMath = (fromVisual = false) => {
        const isBlock = activeFormulaMode === 'block';
        if (fromVisual && visualMathField) {
          modalTextarea.value = visualMathField.value;
        } else if (!fromVisual && visualMathField && typeof visualMathField.setValue === 'function') {
          visualMathField.setValue(modalTextarea.value, { silenceNotifications: true });
        }
        const tag = isBlock && modalExtraInput.value.trim() ? ` \\tag{${modalExtraInput.value.trim()}}` : '';
        const tex = (modalTextarea.value.trim() || '\\text{Type or click symbols above...}') + tag;
        renderKaTeXSafe(modalPreview, tex, isBlock);
      };

      btnFormulaDisplay.onclick = () => { activeFormulaMode = 'block'; updateFormulaModeUI(); refreshMath(false); };
      btnFormulaInline.onclick = () => { activeFormulaMode = 'inline'; updateFormulaModeUI(); refreshMath(false); };
      updateFormulaModeUI();

      if (visualMathField) visualMathField.value = modalTextarea.value;
      modalPreview.style.display = 'block';
      refreshMath(false);
      if (visualMathField) visualMathField.oninput = () => refreshMath(true);
      modalTextarea.oninput = () => refreshMath(false);
      modalExtraInput.oninput = () => refreshMath(false);
    } else if (opts.mode === 'mermaid') {
      modalTitle.textContent = 'Visual Flowchart & Diagram Builder';
      modalLabel.textContent = 'Generated Mermaid Code (Editable)';
      flowchartBuilderWrap.style.display = 'block';
      mermaidTemplatePalette.innerHTML = '';
      MERMAID_PRESETS.forEach(p => {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'fb-btn';
        b.textContent = p.label;
        b.addEventListener('click', () => {
          fcDirectionSelect.value = p.dir;
          if (fcOutlineInput) fcOutlineInput.value = p.outline;
          syncOutlineToMermaid();
        });
        mermaidTemplatePalette.appendChild(b);
      });

      if (fcCustomNotice) fcCustomNotice.style.display = 'none';
      if (!modalTextarea.value.trim()) {
        const p = MERMAID_PRESETS[0];
        fcDirectionSelect.value = p.dir;
        if (fcOutlineInput) fcOutlineInput.value = p.outline;
        syncOutlineToMermaid();
      } else {
        if (fcOutlineInput) fcOutlineInput.value = MERMAID_PRESETS[0].outline;
        if (fcCustomNotice) {
          fcCustomNotice.textContent = 'Edit the nested bullet outline above to generate a new flowchart, or edit the Mermaid code directly below.';
          fcCustomNotice.style.display = 'block';
        }
      }

      modalPreview.style.display = 'block';
      const renderMmdPrev = async () => {
        modalPreview.innerHTML = '';
        if (!window.mermaid) {
          modalPreview.textContent = 'Mermaid library unavailable.';
          return;
        }
        try {
          const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
          window.mermaid.initialize({ startOnLoad: false, theme: isDark ? 'dark' : 'neutral', securityLevel: 'strict', fontFamily: 'IBM Plex Mono, monospace' });
          const { svg } = await window.mermaid.render(`mmd-m-${makeId('g')}`, modalTextarea.value.trim() || 'flowchart LR\nA-->B');
          modalPreview.innerHTML = svg;
          showModalError('');
        } catch (err) {
          showModalError(`Diagram syntax error: ${err?.message || 'Invalid diagram'}`);
        }
      };
      if (!modalTextarea.value.trim()) generateMermaidFromFlowchart();
      else renderMmdPrev();
      modalTextarea.oninput = renderMmdPrev;
    } else if (opts.mode === 'link') {
      modalTitle.textContent = 'Insert Hyperlink';
      modalPrimaryWrap.style.display = 'block';
      modalPrimaryLabel.textContent = 'Link Display Text';
      modalLabel.textContent = 'Destination URL (https://, http://, mailto:, or #anchor)';
    } else if (opts.mode === 'callout') {
      modalTitle.textContent = 'Insert Scientific Callout';
      modalSelectWrap.style.display = 'block';
      modalSelectLabel.textContent = 'Callout Type';
      modalSelect.innerHTML = ['ABSTRACT', 'THEOREM', 'DEFINITION', 'NOTE', 'TIP', 'WARNING', 'CAUTION', 'IMPORTANT']
        .map(t => `<option value="${t.toLowerCase()}" ${opts.selectValue === t.toLowerCase() ? 'selected' : ''}>${t}</option>`).join('');
      modalPrimaryWrap.style.display = 'block';
      modalPrimaryLabel.textContent = 'Callout Header Title';
      modalLabel.textContent = 'Callout Body';
      modalSelect.onchange = () => { modalPrimary.value = modalSelect.value.toUpperCase(); };
    } else if (opts.mode === 'footnote') {
      modalTitle.textContent = 'Citation / Footnote';
      modalLabel.textContent = 'Reference Text';
    } else if (opts.mode === 'confirm-reset' || opts.mode === 'confirm-action') {
      modalTitle.textContent = opts.title || 'Confirm Action';
      modalTextareaWrap.style.display = 'none';
      modalConfirmMsg.style.display = 'block';
      modalConfirmMsg.textContent = opts.message || 'Are you sure?';
      modalSaveBtn.textContent = opts.confirmLabel || 'Confirm';
    }

    modalBackdrop.classList.add('open');
    if (visualMathFieldWrap && visualMathFieldWrap.style.display !== 'none' && visualMathField) visualMathField.focus();
    else if (modalPrimaryWrap.style.display !== 'none') modalPrimary.focus();
    else if (modalTextareaWrap.style.display !== 'none') modalTextarea.focus();
    else modalSaveBtn.focus();
  }

  function closeModal() {
    modalBackdrop.classList.remove('open');
    if (lastFocusedBeforeModal && typeof lastFocusedBeforeModal.focus === 'function') {
      lastFocusedBeforeModal.focus();
    }
  }

  trapFocusInModal(modalBackdrop, closeModal);
  document.getElementById('sciModalClose')?.addEventListener('click', closeModal);
  document.getElementById('sciModalCancel')?.addEventListener('click', closeModal);
  modalBackdrop?.addEventListener('click', (e) => { if (e.target === modalBackdrop) closeModal(); });

  modalDeleteBtn?.addEventListener('click', () => {
    modalCallbacks.onDelete?.();
    closeModal();
  });

  modalSaveBtn?.addEventListener('click', () => {
    if (currentModalMode === 'confirm-reset' || currentModalMode === 'confirm-action') {
      modalCallbacks.onSave?.();
      closeModal();
      return;
    }

    let val = modalTextarea.value.trim();
    if (!val) {
      showModalError('Please enter a value before applying.');
      return;
    }

    if (currentModalMode === 'link') {
      const safe = R.sanitizeUrl(val, { allowDataImage: false });
      if (!safe) {
        showModalError('Invalid or unsafe URL protocol. Use https://, http://, mailto:, or #anchor.');
        return;
      }
      val = safe;
    }

    if ((currentModalMode === 'math-block' || currentModalMode === 'math-inline') && activeFormulaMode === 'block' && modalExtraInput.value.trim()) {
      val = `${val} \\tag{${modalExtraInput.value.trim()}}`;
    }

    modalCallbacks.onSave?.(val, modalExtraInput.value.trim(), modalPrimary.value.trim(), modalSelect.value, activeFormulaMode);
    closeModal();
  });

  /* ========================================================================
     TOOLBAR, FLOATING SELECTION BAR & SLASH COMMAND MENU
     ======================================================================== */
  function triggerInsertAction(actionId) {
    const actions = {
      'h1': () => { restoreSelection(); document.execCommand('formatBlock', false, 'H1'); onVisualEdited(); },
      'h2': () => { restoreSelection(); document.execCommand('formatBlock', false, 'H2'); onVisualEdited(); },
      'h3': () => { restoreSelection(); document.execCommand('formatBlock', false, 'H3'); onVisualEdited(); },
      'h4': () => { restoreSelection(); document.execCommand('formatBlock', false, 'H4'); onVisualEdited(); },
      'ul': () => { restoreSelection(); document.execCommand('insertUnorderedList', false, null); onVisualEdited(); },
      'ol': () => { restoreSelection(); document.execCommand('insertOrderedList', false, null); onVisualEdited(); },
      'task': () => {
        const ul = document.createElement('ul');
        ul.innerHTML = '<li><input type="checkbox" /> Task item</li>';
        insertBlockAtSelection(ul);
      },
      'formula': () => openModal({
        mode: 'math-block',
        value: '',
        onSave: (tex, _, __, ___, fMode) => {
          if (fMode === 'inline') insertInlineAtSelection(createInlineMathSpan(tex));
          else insertBlockAtSelection(createDisplayMathWidget(tex));
        }
      }),
      'code': () => insertBlockAtSelection(createCodeWidget('python', '# Write code here\n')),
      'mermaid': () => openModal({
        mode: 'mermaid',
        value: '',
        onSave: (src) => insertBlockAtSelection(createCodeWidget('mermaid', src))
      }),
      'callout': () => openModal({
        mode: 'callout',
        selectValue: 'abstract',
        primary: 'ABSTRACT',
        value: 'Write your summary, theorem, or note here...',
        onSave: (bodyText, _, title, calloutType) => {
          const type = calloutType || 'note';
          insertBlockAtSelection(createCalloutWidget(type, title || type.toUpperCase(), `<p>${R.escapeHtml(bodyText)}</p>`));
        }
      }),
      'details': () => insertBlockAtSelection(createDetailsWidget('Expand Derivation', '<p>Write derivation steps here...</p>')),
      'table': () => {
        const table = document.createElement('table');
        table.innerHTML = `
          <thead><tr><th>Column 1</th><th>Column 2</th><th>Column 3</th></tr></thead>
          <tbody>
            <tr><td>Data</td><td>Data</td><td>Data</td></tr>
            <tr><td>Data</td><td>Data</td><td>Data</td></tr>
          </tbody>
        `;
        insertBlockAtSelection(createTableWidget(table));
      },
      'cite': () => openModal({
        mode: 'footnote',
        value: '',
        onSave: (citation) => {
          const id = String(document.querySelectorAll('.ve-fn-badge').length + 1);
          const badge = document.createElement('sup');
          badge.className = 've-fn-badge';
          badge.dataset.fnId = id;
          badge.dataset.fnText = citation;
          badge.textContent = `[${id}]`;
          bindFootnoteBadge(badge);
          insertInlineAtSelection(badge);
        }
      }),
      'toc': () => insertBlockAtSelection(createTocWidget())
    };
    actions[actionId]?.();
  }

  document.getElementById('btnUndo')?.addEventListener('click', undo);
  document.getElementById('btnRedo')?.addEventListener('click', redo);

  document.querySelectorAll('[data-cmd]').forEach(btn => {
    btn.addEventListener('mousedown', saveSelection);
    btn.addEventListener('click', () => {
      const cmd = btn.dataset.cmd;
      const val = btn.dataset.val || null;
      restoreSelection();
      if (cmd === 'highlight') {
        const sel = window.getSelection();
        const mark = document.createElement('mark');
        mark.textContent = sel && !sel.isCollapsed ? sel.toString() : 'highlighted';
        insertInlineAtSelection(mark);
        return;
      }
      if (cmd === 'inlineCode') {
        const sel = window.getSelection();
        const code = document.createElement('code');
        code.textContent = sel && !sel.isCollapsed ? sel.toString() : 'code';
        insertInlineAtSelection(code);
        return;
      }
      if (cmd === 'taskList') { triggerInsertAction('task'); return; }
      document.execCommand(cmd, false, val);
      onVisualEdited();
    });
  });

  document.getElementById('btnInsertLink')?.addEventListener('mousedown', saveSelection);
  document.getElementById('btnInsertLink')?.addEventListener('click', () => {
    const selectedText = savedRange ? savedRange.toString() : '';
    openModal({
      mode: 'link',
      primary: selectedText || 'Reference Link',
      value: 'https://',
      onSave: (url, _, label) => {
        const a = document.createElement('a');
        a.href = url;
        a.textContent = label || url;
        if (/^https?:\/\//i.test(url)) {
          a.target = '_blank';
          a.rel = 'noopener noreferrer';
        }
        insertInlineAtSelection(a);
      }
    });
  });

  const toolbarBindings = {
    btnInsertFormula: 'formula',
    btnInsertCodeBlock: 'code',
    btnInsertMermaid: 'mermaid',
    btnInsertCallout: 'callout',
    btnInsertDetails: 'details',
    btnInsertTable: 'table',
    btnInsertFootnote: 'cite',
    btnInsertToc: 'toc'
  };
  Object.entries(toolbarBindings).forEach(([btnId, act]) => {
    const el = document.getElementById(btnId);
    el?.addEventListener('mousedown', saveSelection);
    el?.addEventListener('click', () => triggerInsertAction(act));
  });

  function hideFloatingSelBar() { floatingSelBar?.classList.remove('open'); }

  function updateFloatingSelBar() {
    if (!floatingSelBar || currentMode !== 'visual') return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed || !visualEditor.contains(sel.anchorNode)) {
      hideFloatingSelBar();
      return;
    }
    const anchorEl = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentElement;
    if (anchorEl?.closest('.ve-widget')) { hideFloatingSelBar(); return; }
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    if (!rect.width && !rect.height) { hideFloatingSelBar(); return; }
    floatingSelBar.style.left = `${Math.max(12, Math.min(window.innerWidth - 310, rect.left + rect.width / 2 - 140))}px`;
    floatingSelBar.style.top = `${Math.max(56, rect.top - 44)}px`;
    floatingSelBar.classList.add('open');
  }

  document.addEventListener('selectionchange', () => {
    if (currentMode === 'visual') updateFloatingSelBar();
    else hideFloatingSelBar();
  }, { signal });

  floatingSelBar?.querySelectorAll('[data-fcmd]').forEach(btn => {
    btn.addEventListener('mousedown', (e) => { e.preventDefault(); saveSelection(); });
    btn.addEventListener('click', () => {
      const fcmd = btn.dataset.fcmd;
      restoreSelection();
      const sel = window.getSelection();
      const selectedTxt = sel ? sel.toString() : '';

      if (fcmd === 'highlight') {
        const mark = document.createElement('mark');
        mark.textContent = selectedTxt || 'highlighted';
        insertInlineAtSelection(mark);
      } else if (fcmd === 'inlineCode') {
        const code = document.createElement('code');
        code.textContent = selectedTxt || 'code';
        insertInlineAtSelection(code);
      } else if (fcmd === 'link') {
        document.getElementById('btnInsertLink')?.click();
      } else if (fcmd === 'toMath') {
        openModal({
          mode: 'math-inline',
          value: selectedTxt.trim(),
          onSave: (tex, _, __, ___, fMode) => {
            if (fMode === 'block') insertBlockAtSelection(createDisplayMathWidget(tex));
            else insertInlineAtSelection(createInlineMathSpan(tex));
          }
        });
      } else {
        document.execCommand(fcmd, false, null);
        onVisualEdited();
      }
      hideFloatingSelBar();
    });
  });

  // Slash Menu
  const SLASH_ITEMS = [
    { id: 'formula', icon: 'bi-calculator', title: 'Formula / Equation', desc: 'Visual math studio (Inline or Display)' },
    { id: 'mermaid', icon: 'bi-diagram-3', title: 'Flowchart / Diagram', desc: 'Visual step-by-step flowchart builder' },
    { id: 'h1', icon: 'bi-type-h1', title: 'Main Title (H1)', desc: 'Top-level article heading' },
    { id: 'h2', icon: 'bi-type-h2', title: 'Section Heading (H2)', desc: 'Major article section' },
    { id: 'h3', icon: 'bi-type-h3', title: 'Subsection (H3)', desc: 'Nested section heading' },
    { id: 'h4', icon: 'bi-type', title: 'Minor Heading (H4)', desc: 'Sub-topic heading' },
    { id: 'code', icon: 'bi-code-square', title: 'Code Block', desc: 'Syntax-highlighted source code' },
    { id: 'callout', icon: 'bi-infinity', title: 'Callout Box', desc: 'Abstract, Theorem, Note, or Warning' },
    { id: 'details', icon: 'bi-caret-down-square', title: 'Collapsible Derivation', desc: 'Expandable proof or extra notes' },
    { id: 'table', icon: 'bi-table', title: 'Data Table', desc: 'Editable rows and columns' },
    { id: 'task', icon: 'bi-check2-square', title: 'Checklist', desc: 'Interactive task list' },
    { id: 'cite', icon: 'bi-journal-bookmark', title: 'Citation Footnote', desc: 'Academic reference badge' },
    { id: 'toc', icon: 'bi-list-nested', title: 'Table of Contents', desc: 'Auto-generated from headings' }
  ];

  let slashActiveIdx = 0;
  let slashFiltered = [];
  let slashTextNode = null;
  let slashStartOffset = 0;

  function closeSlashMenu() {
    slashMenu.classList.remove('open');
    visualEditor.removeAttribute('aria-activedescendant');
    slashTextNode = null;
  }

  function updateSlashActiveUI() {
    slashMenu.querySelectorAll('.slash-item').forEach((el, i) => {
      const active = i === slashActiveIdx;
      el.classList.toggle('active', active);
      el.setAttribute('aria-selected', String(active));
      if (active) visualEditor.setAttribute('aria-activedescendant', el.id);
    });
  }

  function renderSlashMenu(query) {
    const q = query.toLowerCase();
    slashFiltered = SLASH_ITEMS.filter(it => it.title.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q));
    if (!slashFiltered.length) { closeSlashMenu(); return; }
    slashActiveIdx = 0;
    slashMenu.innerHTML = slashFiltered.map((it, idx) => `
      <button type="button" id="slash-opt-${idx}" role="option" aria-selected="${idx === 0}" class="slash-item ${idx === 0 ? 'active' : ''}" data-slash-idx="${idx}">
        <i class="bi ${it.icon}" aria-hidden="true"></i>
        <span class="slash-item-text">
          <span class="slash-item-title">${it.title}</span>
          <span class="slash-item-desc">${it.desc}</span>
        </span>
      </button>
    `).join('');

    slashMenu.querySelectorAll('.slash-item').forEach(btn => {
      btn.addEventListener('mousedown', (e) => { e.preventDefault(); executeSlashSelection(Number(btn.dataset.slashIdx)); });
    });
    updateSlashActiveUI();
  }

  function executeSlashSelection(idx) {
    const item = slashFiltered[idx];
    if (!item) return;
    if (slashTextNode) {
      const sel = window.getSelection();
      const range = document.createRange();
      range.setStart(slashTextNode, slashStartOffset);
      range.setEnd(slashTextNode, sel.focusOffset);
      range.deleteContents();
      sel.removeAllRanges();
      sel.addRange(range);
      saveSelection();
    }
    closeSlashMenu();
    triggerInsertAction(item.id);
  }

  visualEditor.addEventListener('keyup', () => {
    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !sel.isCollapsed) { closeSlashMenu(); return; }
    const node = sel.anchorNode;
    if (!node || node.nodeType !== 3 || node.parentElement.closest('.ve-widget, .ve-callout-edit, .ve-details-edit')) {
      closeSlashMenu();
      return;
    }
    const textBefore = node.nodeValue.slice(0, sel.anchorOffset);
    const match = textBefore.match(/(?:^|\s)\/([a-z0-9-]*)$/i);
    if (!match) { closeSlashMenu(); return; }
    slashTextNode = node;
    slashStartOffset = textBefore.lastIndexOf('/');
    const rect = sel.getRangeAt(0).getBoundingClientRect();
    slashMenu.style.left = `${Math.min(window.innerWidth - 300, Math.max(12, rect.left))}px`;
    slashMenu.style.top = `${Math.min(window.innerHeight - 330, rect.bottom + 6)}px`;
    renderSlashMenu(match[1]);
    slashMenu.classList.add('open');
  });

  visualEditor.addEventListener('keydown', (e) => {
    if (slashMenu.classList.contains('open')) {
      if (e.key === 'Escape') { e.preventDefault(); closeSlashMenu(); return; }
      if (e.key === 'ArrowDown') { e.preventDefault(); slashActiveIdx = (slashActiveIdx + 1) % slashFiltered.length; updateSlashActiveUI(); return; }
      if (e.key === 'ArrowUp') { e.preventDefault(); slashActiveIdx = (slashActiveIdx - 1 + slashFiltered.length) % slashFiltered.length; updateSlashActiveUI(); return; }
      if (e.key === 'Enter') { e.preventDefault(); executeSlashSelection(slashActiveIdx); return; }
    }

    const sel = window.getSelection();
    if (!sel || !sel.rangeCount || !sel.isCollapsed) return;
    const node = sel.anchorNode;
    if (!node || node.nodeType !== 3) return;
    const block = node.parentElement?.closest('p, div');
    if (!block || block.closest('.ve-widget, .ve-callout-edit, .ve-details-edit')) return;
    const textBefore = node.nodeValue.slice(0, sel.anchorOffset);

    if (e.key === ' ') {
      const rules = [
        { re: /^#$/, fn: () => document.execCommand('formatBlock', false, 'H1') },
        { re: /^##$/, fn: () => document.execCommand('formatBlock', false, 'H2') },
        { re: /^###$/, fn: () => document.execCommand('formatBlock', false, 'H3') },
        { re: /^####$/, fn: () => document.execCommand('formatBlock', false, 'H4') },
        { re: /^>$/, fn: () => document.execCommand('formatBlock', false, 'BLOCKQUOTE') },
        { re: /^[-*]$/, fn: () => document.execCommand('insertUnorderedList', false, null) },
        { re: /^1\.$/, fn: () => document.execCommand('insertOrderedList', false, null) },
        { re: /^\[([ xX]?)\]$/, fn: (m) => {
          const ul = document.createElement('ul');
          ul.innerHTML = `<li><input type="checkbox" ${m[1].toLowerCase() === 'x' ? 'checked' : ''} /> <br></li>`;
          block.replaceWith(ul);
        }}
      ];
      for (const rule of rules) {
        const m = textBefore.match(rule.re);
        if (m) {
          e.preventDefault();
          const range = document.createRange();
          range.setStart(node, 0);
          range.setEnd(node, sel.anchorOffset);
          range.deleteContents();
          rule.fn(m);
          onVisualEdited();
          return;
        }
      }
    }

    if (e.key === 'Enter') {
      const line = block.textContent.trim();
      if (line === '---') {
        e.preventDefault();
        const hr = document.createElement('hr');
        block.replaceWith(hr);
        const p = document.createElement('p');
        p.innerHTML = '<br>';
        hr.after(p);
        onVisualEdited();
      } else if (line === '$$') {
        e.preventDefault();
        block.innerHTML = '<br>';
        saveSelection();
        triggerInsertAction('formula');
      } else if (/^```([\w-]*)$/.test(line)) {
        e.preventDefault();
        const lang = (line.match(/^```([\w-]*)$/)?.[1] || 'python').toLowerCase();
        const widget = createCodeWidget(lang, '');
        block.replaceWith(widget);
        widget.querySelector('textarea')?.focus();
        onVisualEdited();
      }
    }
  });

  /* ========================================================================
     FIND & REPLACE
     ======================================================================== */
  const findBar = document.getElementById('findReplaceBar');
  const findQueryInput = document.getElementById('findQueryInput');
  const replaceValueInput = document.getElementById('replaceValueInput');
  const findResultStat = document.getElementById('findResultStat');
  let lastFindOffset = 0;

  function openFindBar() { findBar.style.display = 'flex'; findQueryInput.focus(); }
  document.getElementById('btnOpenFind')?.addEventListener('click', openFindBar);
  document.getElementById('btnCloseFind')?.addEventListener('click', () => { findBar.style.display = 'none'; });

  document.getElementById('btnFindNext')?.addEventListener('click', () => {
    const q = findQueryInput.value;
    if (!q) return;
    if (currentMode !== 'code') switchMode('code');
    const text = rawCodeArea.value;
    let idx = text.indexOf(q, lastFindOffset);
    if (idx === -1) idx = text.indexOf(q, 0);
    if (idx === -1) { findResultStat.textContent = '0 matches'; return; }
    rawCodeArea.focus();
    rawCodeArea.setSelectionRange(idx, idx + q.length);
    lastFindOffset = idx + q.length;
    findResultStat.textContent = `${text.split(q).length - 1} match(es)`;
  });

  document.getElementById('btnReplaceOne')?.addEventListener('click', () => {
    const q = findQueryInput.value;
    if (!q) return;
    if (currentMode !== 'code') switchMode('code');
    if (rawCodeArea.value.slice(rawCodeArea.selectionStart, rawCodeArea.selectionEnd) === q) {
      const s = rawCodeArea.selectionStart;
      rawCodeArea.value = rawCodeArea.value.slice(0, s) + replaceValueInput.value + rawCodeArea.value.slice(rawCodeArea.selectionEnd);
      docState.markdown = rawCodeArea.value;
      codeChangedSinceVisual = true;
      scheduleCodeLivePreview();
      setStatus(true);
      lastFindOffset = s + replaceValueInput.value.length;
    }
    document.getElementById('btnFindNext')?.click();
  });

  document.getElementById('btnReplaceAll')?.addEventListener('click', () => {
    const q = findQueryInput.value;
    if (!q) return;
    if (currentMode === 'visual' && visualDirty) flushVisualToCanonical();
    const parts = docState.markdown.split(q);
    const count = parts.length - 1;
    if (count === 0) { findResultStat.textContent = '0 matches'; return; }
    docState.markdown = parts.join(replaceValueInput.value);
    rawCodeArea.value = docState.markdown;
    loadMarkdownIntoVisual(docState.markdown);
    if (currentMode === 'code') scheduleCodeLivePreview();
    if (currentMode === 'present') renderPresentMode();
    updateWordCountUI(docState.markdown);
    setStatus(true);
    findResultStat.textContent = `Replaced ${count}`;
    showToast(`Replaced ${count} occurrence(s)`);
  });

  /* ========================================================================
     METADATA, TAGS, COVER URL, VALIDATION & SYNC TO UI
     ======================================================================== */
  function validateMetadata() {
    const warnings = [];
    if (!docState.title.trim()) warnings.push('Title is empty.');
    if (docState.authorUrl.trim() && !R.sanitizeUrl(docState.authorUrl, { allowDataImage: false })) {
      warnings.push('Author Profile URL has an invalid protocol.');
    }
    if (docState.coverUrl.trim() && !R.sanitizeUrl(docState.coverUrl, { allowDataImage: true })) {
      warnings.push('Top Image URL has an invalid protocol.');
    }
    metaValidationMsg.textContent = warnings.join(' ');
  }

  function addHeroTag(label) {
    const clean = label.trim();
    if (!clean || docState.tags.some(t => t.toLowerCase() === clean.toLowerCase())) return;
    docState.tags.push(clean);
    renderTagPills();
    setStatus(true);
    scheduleHistorySnapshot();
  }

  function renderTagPills() {
    tagsContainer.querySelectorAll('.hero-tag-pill').forEach(p => p.remove());
    (docState.tags || []).forEach((tag, idx) => {
      const pill = document.createElement('span');
      pill.className = 'hero-tag-pill';
      pill.dataset.tag = tag;
      const rmBtn = document.createElement('button');
      rmBtn.type = 'button';
      rmBtn.className = 'hero-tag-remove';
      rmBtn.setAttribute('aria-label', `Remove tag ${tag}`);
      rmBtn.innerHTML = '&times;';
      rmBtn.addEventListener('click', () => {
        docState.tags.splice(idx, 1);
        renderTagPills();
        setStatus(true);
        scheduleHistorySnapshot();
      });
      pill.appendChild(document.createTextNode(`${tag} `));
      pill.appendChild(rmBtn);
      tagsContainer.insertBefore(pill, tagAddInput);
    });
  }

  function updateHeroCoverPreview() {
    const safe = docState.coverUrl ? R.resolveAssetUrl(docState.coverUrl, ASSET_BASE) : '';
    if (safe) {
      heroBannerImg.style.display = 'block';
      heroBannerImg.src = safe;
      if (btnResetCover) btnResetCover.style.display = 'inline-flex';
    } else {
      heroBannerImg.style.display = 'none';
      heroBannerImg.removeAttribute('src');
      if (btnResetCover) btnResetCover.style.display = 'none';
    }
  }

  function compressCoverDataUrl(dataUrl, callback) {
    if (typeof Image === 'undefined' || typeof document === 'undefined' || !String(dataUrl).startsWith('data:image/')) {
      callback(dataUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const maxW = 1200;
        const scale = img.width > maxW ? (maxW / img.width) : 1;
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          callback(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/webp', 0.78);
        callback(compressed && compressed.startsWith('data:image/') && compressed.length < dataUrl.length ? compressed : dataUrl);
      } catch (_) {
        callback(dataUrl);
      }
    };
    img.onerror = () => callback(dataUrl);
    img.src = dataUrl;
  }

  function handleCoverImageFile(file) {
    if (!file) return;
    if (!/^image\/(png|jpeg|webp|gif|avif)$/i.test(file.type)) {
      showToast('Unsupported cover format. Use PNG, JPEG, WebP, GIF, or AVIF.');
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      showToast(`Cover image exceeds 2 MB (${(file.size / (1024 * 1024)).toFixed(2)} MB).`);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => showToast('Failed to read cover image file.');
    reader.onload = (evt) => {
      const rawDataUrl = String(evt.target.result || '');
      compressCoverDataUrl(rawDataUrl, (finalUrl) => {
        docState.coverUrl = finalUrl;
        coverUrlInput.value = '[Uploaded Cover Image]';
        updateHeroCoverPreview();
        validateMetadata();
        setStatus(true);
        scheduleHistorySnapshot();
        showToast('Top cover image updated');
      });
    };
    reader.readAsDataURL(file);
  }

  function syncDocToUI(opts = {}) {
    titleInput.value = docState.title || '';
    authorInput.value = docState.author || '';
    authorUrlInput.value = docState.authorUrl || '';
    dateInput.value = docState.date || getTodayFormatted();
    coverUrlInput.value = docState.coverUrl?.startsWith('data:') ? '[Uploaded Cover Image]' : (docState.coverUrl || '');
    if (docState.domainToken) {
      domainSelect.value = docState.domainToken;
      shell.style.setProperty('--g-domain', docState.domainToken);
    }
    updateHeroCoverPreview();
    renderTagPills();
    rawCodeArea.value = docState.markdown || '';
    if (opts.reloadVisual) loadMarkdownIntoVisual(docState.markdown || '');
    if (currentMode === 'code') scheduleCodeLivePreview();
    if (currentMode === 'present') renderPresentMode();
    updateWordCountUI(docState.markdown || '');
    validateMetadata();
  }

  tagAddInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addHeroTag(tagAddInput.value.replace(/,/g, ''));
      tagAddInput.value = '';
    }
  });

  titleInput?.addEventListener('input', () => { docState.title = titleInput.value; validateMetadata(); setStatus(true); scheduleHistorySnapshot(); });
  authorInput?.addEventListener('input', () => { docState.author = authorInput.value; setStatus(true); scheduleHistorySnapshot(); });
  authorUrlInput?.addEventListener('input', () => { docState.authorUrl = authorUrlInput.value; validateMetadata(); setStatus(true); scheduleHistorySnapshot(); });
  dateInput?.addEventListener('input', () => { docState.date = dateInput.value; setStatus(true); scheduleHistorySnapshot(); });
  coverUrlInput?.addEventListener('input', () => {
    const val = coverUrlInput.value.trim();
    if (val === '[Uploaded Cover Image]') return;
    docState.coverUrl = val;
    updateHeroCoverPreview();
    validateMetadata();
    setStatus(true);
  });

  btnUploadCover?.addEventListener('click', () => coverFileInput?.click());
  coverFileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    coverFileInput.value = '';
    handleCoverImageFile(file);
  });

  btnResetCover?.addEventListener('click', () => {
    docState.coverUrl = '';
    coverUrlInput.value = '';
    updateHeroCoverPreview();
    validateMetadata();
    setStatus(true);
    showToast('Top cover image removed');
  });

  // Drag & Drop Cover Image onto Hero Banner
  heroHeader?.addEventListener('dragover', (e) => {
    if (draggedBlock) return; // ignore internal block drag
    e.preventDefault();
    heroHeader.classList.add('is-cover-dragover');
  });
  heroHeader?.addEventListener('dragleave', (e) => {
    if (!heroHeader.contains(e.relatedTarget)) {
      heroHeader.classList.remove('is-cover-dragover');
    }
  });
  heroHeader?.addEventListener('drop', (e) => {
    if (draggedBlock) return;
    e.preventDefault();
    heroHeader.classList.remove('is-cover-dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) {
      handleCoverImageFile(file);
      return;
    }
    const droppedUrl = (e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain') || '').trim();
    if (droppedUrl && R.sanitizeUrl(droppedUrl, { allowDataImage: true })) {
      docState.coverUrl = droppedUrl;
      coverUrlInput.value = droppedUrl;
      updateHeroCoverPreview();
      validateMetadata();
      setStatus(true);
      showToast('Top cover image URL set');
    }
  });
  domainSelect?.addEventListener('change', () => {
    docState.domainToken = domainSelect.value;
    shell.style.setProperty('--g-domain', docState.domainToken);
    setStatus(true);
    scheduleHistorySnapshot();
  });

  /* ========================================================================
     IMPORT / COPY / EXPORT / SAMPLE / NEW / HELP
     ======================================================================== */
  function triggerDelayedDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  const importMdInput = document.getElementById('importMdFileInput');
  document.getElementById('btnImportMd')?.addEventListener('click', () => importMdInput?.click());
  importMdInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    importMdInput.value = '';
    if (!file) return;
    if (!/\.md$/i.test(file.name)) {
      showToast('Import failed: please select a .md file.');
      return;
    }
    if (file.size > MAX_IMPORT_BYTES) {
      showToast('Import failed: file exceeds 5 MB limit.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => showToast('Import failed: could not read file.');
    reader.onload = (evt) => {
      const rawText = String(evt.target.result || '');
      let nextDoc;

      if (/\.json$/i.test(file.name)) {
        try {
          const parsed = R.parseBlogJson(rawText);
          nextDoc = {
            title: parsed.title,
            author: parsed.author,
            authorUrl: parsed.authorUrl,
            date: parsed.date || getTodayFormatted(),
            domainToken: parsed.domainToken || 'var(--g-h)',
            tags: parsed.tags,
            coverUrl: parsed.coverUrl,
            markdown: parsed.content
          };
        } catch (err) {
          showToast(`Import failed: ${err.message}`);
          return;
        }
      } else {
        const { meta, body } = R.parseFrontmatter(rawText);
        nextDoc = Object.assign(createEmptyDoc(), { markdown: body });
        // Preserve session author/date metadata (fields are read-only in studio)
        nextDoc.author = docState.author || (meta && meta.author) || '';
        nextDoc.authorUrl = docState.authorUrl || (meta && meta.authorUrl) || '';
        nextDoc.date = docState.date || (meta && meta.date) || getTodayFormatted();
        if (meta) {
          nextDoc.title = meta.title || '';
          nextDoc.domainToken = meta.domainToken || 'var(--g-h)';
          nextDoc.tags = Array.isArray(meta.tags) ? meta.tags : [];
          nextDoc.coverUrl = meta.cover || '';
        }
      }

      const applyImport = () => {
        docState = nextDoc;
        syncDocToUI({ reloadVisual: true });
        if (typeof opts.onTagsSync === 'function') {
          opts.onTagsSync(docState.tags);
        }
        pushHistorySnapshot(true);
        setStatus(true);
        showToast(`Imported ${file.name}`);
      };

      if (docState.markdown.trim() || docState.title.trim()) {
        openModal({
          mode: 'confirm-action',
          title: 'Replace Current Content?',
          message: `Importing "${file.name}" will replace the current article content.`,
          confirmLabel: 'Import File',
          onSave: applyImport
        });
      } else {
        applyImport();
      }
    };
    reader.readAsText(file, 'UTF-8');
  });

  function buildBlogJsonString(pretty = true) {
    if (currentMode === 'visual' && visualDirty) flushVisualToCanonical();
    return R.serializeBlogJson({
      title: docState.title,
      author: docState.author,
      authorUrl: docState.authorUrl,
      date: docState.date,
      domainToken: docState.domainToken,
      tags: docState.tags,
      coverUrl: docState.coverUrl,
      content: docState.markdown
    }, pretty);
  }

  function buildFullMarkdownWithFrontmatter() {
    if (currentMode === 'visual' && visualDirty) flushVisualToCanonical();
    const fm = R.serializeFrontmatter({
      title: docState.title,
      author: docState.author,
      authorUrl: docState.authorUrl,
      date: docState.date,
      domainToken: docState.domainToken,
      cover: docState.coverUrl,
      slug: makeUnicodeSlug(docState.title),
      tags: docState.tags
    });
    return `${fm}${docState.markdown}`;
  }

  document.getElementById('btnCopyJson')?.addEventListener('click', async () => {
    const ok = await R.copyTextWithFallback(buildBlogJsonString(true));
    showToast(ok ? 'Blog JSON copied to clipboard' : 'Clipboard copy failed');
  });

  document.getElementById('btnExportJson')?.addEventListener('click', () => {
    const slug = makeUnicodeSlug(docState.title);
    triggerDelayedDownload(new Blob([buildBlogJsonString(true)], { type: 'application/json;charset=utf-8' }), `${slug}.json`);
    showToast(`Exported ${slug}.json`);
  });

  document.getElementById('btnExportMd')?.addEventListener('click', () => {
    const slug = makeUnicodeSlug(docState.title);
    triggerDelayedDownload(new Blob([buildFullMarkdownWithFrontmatter()], { type: 'text/markdown;charset=utf-8' }), `${slug}.md`);
    showToast(`Exported ${slug}.md`);
  });

  document.getElementById('btnExportHtml')?.addEventListener('click', async () => {
    if (currentMode === 'visual' && visualDirty) flushVisualToCanonical();
    const tempContainer = document.createElement('div');
    const { headings } = await R.renderArticleInto(tempContainer, docState.markdown, {
      idPrefix: 'exp',
      assetBase: '',
      headingAnchors: true,
      ignoreSequence: true
    });

    const slug = makeUnicodeSlug(docState.title);
    const title = R.escapeHtml(docState.title.trim() || 'UNTITLED ARTICLE');
    const author = R.escapeHtml((docState.author.trim() || 'AUTHOR').toUpperCase());
    const safeAuthorUrl = R.sanitizeUrl(docState.authorUrl, { allowDataImage: false });
    const authorHtml = safeAuthorUrl
      ? `<a href="${R.escapeHtml(safeAuthorUrl)}" class="blog-author-link" target="_blank" rel="noopener noreferrer"><span>${author}</span></a>`
      : `<span>${author}</span>`;
    const dateHtml = R.escapeHtml(docState.date.trim() || getTodayFormatted());
    const tagsHtml = (docState.tags || []).map(t => `<span>${R.escapeHtml(t)}</span>`).join('');
    const safeCover = docState.coverUrl ? R.sanitizeUrl(docState.coverUrl, { allowDataImage: true }) : '';
    const coverHtml = safeCover ? `<img src="${R.escapeHtml(safeCover)}" alt="Blog cover" class="blog-hero-bg" />` : '';
    const outlineHtml = headings.length
      ? `<ul>${headings.map(h => `<li${h.level === 'H3' ? ' style="margin-left:1rem;"' : ''}><a href="#${R.escapeHtml(h.id)}">${R.escapeHtml(h.label)}</a></li>`).join('')}</ul>`
      : '<p>No section headings.</p>';

    const standaloneHtml = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${title} · HER Club</title>
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.11/dist/katex.min.css" />
  <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/highlightjs/cdn-release@11.9.0/build/styles/github-dark.min.css" />
  <style>
    :root { --bg:#fafafa; --surface:#ffffff; --ink:#111111; --muted:#52525b; --line:#18181b; --tint:#f4f4f5; --g-domain:${R.escapeHtml(docState.domainToken || 'linear-gradient(135deg,#00122b,#003a7a 45%,#4aa3b8 75%,#f9d27a)')}; }
    body { margin:0; font-family:"IBM Plex Sans",system-ui,sans-serif; background:var(--bg); color:var(--ink); line-height:1.75; }
    .blog-hero-banner { position:relative; min-height:280px; background:#0a0a0a; color:#fff; display:flex; align-items:center; justify-content:center; text-align:center; padding:3rem 1.5rem; overflow:hidden; border-bottom:4px solid #18181b; }
    .blog-hero-bg { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; filter:blur(3px) brightness(0.42); }
    .blog-hero-tint { position:absolute; inset:0; background:var(--g-domain); opacity:0.25; }
    .blog-hero-content { position:relative; z-index:2; max-width:900px; }
    .blog-hero-title { font-family:monospace; font-size:clamp(1.8rem,4vw,3rem); text-transform:uppercase; margin:0 0 0.75rem; }
    .blog-hero-meta { font-family:monospace; font-weight:700; display:flex; gap:0.65rem; justify-content:center; flex-wrap:wrap; }
    .blog-author-link { color:#fff; text-decoration:none; border-bottom:1.5px solid rgba(255,255,255,0.6); }
    .blog-hero-tags { display:flex; gap:0.45rem; justify-content:center; flex-wrap:wrap; margin-top:0.85rem; }
    .blog-hero-tags span { background:rgba(255,255,255,0.2); border:1px solid rgba(255,255,255,0.35); border-radius:99px; padding:0.2rem 0.75rem; font-size:0.78rem; }
    .blog-page-main { max-width:1180px; margin:2.5rem auto; padding:0 1.25rem; }
    .blog-split-grid { display:grid; grid-template-columns:1fr 300px; gap:2.5rem; align-items:start; }
    .markdown-article-col { background:var(--surface); border:2px solid var(--line); padding:2.25rem; min-width:0; }
    .blog-aside { border:1.5px solid var(--line); background:var(--surface); padding:1.25rem; font-family:monospace; font-size:0.82rem; }
    .md-code-block { border:1.5px solid var(--line); margin:1.4rem 0; background:#0d0d10; color:#f4f4f5; }
    .md-code-header { display:flex; justify-content:space-between; padding:0.35rem 0.85rem; background:#18181b; font-family:monospace; font-size:0.75rem; text-transform:uppercase; }
    .md-copy-btn { background:#27272a; color:#fff; border:1px solid #52525b; padding:0.15rem 0.5rem; cursor:pointer; font-family:monospace; font-size:0.72rem; }
    pre { margin:0; padding:1rem; overflow-x:auto; }
    .md-callout { border:1.5px solid var(--line); border-left:5px solid #003a7a; background:var(--tint); padding:1rem 1.2rem; margin:1.4rem 0; }
    .md-callout-header { font-family:monospace; font-weight:700; margin-bottom:0.4rem; display:flex; gap:0.5rem; align-items:center; }
    .md-table-wrap { overflow-x:auto; margin:1.4rem 0; }
    table { width:100%; border-collapse:collapse; }
    th, td { border:1px solid #d4d4d8; padding:0.5rem 0.75rem; }
    details { border:1.5px solid var(--line); padding:0.85rem 1rem; margin:1.25rem 0; background:var(--tint); }
    summary { font-family:monospace; font-weight:700; cursor:pointer; }
    img { max-width:100%; height:auto; }
    .heading-anchor { margin-left:0.45rem; opacity:0.45; text-decoration:none; }
    @media (max-width:900px) { .blog-split-grid { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <header class="blog-hero-banner">
    ${coverHtml}
    <div class="blog-hero-tint"></div>
    <div class="blog-hero-content">
      <h1 class="blog-hero-title">${title}</h1>
      <div class="blog-hero-meta">${authorHtml} <span>|</span> <span>${dateHtml}</span></div>
      <div class="blog-hero-tags">${tagsHtml}</div>
    </div>
  </header>
  <main class="blog-page-main">
    <div class="blog-split-grid">
      <article class="markdown-article-col">${tempContainer.innerHTML}</article>
      <aside class="blog-aside">
        <h3>CONTENTS</h3>
        ${outlineHtml}
      </aside>
    </div>
  </main>
  <script>
    document.querySelectorAll('.md-copy-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const code = btn.closest('.md-code-block')?.querySelector('code')?.textContent || '';
        try { await navigator.clipboard.writeText(code); btn.textContent = 'Copied'; } catch { btn.textContent = 'Failed'; }
        setTimeout(() => { btn.textContent = 'Copy'; }, 1600);
      });
    });
  </script>
</body>
</html>`;

    triggerDelayedDownload(new Blob([standaloneHtml], { type: 'text/html;charset=utf-8' }), `${slug}.html`);
    showToast(`Exported ${slug}.html`);
  });

  document.getElementById('btnLoadSample')?.addEventListener('click', () => {
    docState = JSON.parse(JSON.stringify(SAMPLE_ARTICLE));
    syncDocToUI({ reloadVisual: true });
    pushHistorySnapshot(true);
    setStatus(true);
    showToast('Loaded sample article');
  });

  document.getElementById('btnResetDraft')?.addEventListener('click', () => {
    const clearDoc = () => {
      docState = createEmptyDoc();
      syncDocToUI({ reloadVisual: true });
      pushHistorySnapshot(true);
      setStatus(false);
      showToast('Started a new blank document');
    };
    if (!docState.markdown.trim() && !docState.title.trim()) {
      clearDoc();
      return;
    }
    openModal({
      mode: 'confirm-reset',
      title: 'New Document',
      message: 'Clear the current article, title, tags, and metadata to start fresh?',
      confirmLabel: 'Start New',
      onSave: clearDoc
    });
  });

  const helpModal = document.getElementById('helpModal');
  trapFocusInModal(helpModal, () => helpModal.classList.remove('open'));
  document.getElementById('btnOpenHelp')?.addEventListener('click', () => {
    helpModal.classList.add('open');
    document.getElementById('helpModalClose')?.focus();
  });
  document.getElementById('helpModalClose')?.addEventListener('click', () => helpModal.classList.remove('open'));

  /* ========================================================================
     GLOBAL EVENTS, SHORTCUTS, THEME & BACKEND HOOK
     ======================================================================== */
  rawCodeArea.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') {
      e.preventDefault();
      const s = rawCodeArea.selectionStart;
      const end = rawCodeArea.selectionEnd;
      rawCodeArea.value = rawCodeArea.value.substring(0, s) + '  ' + rawCodeArea.value.substring(end);
      rawCodeArea.selectionStart = rawCodeArea.selectionEnd = s + 2;
      docState.markdown = rawCodeArea.value;
      codeChangedSinceVisual = true;
      updateWordCountUI(docState.markdown);
      scheduleCodeLivePreview();
      setStatus(true);
      scheduleHistorySnapshot();
    }
  });

  rawCodeArea.addEventListener('input', () => {
    docState.markdown = rawCodeArea.value;
    codeChangedSinceVisual = true;
    updateWordCountUI(docState.markdown);
    scheduleCodeLivePreview();
    setStatus(true);
    scheduleHistorySnapshot();
  });

  visualEditor.addEventListener('input', onVisualEdited);

  document.addEventListener('keydown', (e) => {
    const tag = document.activeElement?.tagName?.toLowerCase();
    const inMetaInput = tag === 'input' || tag === 'select';

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      openFindBar();
      return;
    }
    if (inMetaInput) return;

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey && currentMode === 'visual') {
      e.preventDefault();
      undo();
    } else if (((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) && currentMode === 'visual') {
      e.preventDefault();
      redo();
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && currentMode === 'visual') {
      e.preventDefault();
      saveSelection();
      document.getElementById('btnInsertLink')?.click();
    }
  }, { signal });

  // Sync editor previews when <her-navbar> toggles light/dark theme
  window.addEventListener('her-theme-change', () => {
    if (currentMode === 'present') renderPresentMode();
    if (currentMode === 'code') scheduleCodeLivePreview();
  }, { signal });

  document.getElementById('depWarningClose')?.addEventListener('click', () => {
    depWarningBanner.style.display = 'none';
  }, { signal });

  function checkDependencies() {
    const missing = [];
    if (!window.marked) missing.push('Marked');
    if (!window.katex) missing.push('KaTeX');
    if (!window.mermaid) missing.push('Mermaid');
    if (!window.hljs) missing.push('Highlight.js');
    if (missing.length && depWarningBanner && depWarningText) {
      depWarningText.textContent = `Some optional preview libraries failed to load (${missing.join(', ')}). Source editing remains available.`;
      depWarningBanner.style.display = 'flex';
    }
  }

  // Backend Integration API
  window.HERBlogStudio = {
    getPayload() {
      if (currentMode === 'visual' && visualDirty) flushVisualToCanonical();
      return JSON.parse(buildBlogJsonString(false));
    },
    setPayload(data = {}) {
      const parsed = R.parseBlogJson(data);
      docState = {
        title: parsed.title,
        author: parsed.author,
        authorUrl: parsed.authorUrl,
        date: parsed.date || getTodayFormatted(),
        domainToken: parsed.domainToken || 'var(--g-h)',
        tags: parsed.tags,
        coverUrl: parsed.coverUrl,
        markdown: parsed.content
      };
      syncDocToUI({ reloadVisual: true });
      pushHistorySnapshot(true);
      setStatus(false);
    },
    toJSON(pretty = true) {
      return buildBlogJsonString(pretty);
    },
    fromJSON(jsonStrOrObj) {
      this.setPayload(jsonStrOrObj);
    },
    setTags(nextTags) {
      docState.tags = Array.isArray(nextTags)
        ? nextTags.map(t => String(t || '').trim()).filter(Boolean)
        : [];
      renderTagPills();
      validateMetadata();
      setStatus(true);
    }
  };

  function initEditor() {
    checkDependencies();
    docState = createEmptyDoc();
    syncDocToUI({ reloadVisual: true });
    pushHistorySnapshot(true);
    setStatus(false);
  }

  initEditor();

  return {
    destroy() {
      abortController.abort();
      clearTimeout(previewTimer);
      clearTimeout(historyTimer);
      if (typeof document !== 'undefined') {
        document.getElementById('editorShell')?.classList.remove('is-presenting');
      }
    }
  };
  }

  global.mountHERBlogStudio = mountHERBlogStudio;
})(typeof window !== 'undefined' ? window : globalThis);
