'use strict';

// Ta-da's page script. The address's fragment chooses the screen; text from a
// link reaches the page only through textContent and field values.

(function () {
  const STORE_KEY = 'tada.parent';
  const LAST_KEY = 'tada.last';

  // The iOS app runs this same page at capacitor://localhost, an address nobody
  // else can open, so the links it makes point at the website.
  const WEB_URL = 'https://yeetsoft.github.io/ta-da/';
  const NATIVE = !!window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' &&
    window.Capacitor.isNativePlatform();

  const $ = (id) => document.getElementById(id);

  const parentScreen = $('parent');
  const kidScreen = $('kid');
  const kidInput = $('kid-name');
  const parentInput = $('parent-name');
  const choreBox = $('chores');
  const addButton = $('add');
  const sendButton = $('send');
  const copyButton = $('copy');
  const doneButton = $('done');
  const linkBox = $('link-box');
  const linkField = $('link');
  const badLink = $('bad-link');

  let form = loadForm();
  let parentBuilt = false;
  let copyTimer = 0;
  // True from a tap on the gear until a chart opens again, so the setup screen
  // is not swapped for the last chart. A relaunch forgets it and opens the grid.
  let editing = false;

  function defaults() {
    return { kid: '', parent: '', chores: Tada.DEFAULT_CHORES.slice() };
  }

  function loadForm() {
    try {
      const raw = window.localStorage.getItem(STORE_KEY);
      if (!raw) return defaults();
      const saved = JSON.parse(raw);
      if (!saved || typeof saved.kid !== 'string' || typeof saved.parent !== 'string') return defaults();
      if (!Array.isArray(saved.chores) || saved.chores.length < 1) return defaults();
      if (!saved.chores.every((c) => typeof c === 'string')) return defaults();
      return {
        kid: saved.kid.slice(0, Tada.LIMITS.name),
        parent: saved.parent.slice(0, Tada.LIMITS.name),
        chores: saved.chores.slice(0, Tada.LIMITS.chores),
      };
    } catch (err) {
      return defaults();
    }
  }

  function saveForm() {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(form));
    } catch (err) {
      // Storage refused: the form still works for this visit.
    }
  }

  function currentLink() {
    return (NATIVE ? WEB_URL : window.location.href.split('#')[0]) + '#' + Tada.encode(form);
  }

  // ---- the parent's screen ----

  function choreRow(index) {
    const row = document.createElement('div');
    row.className = 'row';

    const input = document.createElement('input');
    input.type = 'text';
    input.value = form.chores[index];
    input.maxLength = Tada.LIMITS.chore;
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Chore ' + (index + 1));
    input.addEventListener('input', () => {
      form.chores[index] = input.value;
      changed();
    });

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'remove';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove chore ' + (index + 1));
    remove.disabled = form.chores.length <= 1;
    remove.addEventListener('click', () => {
      form.chores.splice(index, 1);
      drawChores();
      changed();
      const inputs = choreBox.querySelectorAll('input');
      if (inputs.length) inputs[Math.min(index, inputs.length - 1)].focus();
    });

    row.appendChild(input);
    row.appendChild(remove);
    return row;
  }

  function drawChores() {
    choreBox.textContent = '';
    form.chores.forEach((_, i) => choreBox.appendChild(choreRow(i)));
    addButton.disabled = form.chores.length >= Tada.LIMITS.chores;
  }

  function changed() {
    saveForm();
    const chart = Tada.clean(form);
    const ready = chart.chores.length > 0;
    sendButton.textContent = NATIVE ? 'Send link' : Tada.sendLinkLabel(chart);
    sendButton.disabled = !ready;
    copyButton.disabled = !ready;
    doneButton.disabled = !ready;
    if (!linkBox.hidden) linkField.value = currentLink();
  }

  function showLink() {
    linkField.value = currentLink();
    linkBox.hidden = false;
    linkField.focus();
    linkField.select();
  }

  function resetCopyLabel() {
    copyButton.textContent = 'Copy link';
  }

  function copyLink() {
    const link = currentLink();
    const clip = navigator.clipboard;
    if (!clip || typeof clip.writeText !== 'function') {
      showLink();
      return;
    }
    let result;
    try {
      result = clip.writeText(link);
    } catch (err) {
      showLink();
      return;
    }
    Promise.resolve(result).then(
      () => {
        copyButton.textContent = 'Copied';
        clearTimeout(copyTimer);
        copyTimer = setTimeout(resetCopyLabel, 2000);
      },
      showLink
    );
  }

  // True when the share sheet was closed without sending: not a failure.
  function wasCancelled(err) {
    return !!err && (err.name === 'AbortError' || err.message === 'Share canceled');
  }

  function shareLink() {
    const chart = Tada.clean(form);
    let result;
    try {
      const message = { text: Tada.shareText(chart), url: currentLink() };
      result = NATIVE ? window.Capacitor.Plugins.Share.share(message) : navigator.share(message);
    } catch (err) {
      showLink();
      return;
    }
    Promise.resolve(result).catch((err) => {
      if (!wasCancelled(err)) showLink();
    });
  }

  function buildParent() {
    if (parentBuilt) return;
    parentBuilt = true;
    kidInput.value = form.kid;
    parentInput.value = form.parent;
    kidInput.addEventListener('input', () => { form.kid = kidInput.value; changed(); });
    parentInput.addEventListener('input', () => { form.parent = parentInput.value; changed(); });
    addButton.addEventListener('click', () => {
      if (form.chores.length >= Tada.LIMITS.chores) return;
      form.chores.push('');
      drawChores();
      changed();
      const inputs = choreBox.querySelectorAll('input');
      inputs[inputs.length - 1].focus();
    });
    copyButton.addEventListener('click', copyLink);
    sendButton.addEventListener('click', shareLink);
    sendButton.hidden = !NATIVE && typeof navigator.share !== 'function';
    doneButton.addEventListener('click', () => { window.location.hash = Tada.encode(form); });
    if (NATIVE) {
      // In the app: Done and Send link, side by side.
      $('intro').textContent = 'Pick the chores, then tap Done.';
      $('setup-actions').classList.add('pair');
      doneButton.hidden = false;
      sendButton.classList.remove('primary');
      copyButton.hidden = true;
    }
    drawChores();
    changed();
  }

  // ---- the kid's grid ----

  const grid = $('grid');
  const memoryNote = $('memory');
  const clearNote = $('clear');
  const star = $('star');

  // The screen in front of the kid: { chart, key, photos, urls, status, tiles,
  // changedAt, cleared }. photos maps a slot to its stored record, urls a slot
  // to the object URL showing it, status a slot to 'saving' or 'failed'.
  // changedAt is the chart's own last change, for the clear line's time;
  // cleared is true once a sweep has cleared this chart's photos, until the
  // next one lands. Anything that answers late checks that its session is
  // still this one.
  let session = null;
  let store = null;
  const storeReady = openStore();
  let sweeping = null;

  function openStore() {
    let idb;
    try {
      idb = window.indexedDB;
    } catch (err) {
      idb = undefined;
    }
    return TadaStore.open(idb).then((opened) => { store = opened; return opened; });
  }

  function reducedMotion() {
    return typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function revokeUrl(s, slot) {
    const url = s.urls.get(slot);
    if (url) URL.revokeObjectURL(url);
    s.urls.delete(slot);
  }

  // ---- the Show view ----

  const shareBar = $('share-bar');
  const showButton = $('show-btn');
  const showView = $('show');
  const showTitle = $('show-title');
  const showCount = $('show-count');
  const showScroll = $('show-scroll');
  const showList = $('show-list');
  const showClose = $('show-close');
  let showOpener = null;

  // The buttons under the grid: there from the first photo.
  function updateBar(s) {
    showButton.hidden = !s || s.photos.size === 0;
    shareBar.hidden = showButton.hidden;
    picture = null;
    photosVersion++;
    if (!s) return;
    showButton.textContent = Tada.showLabel(s.chart);
    if (!sending) pictureButton.textContent = Tada.sendLabel(s.chart);
  }

  // ---- sending the picture ----

  const pictureButton = $('send-btn');
  // A picture the browser would not share because making it took too long after
  // the tap; the next tap sends it at once. Any change to the photos drops it.
  let picture = null;
  let photosVersion = 0;
  let sending = false;

  function canSendPicture() {
    if (NATIVE) return true;
    try {
      return typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [new File(['x'], 'chores.jpg', { type: 'image/jpeg' })] });
    } catch (err) {
      return false;
    }
  }

  function toBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result.slice(reader.result.indexOf(',') + 1));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  async function sharePicture(blob) {
    if (NATIVE) {
      await window.Capacitor.Plugins.PictureShare.share({ data: await toBase64(blob) });
    } else {
      await navigator.share({ files: [new File([blob], 'chores.jpg', { type: 'image/jpeg' })] });
    }
  }

  async function sendPicture() {
    const s = session;
    if (!s || sending || s.photos.size === 0) return;
    const version = photosVersion;
    let blob = picture;
    let label = null;
    sending = true;
    pictureButton.disabled = true;
    try {
      if (!blob) {
        pictureButton.textContent = Tada.TEXT.making;
        blob = await TadaPicture.make(s.chart, new Map(s.photos));
        if (s !== session) return;
      }
      await sharePicture(blob);
    } catch (err) {
      if (err && err.name === 'NotAllowedError' && !picture) {
        if (version === photosVersion) picture = blob;
        label = Tada.TEXT.sendAgain;
      } else if (!wasCancelled(err)) {
        label = Tada.TEXT.sendFailed;
      }
    } finally {
      sending = false;
      pictureButton.disabled = false;
      if (session) pictureButton.textContent = s === session && label ? label : Tada.sendLabel(session.chart);
    }
  }

  pictureButton.hidden = !canSendPicture();
  pictureButton.addEventListener('click', sendPicture);

  // The Show view: every chore in order, a done one with its photo whole, under
  // its name. The photos use the grid's own object URLs; this makes and revokes none.
  function renderShow(s) {
    showTitle.textContent = Tada.choresTitle(s.chart);
    showCount.textContent = Tada.countText(s.photos.size, s.chart.chores.length);
    showList.textContent = '';
    for (const row of Tada.showRows(s.chart, s.photos)) {
      const li = el('li');
      const record = s.photos.get(row.slot);
      const url = s.urls.get(row.slot);
      if (row.done && record && url) {
        const name = el('p', 'row-name', row.chore + ' ');
        const mark = el('span', 'row-star', '★');
        mark.setAttribute('aria-hidden', 'true');
        name.appendChild(mark);
        li.appendChild(name);
        const btn = el('button', 'photo-btn');
        btn.type = 'button';
        btn.setAttribute('data-slot', String(row.slot));
        btn.style.setProperty('--ar', record.w + ' / ' + record.h);
        const img = document.createElement('img');
        img.src = url;
        img.width = record.w;
        img.height = record.h;
        img.decoding = 'async';
        img.alt = Tada.photoAlt(row.chore);
        btn.appendChild(img);
        li.appendChild(btn);
      } else {
        const block = el('div', 'todo');
        block.style.background = row.colour;
        block.appendChild(document.createTextNode(row.chore));
        block.appendChild(el('span', 'hint', Tada.TEXT.notDone));
        li.appendChild(block);
      }
      showList.appendChild(li);
    }
  }

  function openShow(opener) {
    if (!session || session.photos.size === 0) return;
    closeShow(false);
    showOpener = opener || showButton;
    renderShow(session);
    showView.hidden = false;
    document.documentElement.classList.add('show-open');
    showScroll.scrollTop = 0;
    showClose.focus();
  }

  function closeShow(refocus) {
    closeViewer(false);
    if (showView.hidden) return;
    showView.hidden = true;
    showList.textContent = '';
    document.documentElement.classList.remove('show-open');
    const back = showOpener && !showOpener.hidden ? showOpener : showButton;
    showOpener = null;
    if (refocus && !back.hidden) back.focus();
  }

  // ---- the full-screen viewer ----

  // One photo at a time in a row the browser scrolls and snaps; no touch or
  // pointer handler. Buttons and keys only set the row's scrollLeft, and the
  // scroll listener is the one place that says which photo is in view.
  const viewer = $('viewer');
  const viewerRow = $('viewer-row');
  const viewerName = $('viewer-name');
  const viewerPlace = $('viewer-place');
  const viewerPrev = $('viewer-prev');
  const viewerNext = $('viewer-next');
  const viewerClose = $('viewer-close');
  let viewShown = [];
  let viewIndex = 0;
  let aligning = false;

  function go(i) {
    viewerRow.scrollLeft = i * viewerRow.clientWidth;
  }

  function showSlide(i) {
    const count = viewShown.length;
    if (count < 1) return;
    viewIndex = i;
    viewerName.textContent = viewShown[i].chore;
    viewerPlace.textContent = Tada.placeText(i + 1, count);
    viewerPrev.disabled = i <= 0;
    viewerNext.disabled = i >= count - 1;
    const focused = document.activeElement;
    if (focused === viewerPrev && viewerPrev.disabled) viewerClose.focus();
    if (focused === viewerNext && viewerNext.disabled) viewerClose.focus();
  }

  function openViewer(slot) {
    if (!session) return;
    viewShown = Tada.shownPhotos(session.chart, session.photos).filter((p) => session.urls.has(p.slot));
    const index = viewShown.findIndex((p) => p.slot === slot);
    if (index < 0) { viewShown = []; return; }
    viewerRow.textContent = '';
    for (const p of viewShown) {
      const slide = el('div', 'slide');
      const img = document.createElement('img');
      img.src = session.urls.get(p.slot);
      img.decoding = 'async';
      img.loading = 'lazy';
      img.alt = Tada.photoAlt(p.chore);
      slide.appendChild(img);
      viewerRow.appendChild(slide);
    }
    viewer.hidden = false;
    go(index);
    showSlide(index);
    viewerClose.focus();
  }

  // Hides the viewer; true if it was open. With `refocus`, focus goes to the
  // photo's button in the Show view, scrolled into view.
  function closeViewer(refocus) {
    if (viewer.hidden) return false;
    const slot = viewShown[viewIndex] ? viewShown[viewIndex].slot : -1;
    viewer.hidden = true;
    viewerRow.textContent = '';
    viewShown = [];
    if (refocus) {
      const back = showList.querySelector('[data-slot="' + slot + '"]');
      if (back) {
        back.focus();
        back.scrollIntoView({ block: 'nearest' });
      }
    }
    return true;
  }

  viewerRow.addEventListener('scroll', () => {
    if (aligning || viewer.hidden) return;
    showSlide(Tada.slideAt(viewerRow.scrollLeft, viewerRow.clientWidth, viewShown.length));
  });
  window.addEventListener('resize', () => {
    if (viewer.hidden) return;
    aligning = true;
    go(viewIndex);
    requestAnimationFrame(() => { aligning = false; });
  });
  viewerPrev.addEventListener('click', () => go(Tada.step(viewIndex, -1, viewShown.length)));
  viewerNext.addEventListener('click', () => go(Tada.step(viewIndex, 1, viewShown.length)));
  viewerClose.addEventListener('click', () => closeViewer(true));
  showList.addEventListener('click', (event) => {
    const btn = event.target.closest ? event.target.closest('.photo-btn') : null;
    if (btn) openViewer(Number(btn.getAttribute('data-slot')));
  });

  showButton.addEventListener('click', () => openShow(showButton));
  showClose.addEventListener('click', () => closeShow(true));
  document.addEventListener('keydown', (event) => {
    if (!viewer.hidden) {
      const count = viewShown.length;
      if (event.key === 'Escape') {
        closeViewer(true);
      } else if (event.key === 'ArrowLeft') {
        event.preventDefault();
        go(Tada.step(viewIndex, -1, count));
      } else if (event.key === 'ArrowRight') {
        event.preventDefault();
        go(Tada.step(viewIndex, 1, count));
      } else if (event.key === 'Home') {
        event.preventDefault();
        go(0);
      } else if (event.key === 'End') {
        event.preventDefault();
        go(count - 1);
      } else if (event.key === 'Tab') {
        event.preventDefault();
        const stops = [viewerPrev, viewerClose, viewerNext].filter((b) => !b.disabled);
        const at = stops.indexOf(document.activeElement);
        const next = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
        stops[next].focus();
      }
      return;
    }
    if (showView.hidden) return;
    if (event.key === 'Escape') {
      closeShow(true);
    } else if (event.key === 'Tab') {
      // Tab cycles the scroller and Close, so a keyboard can scroll.
      event.preventDefault();
      const stops = [showScroll, showClose];
      const at = stops.indexOf(document.activeElement);
      const next = event.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
      stops[next].focus();
    }
  });

  function endSession() {
    closeShow(false);
    updateBar(null);
    if (!session) return;
    for (const slot of Array.from(session.urls.keys())) revokeUrl(session, slot);
    session = null;
  }

  function showMemory() {
    memoryNote.textContent = Tada.TEXT.memory;
    memoryNote.hidden = !store || store.kept;
  }

  function showNotes(s) {
    if (s.photos.size > 0) {
      clearNote.textContent = Tada.clearLine(new Date(Tada.expiresAt(s.changedAt)));
      clearNote.hidden = false;
    } else if (s.cleared) {
      clearNote.textContent = Tada.clearedLine();
      clearNote.hidden = false;
    } else {
      clearNote.hidden = true;
    }
  }

  // Clears a session that a sweep found expired: the tiles empty in place,
  // their object URLs revoked, the greeting and count go back to empty.
  function clearSession(s) {
    for (const slot of Array.from(s.urls.keys())) revokeUrl(s, slot);
    s.photos.clear();
    s.status.clear();
    for (let slot = 0; slot < s.tiles.length; slot++) renderTile(s, slot);
    updateHeader(s, false);
    s.changedAt = null;
    s.cleared = true;
    showNotes(s);
    closeShow(false);
    updateBar(s);
  }

  // Sweeps every chart for expired photos, clearing the open session's grid
  // in place if it was one of them. Never runs twice at once.
  function sweepNow() {
    if (sweeping) return sweeping;
    sweeping = storeReady
      .then((opened) => opened.sweep(Date.now()))
      .then((keys) => {
        if (session && keys.includes(session.key)) clearSession(session);
        return keys;
      });
    sweeping.then(
      () => { sweeping = null; },
      () => { sweeping = null; }
    );
    return sweeping;
  }

  function updateHeader(s, pop) {
    const total = s.chart.chores.length;
    const done = s.photos.size;
    $('hello').textContent = Tada.headline(s.chart, done, total);
    $('count').textContent = Tada.countText(done, total);
    if (pop && !reducedMotion()) {
      star.classList.remove('pop');
      void star.offsetWidth;
      star.classList.add('pop');
    }
    if (!showView.hidden) {
      if (done > 0) {
        const wasOpen = closeViewer(false);
        renderShow(s);
        if (wasOpen) showClose.focus();
      } else {
        closeShow(false);
      }
    }
  }

  star.addEventListener('animationend', () => star.classList.remove('pop'));

  function closeActions(except) {
    if (!session) return;
    for (const tile of session.tiles) {
      if (tile.li !== except && tile.li.classList.contains('open')) {
        tile.li.classList.remove('open');
        const actions = tile.li.querySelector('.actions');
        if (actions) actions.hidden = true;
        const face = tile.li.querySelector('.face');
        if (face && face.tagName === 'BUTTON') face.setAttribute('aria-expanded', 'false');
      }
    }
  }

  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function renderTile(s, slot) {
    const tile = s.tiles[slot];
    const li = tile.li;
    const input = tile.input;
    const chore = s.chart.chores[slot];
    const record = s.photos.get(slot);
    const status = s.status.get(slot);

    li.textContent = '';
    li.classList.remove('open');
    li.classList.toggle('busy', status === 'saving');
    li.classList.toggle('photo', !!record);
    input.disabled = status === 'saving';
    li.appendChild(input);

    if (!record) {
      input.removeAttribute('aria-label');
      const face = el('label', 'face');
      face.htmlFor = input.id;
      face.appendChild(el('span', 'name', chore));
      const hint = status === 'saving' ? Tada.TEXT.saving
        : status === 'failed' ? Tada.TEXT.failed
        : Tada.TEXT.snap;
      face.appendChild(el('span', 'hint', hint));
      li.appendChild(face);
      return;
    }

    if (!s.urls.has(slot)) {
      s.urls.set(slot, URL.createObjectURL(new Blob([record.bytes], { type: record.type })));
    }
    input.setAttribute('aria-label', 'Retake ' + chore);

    const face = el('button', 'face');
    face.type = 'button';
    face.setAttribute('aria-expanded', 'false');
    const img = document.createElement('img');
    img.src = s.urls.get(slot);
    img.alt = Tada.photoAlt(chore);
    face.appendChild(img);
    const bar = el('span', 'namebar');
    bar.setAttribute('aria-hidden', 'true');
    bar.appendChild(el('span', 'label', chore));
    bar.appendChild(el('span', 'gold', '\u2605'));
    face.appendChild(bar);
    li.appendChild(face);

    if (status) {
      li.appendChild(el('p', 'note', status === 'saving' ? Tada.TEXT.saving : Tada.TEXT.failed));
    }

    const actions = el('div', 'actions');
    actions.hidden = true;
    const retake = el('label', 'act', 'Retake');
    retake.htmlFor = input.id;
    const remove = el('button', 'act', 'Remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', 'Remove the photo of ' + chore);
    remove.addEventListener('click', () => removePhoto(s, slot));
    actions.appendChild(retake);
    actions.appendChild(remove);
    li.appendChild(actions);
  }

  function removePhoto(s, slot) {
    if (s !== session || !s.photos.has(slot)) return;
    s.photos.delete(slot);
    revokeUrl(s, slot);
    s.status.delete(slot);
    renderTile(s, slot);
    updateHeader(s, false);
    updateBar(s);
    const now = Date.now();
    store.remove(s.key, slot, now).then(() => {
      if (s !== session) return;
      s.changedAt = now;
      showMemory();
      showNotes(s);
    });
  }

  function takePhoto(s, slot, file) {
    const now = Date.now();
    s.status.set(slot, 'saving');
    renderTile(s, slot);
    TadaPhoto.shrink(file).then(
      (photo) => store.put(s.key, slot, photo, now).then(() => {
        if (s !== session) return;
        const total = s.chart.chores.length;
        const before = s.photos.size;
        revokeUrl(s, slot);
        s.photos.set(slot, { slot, at: now, type: photo.type, bytes: photo.bytes, w: photo.w, h: photo.h });
        s.status.delete(slot);
        renderTile(s, slot);
        updateHeader(s, before < total && s.photos.size === total);
        updateBar(s);
        s.changedAt = now;
        s.cleared = false;
        showMemory();
        showNotes(s);
      }),
      () => {
        if (s !== session) return;
        s.status.set(slot, 'failed');
        renderTile(s, slot);
      }
    );
  }

  function buildGrid(s) {
    grid.textContent = '';
    s.chart.chores.forEach((_, slot) => {
      const li = document.createElement('li');
      li.className = 'tile';
      li.style.background = Tada.COLOURS[slot % Tada.COLOURS.length];
      const input = document.createElement('input');
      input.type = 'file';
      input.id = 'photo-' + slot;
      input.accept = 'image/*';
      input.setAttribute('capture', 'environment');
      input.className = 'visually-hidden';
      input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        input.value = '';
        if (file && s === session) takePhoto(s, slot, file);
      });
      s.tiles.push({ li, input });
      grid.appendChild(li);
      renderTile(s, slot);
    });
    updateHeader(s, false);
    showMemory();
    showNotes(s);
    updateBar(s);
  }

  // A tap on a photo tile shows or hides Retake and Remove; a tap anywhere else
  // hides them. Taps that start on the two buttons, or on the input, are theirs.
  document.addEventListener('click', (event) => {
    if (!session) return;
    const target = event.target;
    const tileEl = target.closest ? target.closest('.tile') : null;
    closeActions(tileEl);
    if (!tileEl || !tileEl.classList.contains('photo') || tileEl.classList.contains('busy')) return;
    if (target.closest('.actions') || target.tagName === 'INPUT') return;
    const actions = tileEl.querySelector('.actions');
    const face = tileEl.querySelector('.face');
    const open = !tileEl.classList.contains('open');
    tileEl.classList.toggle('open', open);
    actions.hidden = !open;
    face.setAttribute('aria-expanded', open ? 'true' : 'false');
  });

  function showKid(chart) {
    endSession();
    parentScreen.hidden = true;
    kidScreen.hidden = true;
    const s = {
      chart,
      key: Tada.key(chart),
      photos: new Map(),
      urls: new Map(),
      status: new Map(),
      tiles: [],
      changedAt: null,
      cleared: false,
    };
    session = s;
    sweepNow()
      .then(() => storeReady)
      .then((opened) => opened.status(s.key).then((st) => {
        if (s !== session) return [];
        s.changedAt = st.changedAt;
        s.cleared = st.clearedAt != null;
        return opened.photos(s.key);
      }))
      .then((list) => {
        if (s !== session) return;
        for (const record of list) {
          if (record.slot >= 0 && record.slot < chart.chores.length) s.photos.set(record.slot, record);
        }
        buildGrid(s);
        kidScreen.hidden = false;
        window.scrollTo(0, 0);
      });
  }

  // ---- choosing the screen ----

  // The app has no address bar, so the grid needs its own way back to setup.
  $('edit').hidden = !NATIVE;
  $('edit').addEventListener('click', () => {
    editing = true;
    window.location.hash = '';
  });

  // True when the page was opened from the home screen or in the iOS app, not in a browser tab.
  function standalone() {
    try {
      return NATIVE || window.navigator.standalone === true ||
        (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches);
    } catch (err) {
      return false;
    }
  }

  function lastChart() {
    try {
      return window.localStorage.getItem(LAST_KEY);
    } catch (err) {
      return null;
    }
  }

  function rememberChart(fragment) {
    try {
      window.localStorage.setItem(LAST_KEY, fragment);
    } catch (err) {
      // Storage refused: the grid still opens from its link.
    }
  }

  function render() {
    const asked = window.location.hash.slice(1);
    // A home-screen icon may open with no fragment: put the last chart's back.
    const fragment = Tada.startFragment(asked, asked || editing ? null : lastChart(), standalone());
    if (fragment !== asked) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search + '#' + fragment);
    }
    const chart = fragment ? Tada.decode(fragment) : null;
    if (chart) {
      editing = false;
      rememberChart(fragment);
      showKid(chart);
      return;
    }
    endSession();
    kidScreen.hidden = true;
    parentScreen.hidden = false;
    badLink.hidden = !fragment;
    buildParent();
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', render);
  window.addEventListener('pageshow', sweepNow);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sweepNow();
  });
  setInterval(sweepNow, 60000);
  render();

  // ---- offline ----

  // sw.js keeps the page and its files for the next launch with no connection.
  // The iOS app carries its files, and a page opened from disk has no worker, and nothing here may break it.
  try {
    if (!NATIVE && 'serviceWorker' in navigator && window.location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
  } catch (err) {
    // No worker: the page works as before.
  }
})();
