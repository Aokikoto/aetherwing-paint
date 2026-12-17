/* Paint Booth 2.0 — experimental showroom layout (opt-in with ?ui=2, back with ?ui=1).
   Arranges the existing booth panels into an application workspace. Selection, catalog,
   3D rendering, scenes and export stay in the classic booth code; this file only adds
   the app bar, camera toolbar, photo mode and phone sheets, and talks to the stage
   through the aetherwing:camera / aetherwing:autorotate events. */
(() => {
  const html = document.documentElement;
  const KEY = 'aw-booth-ui';
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} }
  };
  const asked = new URLSearchParams(location.search).get('ui');
  if (asked === '2') store.set(KEY, '2');
  if (asked === '1') store.set(KEY, null);
  if (!(asked === '2' || (asked !== '1' && store.get(KEY) === '2'))) return;
  html.dataset.boothUi = '2';

  const root = document.querySelector('[data-paint-facility]');
  const shell = root?.querySelector('[data-booth-shell]');
  const room = root?.querySelector('[data-booth-room]');
  if (!root || !shell || !room) return;

  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const icon = {
    left: svg('<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M9 4v16"/>'),
    right: svg('<rect x="3" y="4" width="18" height="16" rx="1"/><path d="M15 4v16"/>'),
    search: svg('<circle cx="11" cy="11" r="6"/><path d="m20 20-4.2-4.2"/>'),
    archive: svg('<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v10h14V9M10 13h4"/>'),
    full: svg('<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'),
    hq: svg('<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>'),
    classic: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/>'),
    camera: svg('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>'),
    spin: svg('<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>')
  };

  /* ── App bar ───────────────────────────────────────────── */
  const bar = document.createElement('header');
  bar.className = 'aw-b2-bar';
  bar.innerHTML = `
    <a class="aw-b2-brand" href="/" aria-label="Aetherwing Paint Booth">
      <img src="/images/brand/aetherwing-logo.png" alt="" width="96" height="28"><b>Paint Booth</b>
    </a>
    <p class="aw-b2-context" aria-live="polite"><span><i>Garage</i> <strong data-b2-garage>—</strong></span><span><i>Driver</i> <strong data-b2-driver>—</strong></span></p>
    <div class="aw-b2-actions">
      <button type="button" class="aw-b2-btn aw-b2-hide-sm" data-b2-toggle="left" aria-pressed="true" aria-label="Show garage and driver panel">${icon.left}</button>
      <button type="button" class="aw-b2-btn" data-b2-search aria-label="Search paints">${icon.search}<span class="aw-b2-hide-sm">Search</span></button>
      <a class="aw-b2-btn" href="#archive" data-b2-archive aria-label="Archive Terminal">${icon.archive}<span class="aw-b2-hide-sm">Archive</span></a>
      <button type="button" class="aw-b2-btn aw-b2-hide-sm" data-b2-full aria-label="Fullscreen showroom" hidden>${icon.full}</button>
      <button type="button" class="aw-b2-btn aw-b2-hide-sm" data-b2-toggle="right" aria-pressed="true" aria-label="Show Scheme Dossier panel">${icon.right}</button>
      <a class="aw-b2-btn aw-b2-hide-sm" href="https://aetherwing.net/" aria-label="Aetherwing headquarters">${icon.hq}<span>HQ</span></a>
      <a class="aw-b2-btn" href="?ui=1" data-b2-classic aria-label="Switch to the classic Paint Booth" title="Classic Paint Booth">${icon.classic}<span class="aw-b2-hide-sm">Classic</span></a>
    </div>`;
  document.body.prepend(bar);
  const skip = document.querySelector('.skip-link');
  if (skip) document.body.prepend(skip);
  // The catalog source line ("published", "cached", "bundled") stays visible in the bar.
  const catalogStatus = root.querySelector('[data-catalog-status]');
  if (catalogStatus) bar.querySelector('.aw-b2-context').after(catalogStatus);

  // Keep the selected garage and driver visible at all times.
  const garageSource = root.querySelector('[data-active-garage]');
  const driverSource = root.querySelector('[data-active-driver]');
  const garageOut = bar.querySelector('[data-b2-garage]');
  const driverOut = bar.querySelector('[data-b2-driver]');
  const activeLeagueName = () => root.querySelector('[data-league-controls] .is-active div strong, [data-league-controls] .is-active strong')?.textContent?.trim();
  const syncContext = () => {
    garageOut.textContent = activeLeagueName() || garageSource?.textContent?.trim() || '—';
    driverOut.textContent = driverSource?.textContent?.trim() || '—';
  };
  new MutationObserver(syncContext).observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['class'] });
  syncContext();

  // Archive Terminal anchor.
  const archive = document.querySelector('[data-collection]');
  if (archive && !archive.id) archive.id = 'archive';
  // An upcoming-race reveal, when present, follows the workspace instead of pushing it down.
  const featured = document.querySelector('[data-featured-run]');
  if (featured && root.nextSibling) root.after(featured);

  // Keep ?ui=2 out of the address bar once remembered, so paint URLs stay canonical.
  if (asked === '2') history.replaceState(history.state, '', location.pathname + location.hash);

  /* ── Panels (desktop) ──────────────────────────────────── */
  const panelState = (side, open) => {
    html.dataset[side === 'left' ? 'b2Left' : 'b2Right'] = open ? 'open' : 'closed';
    const button = bar.querySelector(`[data-b2-toggle="${side}"]`);
    button?.setAttribute('aria-pressed', String(open));
    store.set(`aw-booth-ui-${side}`, open ? 'open' : 'closed');
  };
  for (const side of ['left', 'right']) {
    // On small tablets the Dossier is an overlay, so it starts closed there.
    const saved = store.get(`aw-booth-ui-${side}`);
    panelState(side, saved ? saved !== 'closed' : !(side === 'right' && matchMedia('(max-width: 1023.98px)').matches));
    bar.querySelector(`[data-b2-toggle="${side}"]`)?.addEventListener('click', (event) => {
      panelState(side, event.currentTarget.getAttribute('aria-pressed') !== 'true');
    });
  }

  /* ── Search, fullscreen ────────────────────────────────── */
  const rackSearch = root.querySelector('[data-rack-search]');
  bar.querySelector('[data-b2-search]')?.addEventListener('click', () => {
    if (!(rackSearch instanceof HTMLInputElement)) return;
    closeSheet(false);
    rackSearch.scrollIntoView({ block: 'nearest', behavior: 'auto' });
    rackSearch.focus();
  });
  const fullButton = bar.querySelector('[data-b2-full]');
  if (fullButton && document.fullscreenEnabled && shell.requestFullscreen) {
    fullButton.hidden = false;
    fullButton.addEventListener('click', () => {
      if (document.fullscreenElement) document.exitFullscreen?.();
      else shell.requestFullscreen().catch(() => {});
    });
    document.addEventListener('fullscreenchange', () => fullButton.setAttribute('aria-pressed', String(document.fullscreenElement === shell)));
  }

  /* ── Camera toolbar ────────────────────────────────────── */
  const views = [['reset', 'Reset', 'Reset camera'], ['front34', 'Front ¾', 'Front three-quarter view'], ['rear34', 'Rear ¾', 'Rear three-quarter view'], ['front', 'Front', 'Front view'], ['rear', 'Rear', 'Rear view'], ['left', 'Left', 'Left side view'], ['right', 'Right', 'Right side view'], ['top', 'Top', 'Overhead view']];
  const cam = document.createElement('div');
  cam.className = 'aw-b2-cam';
  cam.setAttribute('role', 'toolbar');
  cam.setAttribute('aria-label', 'Camera views');
  cam.innerHTML = `${views.map(([v, label, aria]) => `<button type="button" data-b2-view="${v}" aria-label="${aria}">${label}</button>`).join('')}
    <span class="aw-b2-cam-sep" aria-hidden="true"></span>
    <button type="button" data-b2-spin aria-pressed="false" aria-label="Automatic rotation">${icon.spin}</button>
    <button type="button" data-b2-photo aria-label="Photo mode: hide the interface">${icon.camera}</button>
    <span class="aw-b2-cam-note" data-b2-cam-note hidden>Camera views need a 3D model</span>`;
  room.append(cam);
  const exitPhoto = document.createElement('button');
  exitPhoto.type = 'button';
  exitPhoto.className = 'aw-b2-btn aw-b2-photo-exit';
  exitPhoto.textContent = 'Exit photo mode';
  room.append(exitPhoto);

  const camButtons = [...cam.querySelectorAll('[data-b2-view],[data-b2-spin]')];
  const camNote = cam.querySelector('[data-b2-cam-note]');
  const syncCamera = () => {
    const is3d = shell.dataset.renderMode === '3d';
    camButtons.forEach((b) => b.setAttribute('aria-disabled', String(!is3d)));
    camNote.hidden = is3d || !shell.dataset.renderMode || /loading/.test(shell.dataset.renderMode);
  };
  new MutationObserver(syncCamera).observe(shell, { attributes: true, attributeFilter: ['data-render-mode'] });
  syncCamera();
  cam.addEventListener('click', (event) => {
    const button = event.target.closest('button');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    if (button.dataset.b2View) document.dispatchEvent(new CustomEvent('aetherwing:camera', { detail: { view: button.dataset.b2View } }));
    if (button.hasAttribute('data-b2-spin')) document.dispatchEvent(new CustomEvent('aetherwing:autorotate', { detail: { on: button.getAttribute('aria-pressed') !== 'true' } }));
    if (button.hasAttribute('data-b2-photo')) setPhoto(true);
  });
  document.addEventListener('aetherwing:autorotate-state', (event) => cam.querySelector('[data-b2-spin]')?.setAttribute('aria-pressed', String(!!event.detail?.on)));

  let photoReturn = null;
  function setPhoto(on) {
    if (on) { photoReturn = document.activeElement; html.dataset.b2Photo = ''; exitPhoto.focus(); }
    else { delete html.dataset.b2Photo; (photoReturn instanceof HTMLElement ? photoReturn : cam.querySelector('[data-b2-photo]'))?.focus(); }
  }
  exitPhoto.addEventListener('click', () => setPhoto(false));

  /* ── Paint Rack: keep the selected scheme in view; arrow keys move along it. */
  const rack = root.querySelector('[data-paint-controls]');
  const revealActive = () => {
    const active = rack?.querySelector('.is-active');
    if (!rack || !active || active.hidden) return;
    const r = rack.getBoundingClientRect(), a = active.getBoundingClientRect();
    if (a.left < r.left || a.right > r.right) rack.scrollTo({ left: rack.scrollLeft + (a.left - r.left) - (r.width - a.width) / 2, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  };
  if (rack) {
    // Mark schemes whose approved image is missing or failed, so the card shows a placeholder.
    const markImage = (img) => { const card = img.closest('[data-rack-paint]'); if (card) card.toggleAttribute('data-b2-noimg', !img.getAttribute('src') && !img.dataset.src || (img.complete && img.getAttribute('src') && !img.naturalWidth)); };
    rack.addEventListener('error', (event) => { if (event.target instanceof HTMLImageElement) event.target.closest('[data-rack-paint]')?.setAttribute('data-b2-noimg', ''); }, true);
    rack.addEventListener('load', (event) => { if (event.target instanceof HTMLImageElement) event.target.closest('[data-rack-paint]')?.removeAttribute('data-b2-noimg'); }, true);
    rack.querySelectorAll('img').forEach(markImage);
    new MutationObserver(() => requestAnimationFrame(revealActive)).observe(rack, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    rack.addEventListener('keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      const items = [...rack.querySelectorAll(':scope > button')].filter((b) => !b.hidden && b.offsetParent);
      const i = items.indexOf(document.activeElement);
      if (i < 0) return;
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : Math.max(0, Math.min(items.length - 1, i + (event.key === 'ArrowRight' ? 1 : -1)));
      event.preventDefault();
      items[next].focus();
      items[next].scrollIntoView({ block: 'nearest', inline: 'nearest' });
    });
  }

  /* ── Phone sheets ──────────────────────────────────────── */
  const phone = matchMedia('(max-width: 820px)');
  const sheets = { garage: root.querySelector('.aw-garage-directory'), drivers: root.querySelector('.aw-driver-wall') };
  const titles = { garage: 'Garage Rail', drivers: 'Driver Stalls' };
  const scrim = document.createElement('button');
  scrim.type = 'button';
  scrim.className = 'aw-b2-scrim';
  scrim.tabIndex = -1;
  scrim.setAttribute('aria-label', 'Close panel');
  shell.append(scrim);
  for (const [name, panel] of Object.entries(sheets)) {
    if (!panel) continue;
    const head = document.createElement('div');
    head.className = 'aw-b2-sheet-head aw-b2-only';
    head.innerHTML = `<strong id="aw-b2-sheet-${name}">${titles[name]}</strong><button type="button" class="aw-b2-sheet-close">Close</button>`;
    panel.prepend(head);
    head.querySelector('button').addEventListener('click', () => closeSheet());
  }
  let sheetReturn = null;
  function openSheet(name, from) {
    const panel = sheets[name];
    if (!panel) return;
    sheetReturn = from || document.activeElement;
    html.dataset.b2Sheet = name;
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'true');
    panel.setAttribute('aria-labelledby', `aw-b2-sheet-${name}`);
    panel.scrollTop = 0;
    (panel.querySelector('.is-active') || panel.querySelector('.aw-b2-sheet-close'))?.focus({ preventScroll: true });
  }
  function closeSheet(restore = true) {
    const name = html.dataset.b2Sheet;
    if (!name) return;
    delete html.dataset.b2Sheet;
    const panel = sheets[name];
    panel?.removeAttribute('role'); panel?.removeAttribute('aria-modal'); panel?.removeAttribute('aria-labelledby');
    if (restore && sheetReturn instanceof HTMLElement) sheetReturn.focus({ preventScroll: true });
  }
  scrim.addEventListener('click', () => closeSheet());
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (html.dataset.b2Sheet) { closeSheet(); event.stopPropagation(); }
    else if ('b2Photo' in html.dataset) setPhoto(false);
  });
  phone.addEventListener('change', () => { if (!phone.matches) closeSheet(false); });

  // The existing booth dock (Booth / Garages / Drivers / Paints / Info) drives the sheets.
  const dock = root.querySelector('.aw-mobile-booth-console');
  dock?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-mobile-target]');
    if (!button || !phone.matches) return;
    const target = button.dataset.mobileTarget;
    if (target === 'garage' || target === 'drivers') {
      event.stopPropagation(); event.preventDefault();
      if (html.dataset.b2Sheet === target) closeSheet(); else { closeSheet(false); openSheet(target, button); }
    } else if (target === 'stage' || target === 'rack') {
      event.stopPropagation(); event.preventDefault();
      closeSheet(false);
      const el = target === 'stage' ? shell : root.querySelector('.aw-control-bench');
      el?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    } else {
      closeSheet(false);
    }
  }, true);
  // Program -> Driver -> Paint: picking a garage moves on to its Driver Stalls; picking a driver returns to the car.
  root.querySelector('[data-league-controls]')?.addEventListener('click', (event) => {
    if (!phone.matches || html.dataset.b2Sheet !== 'garage' || !event.target.closest('button')) return;
    setTimeout(() => openSheet('drivers', dock?.querySelector('[data-mobile-target="drivers"]')), 0);
  });
  root.querySelector('[data-driver-controls]')?.addEventListener('click', (event) => {
    if (!phone.matches || html.dataset.b2Sheet !== 'drivers' || !event.target.closest('button')) return;
    setTimeout(() => closeSheet(false), 0);
  });
})();
