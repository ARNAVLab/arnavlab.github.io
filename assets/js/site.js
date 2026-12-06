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
      // Keep paragraph breaks when the bio has more than one paragraph.
      const paras = source.querySelectorAll('p');
      const blocks = paras.length ? Array.from(paras) : [source];
      const text = blocks.map((el) => el.textContent.replace(/\s+/g, ' ').trim()).join('\n\n');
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

  // Email: the address is not in the page source. It is stored reversed and
  // base64-encoded in two halves, and only assembled when a visitor clicks.
  const emailBox = document.querySelector('.email[data-u]');
  const decode = (v) => atob(v).split('').reverse().join('');
  function revealEmail(focus) {
    if (!emailBox || emailBox.dataset.shown) return;
    const address = decode(emailBox.dataset.u) + '@' + decode(emailBox.dataset.d);
    const link = document.createElement('a');
    link.href = 'mailto:' + address;
    link.textContent = address;
    emailBox.replaceChildren(link);
    emailBox.dataset.shown = '1';
    if (focus) link.focus();
  }
  if (emailBox) {
    const btn = emailBox.querySelector('.email-reveal');
    if (btn) btn.addEventListener('click', () => revealEmail(true));
  }
  document.querySelectorAll('[data-email-jump]').forEach((a) => {
    a.addEventListener('click', () => revealEmail(false));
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
