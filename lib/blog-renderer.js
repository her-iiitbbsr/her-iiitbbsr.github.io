/* ==========================================================================
   HER Club · Shared Scientific Markdown Renderer & Security Sanitizer
   (other_pages/blog/renderer.js)
   Used by:
   - other_pages/blog/blog.js (Published Blog Page)
   - other_pages/blog_editor/editor.js (Code Live Preview, Present Mode, HTML Export)
   ========================================================================== */

(function (global) {
  'use strict';

  const ALLOWED_TAGS = new Set([
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'br', 'hr',
    'strong', 'b', 'em', 'i', 'del', 's', 'strike', 'mark', 'u', 'sub', 'sup',
    'code', 'pre', 'kbd', 'samp',
    'blockquote', 'ul', 'ol', 'li',
    'a', 'img', 'figure', 'figcaption',
    'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
    'details', 'summary',
    'div', 'span', 'nav', 'section',
    'input'
  ]);

  const ALLOWED_ATTRS = {
    '*': new Set(['class', 'id', 'title', 'aria-label', 'aria-hidden', 'role']),
    'a': new Set(['href', 'target', 'rel']),
    'img': new Set(['src', 'alt', 'width', 'height', 'loading']),
    'th': new Set(['align', 'colspan', 'rowspan', 'style']),
    'td': new Set(['align', 'colspan', 'rowspan', 'style']),
    'ol': new Set(['start', 'type']),
    'li': new Set(['value']),
    'input': new Set(['type', 'checked', 'disabled']),
    'details': new Set(['open']),
    'div': new Set(['data-mermaid-src', 'data-callout-type']),
    'code': new Set(['class'])
  };

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function sanitizeId(raw, fallback) {
    const clean = String(raw || '').trim().replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
    return clean || fallback || 'item';
  }

  function sanitizeUrl(rawUrl, options = {}) {
    const allowDataImage = Boolean(options.allowDataImage);
    const trimmed = String(rawUrl || '').trim();
    if (!trimmed) return '';

    // Strip ASCII control chars & whitespace tricks before protocol check
    const normalized = trimmed.replace(/[\u0000-\u001F\u007F\s]+/g, '');
    const lower = normalized.toLowerCase();

    if (
      lower.startsWith('javascript:') ||
      lower.startsWith('vbscript:') ||
      lower.startsWith('file:')
    ) {
      return '';
    }

    if (lower.startsWith('data:')) {
      if (allowDataImage && /^data:image\/(?:png|jpeg|jpg|gif|webp|avif);base64,[a-z0-9+/=]+$/i.test(normalized)) {
        return trimmed;
      }
      return '';
    }

    if (trimmed.startsWith('#') || trimmed.startsWith('/') || trimmed.startsWith('./') || trimmed.startsWith('../')) {
      return trimmed;
    }

    // Relative path without scheme (e.g. images/quantum_ban.png)
    if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(normalized)) {
      return trimmed;
    }

    if (lower.startsWith('http://') || lower.startsWith('https://') || lower.startsWith('mailto:')) {
      return trimmed;
    }

    return '';
  }

  function resolveAssetUrl(rawUrl, assetBase) {
    const safe = sanitizeUrl(rawUrl, { allowDataImage: true });
    if (!safe) return '';
    if (!assetBase) return safe;
    if (
      safe.startsWith('http://') ||
      safe.startsWith('https://') ||
      safe.startsWith('data:') ||
      safe.startsWith('/') ||
      safe.startsWith('#') ||
      safe.startsWith('../')
    ) {
      return safe;
    }
    let cleanRel = safe.startsWith('./') ? safe.slice(2) : safe;
    const base = assetBase.endsWith('/') ? assetBase : `${assetBase}/`;
    if (base.endsWith('assets/') && cleanRel.startsWith('assets/')) {
      cleanRel = cleanRel.slice('assets/'.length);
    }
    return `${base}${cleanRel}`;
  }

  function sanitizeHtml(dirtyHtml, options = {}) {
    if (typeof DOMParser === 'undefined') {
      return escapeHtml(dirtyHtml);
    }
    const parser = new DOMParser();
    const doc = parser.parseFromString(`<body>${String(dirtyHtml || '')}</body>`, 'text/html');
    const body = doc.body;

    function cleanNode(node) {
      if (node.nodeType === 3) return; // Text node
      if (node.nodeType !== 1) {
        node.remove();
        return;
      }

      const tag = node.tagName.toLowerCase();
      if (!ALLOWED_TAGS.has(tag)) {
        // Drop dangerous containers completely; unwrap harmless unknown wrappers
        if (['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'form', 'textarea', 'select', 'option', 'button', 'link', 'meta', 'base'].includes(tag)) {
          node.remove();
          return;
        }
        const frag = doc.createDocumentFragment();
        while (node.firstChild) {
          const child = node.firstChild;
          frag.appendChild(child);
        }
        node.replaceWith(frag);
        return;
      }

      // Input only allowed as disabled task checkbox inside <li>
      if (tag === 'input') {
        const type = (node.getAttribute('type') || '').toLowerCase();
        if (type !== 'checkbox' || !node.parentElement || node.parentElement.tagName.toLowerCase() !== 'li') {
          node.remove();
          return;
        }
      }

      const globalAllowed = ALLOWED_ATTRS['*'];
      const tagAllowed = ALLOWED_ATTRS[tag] || new Set();
      Array.from(node.attributes).forEach(attr => {
        const name = attr.name.toLowerCase();
        if (name.startsWith('on')) {
          node.removeAttribute(attr.name);
          return;
        }
        if (!globalAllowed.has(name) && !tagAllowed.has(name)) {
          node.removeAttribute(attr.name);
          return;
        }
        if (name === 'style') {
          // Only allow text-align on table cells
          const m = attr.value.match(/^\s*text-align\s*:\s*(left|center|right)\s*;?\s*$/i);
          if (m && (tag === 'th' || tag === 'td')) {
            node.setAttribute('style', `text-align:${m[1].toLowerCase()}`);
          } else {
            node.removeAttribute('style');
          }
        }
      });

      if (tag === 'a') {
        const rawHref = node.getAttribute('href') || '';
        const safeHref = sanitizeUrl(rawHref, { allowDataImage: false });
        if (!safeHref) {
          node.removeAttribute('href');
        } else {
          node.setAttribute('href', safeHref);
          if (/^https?:\/\//i.test(safeHref)) {
            node.setAttribute('target', '_blank');
            node.setAttribute('rel', 'noopener noreferrer');
          }
        }
      }

      if (tag === 'img') {
        const rawSrc = node.getAttribute('src') || '';
        const safeSrc = resolveAssetUrl(rawSrc, options.assetBase || '');
        if (!safeSrc) {
          node.remove();
          return;
        }
        node.setAttribute('src', safeSrc);
      }

      // Recurse over a snapshot of children
      Array.from(node.childNodes).forEach(cleanNode);
    }

    Array.from(body.childNodes).forEach(cleanNode);
    return body.innerHTML;
  }

  /* ========================================================================
     STRUCTURED MARKDOWN SCANNERS (Fence, Math, Nested Details, Footnotes)
     ======================================================================== */
  function protectFencedCodeBlocks(md) {
    const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
    const codeBlocks = [];
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const openMatch = lines[i].match(/^[ \t]{0,3}(`{3,}|~{3,})([^\n]*)$/);
      if (!openMatch) {
        out.push(lines[i]);
        i++;
        continue;
      }

      const fence = openMatch[1];
      const fenceChar = fence[0];
      const fenceLen = fence.length;
      const info = openMatch[2].trim();
      const lang = (info.split(/\s+/)[0] || 'plaintext').toLowerCase();

      // Backtick info strings cannot contain backticks (CommonMark spec)
      if (fenceChar === '`' && info.includes('`')) {
        out.push(lines[i]);
        i++;
        continue;
      }

      const bodyLines = [];
      let j = i + 1;
      let closed = false;
      while (j < lines.length) {
        const closeMatch = lines[j].match(/^[ \t]{0,3}(`{3,}|~{3,})[ \t]*$/);
        if (closeMatch && closeMatch[1][0] === fenceChar && closeMatch[1].length >= fenceLen) {
          closed = true;
          break;
        }
        bodyLines.push(lines[j]);
        j++;
      }

      const idx = codeBlocks.push({
        lang,
        code: bodyLines.join('\n'),
        fenceChar,
        fenceLen
      }) - 1;
      out.push(`@@CODE_BLOCK_${idx}@@`);
      i = closed ? j + 1 : lines.length;
    }

    return { md: out.join('\n'), codeBlocks };
  }

  function extractMultilineFootnotes(md) {
    const lines = md.split('\n');
    const footnotes = {};
    const out = [];
    let i = 0;

    while (i < lines.length) {
      const m = lines[i].match(/^\[\^([^\]]+)\]:[ \t]*(.*)$/);
      if (!m) {
        out.push(lines[i]);
        i++;
        continue;
      }

      const rawId = m[1].trim();
      const safeId = sanitizeId(rawId, `fn-${Object.keys(footnotes).length + 1}`);
      const parts = [m[2]];
      let j = i + 1;

      while (j < lines.length) {
        if (/^(?: {2,}|\t)/.test(lines[j])) {
          parts.push(lines[j].replace(/^(?: {4}|\t| {2})/, ''));
          j++;
        } else if (lines[j].trim() === '' && j + 1 < lines.length && /^(?: {2,}|\t)/.test(lines[j + 1])) {
          parts.push('');
          j++;
        } else {
          break;
        }
      }

      footnotes[rawId] = { safeId, text: parts.join('\n').trim() };
      i = j;
    }

    return { md: out.join('\n'), footnotes };
  }

  function extractNestedDetails(md) {
    const detailsBlocks = [];
    let result = '';
    let pos = 0;

    while (pos < md.length) {
      const openIdx = md.indexOf('<details', pos);
      if (openIdx === -1) {
        result += md.slice(pos);
        break;
      }
      const openEnd = md.indexOf('>', openIdx);
      if (openEnd === -1) {
        result += md.slice(pos);
        break;
      }

      // Walk nested <details> / </details>
      let depth = 1;
      let scan = openEnd + 1;
      let closeIdx = -1;

      while (scan < md.length && depth > 0) {
        const nextOpen = md.indexOf('<details', scan);
        const nextClose = md.indexOf('</details>', scan);
        if (nextClose === -1) break;
        if (nextOpen !== -1 && nextOpen < nextClose) {
          depth++;
          scan = nextOpen + 8;
        } else {
          depth--;
          if (depth === 0) {
            closeIdx = nextClose;
            break;
          }
          scan = nextClose + 10;
        }
      }

      if (closeIdx === -1) {
        result += md.slice(pos);
        break;
      }

      result += md.slice(pos, openIdx);
      const inner = md.slice(openEnd + 1, closeIdx);
      let summary = 'Details';
      let body = inner.trim();
      const sumMatch = inner.match(/<summary>([\s\S]*?)<\/summary>/i);
      if (sumMatch) {
        summary = sumMatch[1].trim() || 'Details';
        body = inner.replace(sumMatch[0], '').trim();
      }

      const idx = detailsBlocks.push({ summary, body }) - 1;
      result += `\n\n@@DETAILS_BLOCK_${idx}@@\n\n`;
      pos = closeIdx + 10;
    }

    return { md: result, detailsBlocks };
  }

  function protectMathExpressions(md, keepProtected = false) {
    const mathBlocks = [];
    const mathInlines = [];

    // Protect inline code spans first so $, ==, and [^fn] inside `...` are untouched
    const inlineCodes = [];
    md = md.replace(/(`+)([^`]|[^`][\s\S]*?[^`])\1(?!`)/g, m => {
      const idx = inlineCodes.push(m) - 1;
      return `@@INL_CODE_${idx}@@`;
    });

    // Display math: $$...$$ and \[...\]
    md = md.replace(/(\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\])/g, m => {
      const idx = mathBlocks.push(m) - 1;
      return `@@MATH_BLOCK_${idx}@@`;
    });

    // Inline math: $...$ (ignoring escaped \$) and \(...\)
    md = md.replace(/((?<!\\)\$(?!\s)([^\n$]|\\\$)+?(?<!\\|\s)\$|\\\([\s\S]*?\\\))/g, m => {
      const idx = mathInlines.push(m) - 1;
      return `@@MATH_INLINE_${idx}@@`;
    });

    if (!keepProtected) {
      md = md.replace(/@@INL_CODE_(\d+)@@/g, (_, i) => inlineCodes[Number(i)]);
    }
    return { md, mathBlocks, mathInlines, inlineCodes };
  }

  function preprocessScientificMarkdown(rawMd, idPrefix = 'art') {
    const fenced = protectFencedCodeBlocks(rawMd);
    const det = extractNestedDetails(fenced.md);
    const fn = extractMultilineFootnotes(det.md);
    const math = protectMathExpressions(fn.md, true);

    let md = math.md;
    const footnoteOrder = [];
    const seenFn = new Set();

    md = md.replace(/\[\^([^\]]+)\]/g, (_, rawId) => {
      const entry = fn.footnotes[rawId];
      if (!entry) return `[^${rawId}]`;
      if (!seenFn.has(rawId)) {
        seenFn.add(rawId);
        footnoteOrder.push(rawId);
      }
      const num = footnoteOrder.indexOf(rawId) + 1;
      const safeId = entry.safeId;
      return `<a href="#${escapeHtml(idPrefix)}-fn-${escapeHtml(safeId)}" id="${escapeHtml(idPrefix)}-fnref-${escapeHtml(safeId)}" class="footnote-ref" data-fn-id="${escapeHtml(safeId)}">[${num}]</a>`;
    });

    md = md.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');
    md = md.replace(/^\[TOC\]\s*$/gm, '@@TOC_PLACEHOLDER@@');
    md = md.replace(/@@INL_CODE_(\d+)@@/g, (_, i) => math.inlineCodes[Number(i)]);

    return {
      processedMd: md,
      codeBlocks: fenced.codeBlocks,
      detailsBlocks: det.detailsBlocks,
      mathBlocks: math.mathBlocks,
      mathInlines: math.mathInlines,
      footnotes: fn.footnotes,
      footnoteOrder
    };
  }

  function makeUniqueSlug(label, usedSlugs, idPrefix) {
    const base = String(label || '')
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\p{L}\p{N}\s-]/gu, '')
      .trim()
      .replace(/\s+/g, '-') || 'section';

    let candidate = base;
    let count = 2;
    while (usedSlugs.has(candidate)) {
      candidate = `${base}-${count}`;
      count++;
    }
    usedSlugs.add(candidate);
    return idPrefix ? `${idPrefix}-${candidate}` : candidate;
  }

  async function copyTextWithFallback(text) {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  function restoreMathInTextNodes(rootEl, mathBlocks, mathInlines) {
    rootEl.querySelectorAll('p').forEach(p => {
      const m = p.textContent.trim().match(/^@@MATH_BLOCK_(\d+)@@$/);
      if (m) {
        p.textContent = mathBlocks[Number(m[1])];
      }
    });

    const walker = document.createTreeWalker(rootEl, 4 /* SHOW_TEXT */, null);
    const nodes = [];
    let n;
    while ((n = walker.nextNode())) {
      if (n.nodeValue && (n.nodeValue.includes('@@MATH_INLINE_') || n.nodeValue.includes('@@MATH_BLOCK_'))) {
        nodes.push(n);
      }
    }
    nodes.forEach(tNode => {
      tNode.nodeValue = tNode.nodeValue
        .replace(/@@MATH_BLOCK_(\d+)@@/g, (_, i) => mathBlocks[Number(i)] || '')
        .replace(/@@MATH_INLINE_(\d+)@@/g, (_, i) => mathInlines[Number(i)] || '');
    });
  }

  let renderSequence = 0;

  async function renderArticleInto(targetEl, rawMarkdown, options = {}) {
    if (!targetEl) return { headings: [], eqCount: 0, codeCount: 0, missingDeps: [] };

    const mySeq = ++renderSequence;
    const idPrefix = options.idPrefix || 'art';
    const assetBase = options.assetBase || '';
    const trimmed = String(rawMarkdown || '').trim();

    if (!trimmed) {
      targetEl.innerHTML = options.emptyHtml || '<p class="preview-empty-hint">Nothing to preview yet.</p>';
      return { headings: [], eqCount: 0, codeCount: 0, missingDeps: [] };
    }

    const missingDeps = [];
    if (!global.marked) missingDeps.push('Marked');
    if (!global.katex || !global.renderMathInElement) missingDeps.push('KaTeX');
    if (!global.mermaid) missingDeps.push('Mermaid');

    const parsed = preprocessScientificMarkdown(trimmed, idPrefix);

    if (global.marked) {
      global.marked.setOptions({ gfm: true, breaks: false });
      const rawHtml = global.marked.parse(parsed.processedMd);
      targetEl.innerHTML = sanitizeHtml(rawHtml, { assetBase });
    } else {
      const pre = document.createElement('pre');
      pre.textContent = trimmed;
      targetEl.innerHTML = '';
      targetEl.appendChild(pre);
      return { headings: [], eqCount: 0, codeCount: 0, missingDeps };
    }

    // Hydrate nested <details> blocks recursively
    function hydrateDetails(container) {
      container.querySelectorAll('p').forEach(p => {
        const m = p.textContent.trim().match(/^@@DETAILS_BLOCK_(\d+)@@$/);
        if (!m) return;
        const item = parsed.detailsBlocks[Number(m[1])];
        if (!item) return;

        const det = document.createElement('details');
        const sum = document.createElement('summary');
        sum.textContent = item.summary;
        det.appendChild(sum);

        const bodyWrap = document.createElement('div');
        const sub = preprocessScientificMarkdown(item.body, `${idPrefix}-d${m[1]}`);
        const subHtml = sanitizeHtml(global.marked.parse(sub.processedMd), { assetBase });
        bodyWrap.innerHTML = subHtml;
        restoreMathInTextNodes(bodyWrap, sub.mathBlocks, sub.mathInlines);
        hydrateCodeBlocks(bodyWrap, sub.codeBlocks);
        hydrateDetails(bodyWrap);
        while (bodyWrap.firstChild) det.appendChild(bodyWrap.firstChild);

        p.replaceWith(det);
      });
    }

    function hydrateCodeBlocks(container, codeBlocks) {
      container.querySelectorAll('p').forEach(p => {
        const m = p.textContent.trim().match(/^@@CODE_BLOCK_(\d+)@@$/);
        if (!m) return;
        const block = codeBlocks[Number(m[1])];
        if (!block) return;

        if (block.lang === 'mermaid') {
          const mDiv = document.createElement('div');
          mDiv.className = 'mermaid-block';
          mDiv.setAttribute('data-mermaid-src', block.code);
          mDiv.textContent = block.code;
          p.replaceWith(mDiv);
          return;
        }

        const wrapper = document.createElement('div');
        wrapper.className = 'md-code-block';

        const header = document.createElement('div');
        header.className = 'md-code-header';
        const langSpan = document.createElement('span');
        langSpan.textContent = block.lang || 'plaintext';
        header.appendChild(langSpan);

        const copyBtn = document.createElement('button');
        copyBtn.type = 'button';
        copyBtn.className = 'md-copy-btn';
        copyBtn.innerHTML = '<i class="bi bi-clipboard" aria-hidden="true"></i> Copy';
        copyBtn.addEventListener('click', async () => {
          const ok = await copyTextWithFallback(block.code);
          copyBtn.innerHTML = ok
            ? '<i class="bi bi-check2" aria-hidden="true"></i> Copied'
            : '<i class="bi bi-exclamation-circle" aria-hidden="true"></i> Failed';
          setTimeout(() => {
            copyBtn.innerHTML = '<i class="bi bi-clipboard" aria-hidden="true"></i> Copy';
          }, 1800);
        });
        header.appendChild(copyBtn);

        const pre = document.createElement('pre');
        const codeEl = document.createElement('code');
        codeEl.className = `language-${sanitizeId(block.lang, 'plaintext')}`;
        codeEl.textContent = block.code;
        pre.appendChild(codeEl);

        if (global.hljs) {
          try { global.hljs.highlightElement(codeEl); } catch {}
        }

        wrapper.appendChild(header);
        wrapper.appendChild(pre);
        p.replaceWith(wrapper);
      });
    }

    hydrateDetails(targetEl);
    hydrateCodeBlocks(targetEl, parsed.codeBlocks);
    restoreMathInTextNodes(targetEl, parsed.mathBlocks, parsed.mathInlines);

    // Upgrade Callouts safely
    const calloutIcons = {
      note: 'bi-info-circle-fill',
      abstract: 'bi-journal-text',
      theorem: 'bi-infinity',
      definition: 'bi-book-half',
      tip: 'bi-lightbulb-fill',
      warning: 'bi-exclamation-triangle-fill',
      caution: 'bi-exclamation-octagon-fill',
      important: 'bi-lightning-charge-fill'
    };

    targetEl.querySelectorAll('blockquote').forEach(bq => {
      const firstP = bq.querySelector('p');
      if (!firstP) return;
      const match = firstP.innerHTML.match(/^\[!(NOTE|ABSTRACT|THEOREM|DEFINITION|TIP|WARNING|CAUTION|IMPORTANT)\](?:[ \t]*([^\n<]+))?(?:<br\s*\/?>|\n)?([\s\S]*)$/i);
      if (!match) return;

      const type = match[1].toLowerCase();
      const customTitle = match[2] ? match[2].trim() : type.toUpperCase();
      firstP.innerHTML = match[3] || '';
      if (!firstP.innerHTML.trim()) firstP.remove();

      const callout = document.createElement('div');
      callout.className = `md-callout callout-${type}`;
      callout.setAttribute('data-callout-type', type);

      const head = document.createElement('div');
      head.className = 'md-callout-header';
      const icon = document.createElement('i');
      icon.className = `bi ${calloutIcons[type] || 'bi-info-circle-fill'}`;
      icon.setAttribute('aria-hidden', 'true');
      const titleSpan = document.createElement('span');
      titleSpan.textContent = customTitle;
      head.appendChild(icon);
      head.appendChild(titleSpan);

      const bodyDiv = document.createElement('div');
      bodyDiv.className = 'md-callout-body';
      bodyDiv.innerHTML = bq.innerHTML;

      callout.appendChild(head);
      callout.appendChild(bodyDiv);
      bq.replaceWith(callout);
    });

    // Wrap tables
    targetEl.querySelectorAll('table').forEach(table => {
      const wrapper = document.createElement('div');
      wrapper.className = 'md-table-wrap';
      table.parentNode.insertBefore(wrapper, table);
      wrapper.appendChild(table);
    });

    // Upgrade titled images into <figure> + <figcaption>
    targetEl.querySelectorAll('img[title]').forEach(img => {
      const captionText = img.getAttribute('title');
      if (!captionText || img.closest('figure')) return;
      const figure = document.createElement('figure');
      const figcaption = document.createElement('figcaption');
      figcaption.textContent = captionText;
      img.parentNode.insertBefore(figure, img);
      figure.appendChild(img);
      figure.appendChild(figcaption);
    });

    // Generate unique, target-scoped heading IDs + anchor links + TOC
    const usedSlugs = new Set();
    const headingItems = Array.from(targetEl.querySelectorAll('h2, h3')).map(h => {
      const cleanLabel = h.textContent.trim();
      const slug = makeUniqueSlug(cleanLabel, usedSlugs, idPrefix);
      h.id = slug;

      if (options.headingAnchors !== false) {
        const anchor = document.createElement('a');
        anchor.href = `#${slug}`;
        anchor.className = 'heading-anchor';
        anchor.setAttribute('aria-label', `Link to ${cleanLabel}`);
        anchor.textContent = '#';
        h.appendChild(anchor);
      }
      return { id: slug, label: cleanLabel, level: h.tagName };
    });

    targetEl.querySelectorAll('p').forEach(p => {
      if (p.textContent.trim() !== '@@TOC_PLACEHOLDER@@') return;
      if (!headingItems.length) {
        p.remove();
        return;
      }
      const tocBox = document.createElement('nav');
      tocBox.className = 'md-toc-box';
      tocBox.setAttribute('aria-label', 'Table of Contents');
      const titleDiv = document.createElement('div');
      titleDiv.className = 'md-toc-title';
      titleDiv.innerHTML = '<i class="bi bi-list-nested" aria-hidden="true"></i> Contents';
      const ul = document.createElement('ul');
      headingItems.forEach(item => {
        const li = document.createElement('li');
        if (item.level === 'H3') li.style.marginLeft = '1rem';
        const a = document.createElement('a');
        a.href = `#${item.id}`;
        a.textContent = item.label;
        li.appendChild(a);
        ul.appendChild(li);
      });
      tocBox.appendChild(titleDiv);
      tocBox.appendChild(ul);
      p.replaceWith(tocBox);
    });

    // Render sanitized footnotes
    if (parsed.footnoteOrder.length > 0 && global.marked) {
      const fnSection = document.createElement('section');
      fnSection.className = 'md-footnotes';
      const fnTitle = document.createElement('div');
      fnTitle.className = 'md-footnotes-title';
      fnTitle.textContent = 'References & Footnotes';
      const ol = document.createElement('ol');

      parsed.footnoteOrder.forEach(rawId => {
        const entry = parsed.footnotes[rawId];
        if (!entry) return;
        const li = document.createElement('li');
        li.id = `${idPrefix}-fn-${entry.safeId}`;
        const rawInline = global.marked.parseInline(entry.text);
        li.innerHTML = sanitizeHtml(rawInline, { assetBase }) + ' ';
        const back = document.createElement('a');
        back.href = `#${idPrefix}-fnref-${entry.safeId}`;
        back.className = 'footnote-backref';
        back.title = 'Back to text';
        back.textContent = '↩';
        li.appendChild(back);
        ol.appendChild(li);
      });

      fnSection.appendChild(fnTitle);
      fnSection.appendChild(ol);
      targetEl.appendChild(fnSection);
    }

    // Render KaTeX math
    if (global.renderMathInElement) {
      try {
        global.renderMathInElement(targetEl, {
          delimiters: [
            { left: '$$', right: '$$', display: true },
            { left: '$', right: '$', display: false },
            { left: '\\(', right: '\\)', display: false },
            { left: '\\[', right: '\\]', display: true }
          ],
          throwOnError: false
        });
      } catch {}
    }

    // Render Mermaid diagrams with stale-render cancellation & safe error banner
    const mermaidNodes = Array.from(targetEl.querySelectorAll('.mermaid-block'));
    if (mermaidNodes.length > 0) {
      if (!global.mermaid) {
        mermaidNodes.forEach(el => {
          const err = document.createElement('div');
          err.className = 'md-callout callout-warning';
          err.textContent = 'Mermaid library unavailable. Diagram source:\n' + (el.getAttribute('data-mermaid-src') || '');
          el.replaceWith(err);
        });
      } else {
        const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
        global.mermaid.initialize({
          startOnLoad: false,
          theme: isDark ? 'dark' : 'neutral',
          securityLevel: 'strict',
          fontFamily: 'IBM Plex Mono, monospace'
        });

        for (let idx = 0; idx < mermaidNodes.length; idx++) {
          if (mySeq !== renderSequence && !options.ignoreSequence) break;
          const el = mermaidNodes[idx];
          const src = el.getAttribute('data-mermaid-src') || '';
          try {
            const diagramId = `${idPrefix}-mmd-${mySeq}-${idx}`;
            const { svg } = await global.mermaid.render(diagramId, src);
            if (mySeq !== renderSequence && !options.ignoreSequence) break;
            el.innerHTML = svg;
          } catch (err) {
            const errBox = document.createElement('div');
            errBox.className = 'md-callout callout-caution';
            errBox.innerHTML = `<div class="md-callout-header"><i class="bi bi-exclamation-octagon-fill" aria-hidden="true"></i><span>Mermaid Diagram Error</span></div><div class="md-callout-body"><p>${escapeHtml(err?.message || 'Invalid Mermaid syntax')}</p></div>`;
            el.replaceWith(errBox);
          }
        }
      }
    }

    return {
      headings: headingItems,
      eqCount: parsed.mathBlocks.length + parsed.mathInlines.length,
      codeCount: parsed.codeBlocks.length,
      missingDeps
    };
  }

  function countReadableWords(rawMd) {
    let text = String(rawMd || '');
    // Remove fenced code blocks
    const fenced = protectFencedCodeBlocks(text);
    text = fenced.md.replace(/@@CODE_BLOCK_\d+@@/g, ' ');
    // Remove math blocks
    text = text.replace(/\$\$[\s\S]*?\$\$/g, ' ').replace(/\\\[[\s\S]*?\\\]/g, ' ');
    text = text.replace(/\$[^\n$]+?\$/g, ' ').replace(/\\\([\s\S]*?\\\)/g, ' ');
    // Remove footnote definitions
    text = text.replace(/^\[\^[^\]]+\]:.*$/gm, ' ');
    // Remove URLs in Markdown links/images, keep link label
    text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1 ');
    text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1 ');
    // Remove TOC & HTML tags & Markdown punctuation
    text = text.replace(/^\[TOC\]$/gm, ' ').replace(/<[^>]+>/g, ' ');
    text = text.replace(/^\s{0,3}(?:#{1,6}|>+|\*|-|\d+\.)\s+/gm, ' ');
    text = text.replace(/[*_~`=|]/g, ' ');

    const words = text.trim()
      ? text.trim().split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length
      : 0;
    const mins = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
    return { words, mins };
  }

  function parseFrontmatter(rawText) {
    const text = String(rawText || '').replace(/\r\n/g, '\n');
    const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
    if (!match) {
      return { meta: null, body: text };
    }
    const meta = {};
    match[1].split('\n').forEach(line => {
      const m = line.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
      if (!m) return;
      const key = m[1];
      let val = m[2].trim();
      if (val.startsWith('[') && val.endsWith(']')) {
        try {
          meta[key] = JSON.parse(val);
          return;
        } catch {}
      }
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1).replace(/\\"/g, '"');
      }
      meta[key] = val;
    });
    return { meta, body: match[2] };
  }

  function serializeFrontmatter(meta) {
    const safeStr = v => `"${String(v || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
    const tagsJson = JSON.stringify(Array.isArray(meta.tags) ? meta.tags : []);
    return [
      '---',
      `title: ${safeStr(meta.title)}`,
      `author: ${safeStr(meta.author)}`,
      `authorUrl: ${safeStr(meta.authorUrl)}`,
      `date: ${safeStr(meta.date)}`,
      `domainToken: ${safeStr(meta.domainToken)}`,
      `cover: ${safeStr(meta.cover)}`,
      `slug: ${safeStr(meta.slug)}`,
      `tags: ${tagsJson}`,
      '---',
      ''
    ].join('\n');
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

  function parseBlogJson(input) {
    let obj = input;
    if (typeof input === 'string') {
      try {
        obj = JSON.parse(input);
      } catch (err) {
        throw new Error(`Invalid JSON syntax: ${err.message}`);
      }
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
      throw new Error('Blog JSON must be a JSON object.');
    }

    const rawContent = obj.content !== undefined ? obj.content : obj.markdown;
    if (rawContent !== undefined && typeof rawContent !== 'string') {
      throw new Error('Blog JSON "content" must be a single string.');
    }

    const tags = Array.isArray(obj.tags)
      ? obj.tags.map(t => String(t || '').trim()).filter(Boolean)
      : [];

    const recentArticles = Array.isArray(obj.recentArticles)
      ? obj.recentArticles.filter(a => a && typeof a === 'object').map(a => ({
          title: String(a.title || ''),
          author: String(a.author || ''),
          authorUrl: String(a.authorUrl || ''),
          date: String(a.date || ''),
          url: String(a.url || ''),
          image: String(a.image || a.coverUrl || a.cover || (Array.isArray(a.images) && a.images[0]) || ''),
          tags: Array.isArray(a.tags) ? a.tags.map(t => String(t || '').trim()).filter(Boolean) : []
        }))
      : null;

    return {
      title: String(obj.title || ''),
      author: String(obj.author || obj.lead || ''),
      authorUrl: String(obj.authorUrl || ''),
      date: String(obj.date || ''),
      domainToken: String(obj.domainToken || 'var(--g-h)'),
      tags,
      coverUrl: String(obj.coverUrl || obj.topImage || obj.cover || ''),
      slug: String(obj.slug || makeUnicodeSlug(obj.title || '')),
      recentArticles,
      content: typeof rawContent === 'string' ? rawContent : ''
    };
  }

  function serializeBlogJson(doc, pretty = true) {
    const payload = {
      title: String(doc?.title || ''),
      author: String(doc?.author || ''),
      authorUrl: String(doc?.authorUrl || ''),
      date: String(doc?.date || ''),
      domainToken: String(doc?.domainToken || 'var(--g-h)'),
      tags: Array.isArray(doc?.tags) ? doc.tags.map(t => String(t).trim()).filter(Boolean) : [],
      coverUrl: String(doc?.coverUrl || ''),
      slug: makeUnicodeSlug(doc?.title || ''),
      content: String(doc?.content !== undefined ? doc.content : (doc?.markdown || ''))
    };
    return JSON.stringify(payload, null, pretty ? 2 : 0);
  }

  const api = {
    escapeHtml,
    sanitizeId,
    sanitizeUrl,
    resolveAssetUrl,
    sanitizeHtml,
    protectFencedCodeBlocks,
    extractMultilineFootnotes,
    extractNestedDetails,
    protectMathExpressions,
    preprocessScientificMarkdown,
    makeUniqueSlug,
    makeUnicodeSlug,
    copyTextWithFallback,
    renderArticleInto,
    countReadableWords,
    parseFrontmatter,
    serializeFrontmatter,
    parseBlogJson,
    serializeBlogJson
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  } else {
    global.HERBlogRenderer = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
