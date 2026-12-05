(() => {
  'use strict';

  // Publication filters
  const buttons = document.querySelectorAll('[data-filter]');
  const pubs = document.querySelectorAll('.pub');
  const status = document.querySelector('.filter-status');
  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = btn.dataset.filter;
      let shown = 0;
      buttons.forEach((b) => b.setAttribute('aria-pressed', String(b === btn)));
      pubs.forEach((p) => {
        const match = filter === 'all' || p.dataset.thread === filter;
        p.hidden = !match;
        if (match) shown++;
      });
      if (status) status.textContent = filter === 'all' ? '' : `Showing ${shown} of ${pubs.length}`;
    });
  });

  // Copy bio
  document.querySelectorAll('[data-copy]').forEach((btn) => {
    const original = btn.textContent;
    btn.addEventListener('click', async () => {
      const source = document.querySelector(btn.dataset.copy);
      if (!source) return;
      const text = source.textContent.replace(/\s+/g, ' ').trim();
      try {
        await navigator.clipboard.writeText(text);
        btn.textContent = 'Copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(source);
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        btn.textContent = 'Selected, press Ctrl+C or ⌘C';
      }
      setTimeout(() => { btn.textContent = original; }, 2400);
    });
  });

  // Review mode: add ?review to the address to outline every fact to check.
  if (/[?&]review\b/.test(window.location.search)) {
    document.documentElement.classList.add('review');
    const count = document.querySelectorAll('[data-verify]').length;
    const banner = document.createElement('p');
    banner.className = 'review-banner';
    banner.setAttribute('role', 'status');
    banner.textContent = `Review mode: ${count} items outlined in red need checking. Remove ?review from the address to hide this.`;
    document.body.append(banner);
  }
})();
