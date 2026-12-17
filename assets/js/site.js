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

  // Analytics. GoatCounter counts page views (its script tag is at the end of
  // each page). Clicks on links that leave the site, and on the email link,
  // are counted as events named by where they go, for example
  // out/doi.org/10.65109/qukg3251, with the paper or project title as the
  // label. If GoatCounter is blocked or has not loaded, nothing happens.
  const squash = (s) => (s || '').replace(/\s+/g, ' ').trim();
  function countOutbound(e) {
    if (e.type === 'auxclick' && e.button !== 1) return;
    const a = e.target.closest && e.target.closest('a[href]');
    const gc = window.goatcounter;
    if (!a || !gc || typeof gc.count !== 'function') return;
    let url;
    try { url = new URL(a.href, location.href); } catch (_) { return; }
    if (url.protocol === 'mailto:') {
      // Counted without the address.
      gc.count({ path: 'email', title: 'Email link', event: true });
      return;
    }
    if (!/^https?:$/.test(url.protocol) || url.host === location.host) return;
    const path = 'out/' + url.host + url.pathname.replace(/\/$/, '');
    const label = squash(a.textContent) || squash(a.getAttribute('aria-label'));
    const item = a.closest('.pub, .paper, .project, .course, .news-item');
    const heading = item && item.querySelector('h3, .title');
    const context = heading && !heading.contains(a) ? squash(heading.textContent) : '';
    gc.count({ path, title: context ? context + ': ' + label : label, event: true });
  }
  document.addEventListener('click', countOutbound, true);
  document.addEventListener('auxclick', countOutbound, true);

  // Links to an item inside the folded "Earlier news" open it first.
  function revealTarget() {
    const id = decodeURIComponent(window.location.hash.slice(1));
    if (!id || id === 'review') return;
    const el = document.getElementById(id);
    const fold = el && el.closest('details');
    if (fold && !fold.open) {
      fold.open = true;
      el.scrollIntoView();
    }
  }
  window.addEventListener('hashchange', revealTarget);
  revealTarget();

  // Review mode: add ?review to the address to outline every fact to check.
  // Also shows placeholder links still waiting for an address, and the
  // student work area while it is empty. Works as ?review or #review.
  if (/[?&]review\b/.test(window.location.search) || window.location.hash === '#review') {
    document.documentElement.classList.add('review');
    const facts = document.querySelectorAll('[data-verify]').length;
    const links = document.querySelectorAll('a[data-kind][href=""]').length;
    const banner = document.createElement('p');
    banner.className = 'review-banner';
    banner.setAttribute('role', 'status');
    banner.textContent = `Review mode: ${facts} facts to check, outlined in red, and ${links} placeholder links waiting for an address, marked +. Leave review mode by removing ?review or #review from the address.`;
    document.body.append(banner);
  }
})();
