/* ==========================================================================
   HER Club · Architectural Alert & Confirm Dialogs (lib/dialog.js)
   Replaces native window.alert / window.confirm with themed modals.
   ========================================================================== */

function ensureDialogStyles() {
  if (typeof document === 'undefined') return;
  if (document.getElementById('her-dialog-styles')) return;
  const style = document.createElement('style');
  style.id = 'her-dialog-styles';
  style.textContent = `
    .her-dlg-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(10, 10, 14, 0.62);
      z-index: 2500;
      display: grid;
      place-items: center;
      padding: 1rem;
    }
    .her-dlg-box {
      width: 100%;
      max-width: 440px;
      background: var(--surface, #ffffff);
      color: var(--ink, #1b1b1b);
      border: 2px solid var(--line, #1b1b1b);
      border-top: 5px solid transparent;
      border-image: var(--g-h, linear-gradient(135deg,#00122b,#003a7a 45%,#4aa3b8 75%,#f9d27a)) 1;
      padding: 1.25rem 1.35rem;
      font-family: var(--mono, monospace);
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
    }
    .her-dlg-box.is-danger {
      border-image: var(--g-e, linear-gradient(135deg,#12151f,#b3182f 65%,#ffc2ab)) 1;
    }
    .her-dlg-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding-bottom: 0.55rem;
      border-bottom: 1.5px solid var(--line, #1b1b1b);
    }
    .her-dlg-title {
      font-size: 0.92rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      margin: 0;
      display: inline-flex;
      align-items: center;
      gap: 0.45rem;
    }
    .her-dlg-close {
      border: 1.5px solid var(--line, #1b1b1b);
      background: var(--paper, #ffffff);
      color: var(--ink, #1b1b1b);
      width: 28px;
      height: 28px;
      display: grid;
      place-items: center;
      cursor: pointer;
      font-size: 1rem;
      line-height: 1;
    }
    .her-dlg-msg {
      margin: 0;
      font-size: 0.82rem;
      line-height: 1.6;
      color: var(--ink, #1b1b1b);
      word-break: break-word;
    }
    .her-dlg-foot {
      display: flex;
      justify-content: flex-end;
      flex-wrap: wrap;
      gap: 0.55rem;
      padding-top: 0.35rem;
    }
    .her-dlg-btn {
      padding: 0.5rem 1rem;
      border: 1.5px solid var(--line, #1b1b1b);
      background: var(--paper, #ffffff);
      color: var(--ink, #1b1b1b);
      font-family: var(--mono, monospace);
      font-size: 0.76rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      cursor: pointer;
      transition: background-color 0.16s ease, color 0.16s ease;
    }
    .her-dlg-btn:hover {
      background: var(--tint, #f5f5f3);
    }
    .her-dlg-btn.is-primary {
      background: var(--btn-bg, #1b1b1b);
      color: var(--btn-fg, #ffffff);
    }
    .her-dlg-btn.is-primary:hover {
      opacity: 0.9;
    }
    .her-dlg-btn.is-danger {
      background: #b3182f;
      color: #ffffff;
      border-color: #1b1b1b;
    }
  `;
  document.head.appendChild(style);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function openDialog({ title = 'Notice', message = '', confirmText = 'OK', cancelText = null, danger = false }) {
  if (typeof document === 'undefined') {
    return Promise.resolve(Boolean(cancelText === null));
  }
  ensureDialogStyles();

  return new Promise(resolve => {
    const backdrop = document.createElement('div');
    backdrop.className = 'her-dlg-backdrop';
    backdrop.setAttribute('role', 'dialog');
    backdrop.setAttribute('aria-modal', 'true');

    const iconClass = danger ? 'bi-exclamation-triangle-fill' : 'bi-info-circle-fill';
    backdrop.innerHTML = `
      <div class="her-dlg-box${danger ? ' is-danger' : ''}">
        <div class="her-dlg-head">
          <h3 class="her-dlg-title"><i class="bi ${iconClass}" aria-hidden="true"></i> ${escapeHtml(title)}</h3>
          <button type="button" class="her-dlg-close" data-dlg-cancel aria-label="Close">&times;</button>
        </div>
        <p class="her-dlg-msg">${escapeHtml(message)}</p>
        <div class="her-dlg-foot">
          ${cancelText !== null ? `<button type="button" class="her-dlg-btn" data-dlg-cancel>${escapeHtml(cancelText)}</button>` : ''}
          <button type="button" class="her-dlg-btn ${danger ? 'is-danger' : 'is-primary'}" data-dlg-ok>${escapeHtml(confirmText)}</button>
        </div>
      </div>
    `;

    const cleanup = (result) => {
      document.removeEventListener('keydown', onKey);
      if (backdrop.parentNode) backdrop.parentNode.removeChild(backdrop);
      resolve(result);
    };

    const onKey = (e) => {
      if (e.key === 'Escape') cleanup(false);
    };

    backdrop.addEventListener('click', e => {
      if (e.target === backdrop || e.target.closest('[data-dlg-cancel]')) {
        cleanup(false);
      } else if (e.target.closest('[data-dlg-ok]')) {
        cleanup(true);
      }
    });

    document.addEventListener('keydown', onKey);
    document.body.appendChild(backdrop);
    backdrop.querySelector('[data-dlg-ok]')?.focus();
  });
}

export function showConfirmModal({
  title = 'Confirm Action',
  message = '',
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = false
} = {}) {
  return openDialog({ title, message, confirmText, cancelText, danger });
}

export function showAlertModal({
  title = 'Notice',
  message = '',
  okText = 'OK',
  danger = false
} = {}) {
  return openDialog({ title, message, confirmText: okText, cancelText: null, danger }).then(() => undefined);
}
