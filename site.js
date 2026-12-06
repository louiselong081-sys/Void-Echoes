const audio = document.querySelector('#exhibition-audio');
const soundControl = document.querySelector('.sound-control');
const soundPreference = 'void-echoes-sound-off';

function setSoundOff(off) {
  audio.muted = off;
  soundControl.setAttribute('aria-pressed', String(off));
  if (off) audio.pause();
}

function playSound() {
  if (!audio.muted && audio.paused) audio.play().catch(() => {});
}

try {
  setSoundOff(sessionStorage.getItem(soundPreference) === 'true');
} catch {
  // Playback still works in browsers that disable session storage.
}

soundControl.hidden = false;
soundControl.addEventListener('click', () => {
  setSoundOff(!audio.muted);
  try {
    sessionStorage.setItem(soundPreference, String(audio.muted));
  } catch {
    // Keep the preference for the current document.
  }
  playSound();
});
function playOnInteraction(event) {
  if (event.button === 0 && !soundControl.contains(event.target)) playSound();
}

document.addEventListener('pointerdown', event => {
  if (event.pointerType === 'mouse') playOnInteraction(event);
}, { capture: true });
document.addEventListener('pointerup', event => {
  if (event.pointerType !== 'mouse') playOnInteraction(event);
}, { capture: true });
document.addEventListener('click', playOnInteraction, { capture: true });

const formerSections = new Set(['#statement', '#body', '#dwelling', '#landscape']);
const homePath = /\/(?:index(?:\.html)?)?$/;
if (homePath.test(location.pathname) && formerSections.has(location.hash)) {
  location.replace(location.hash.slice(1) + '.html');
} else {
  playSound();
  startExhibition();
}

function startExhibition() {
  let room;
  let displayedPath = location.pathname;
  let request;
  const roomNames = new Set(['', 'index', 'statement', 'body', 'dwelling', 'landscape', 'overview']);
  const directory = new URL('.', location.href).pathname;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

  function mountRoom() {
    room = new AbortController();
    const cover = document.querySelector('.cover');
    const viewer = document.querySelector('.overview-dialog');
    if (cover) attachPhotoRipple(cover, document.querySelector('.cover-meta .photo-hint'), room.signal);
    if (viewer) mountOverview(viewer, room.signal);
  }

  async function dissolveStatement(statement, signal, nextRoom) {
    const animations = [];
    const wrappedText = [];
    const noteMarkers = [];
    const words = [];
    const cancel = () => animations.forEach(animation => animation.cancel());
    const blocks = [...statement.querySelectorAll('.statement-heading > *, .statement-copy > p, .statement-notes :is(h2, li), .statement-exit a')].filter(block => {
      const bounds = block.getBoundingClientRect();
      return bounds.bottom > 0 && bounds.top < innerHeight;
    });
    function restore() {
      cancel();
      for (const { block, marker } of noteMarkers.splice(0)) {
        marker.remove();
        block.classList.remove('statement-wind-list-item');
      }
      for (const { node, parts } of wrappedText.splice(0)) {
        parts[0].replaceWith(node);
        parts.slice(1).forEach(part => part.remove());
      }
      statement.classList.remove('is-dissolving');
    }
    signal.addEventListener('abort', restore, { once: true });
    reducedMotion.addEventListener('change', cancel, { once: true });
    statement.classList.add('is-dissolving');
    try {
      for (const block of blocks) {
        if (block.matches('.statement-notes ol > li')) {
          const marker = document.createElement('span');
          const numeral = document.createElement('span');
          marker.className = 'statement-wind-marker';
          marker.setAttribute('aria-hidden', 'true');
          numeral.className = 'statement-wind-word';
          numeral.textContent = `${[...block.parentElement.children].indexOf(block) + 1}.`;
          marker.append(numeral);
          noteMarkers.push({ block, marker, numeral });
        }
        const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
        const textNodes = [];
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (/\S/.test(node.data)) textNodes.push(node);
        }
        for (const node of textNodes) {
          const parts = node.data.match(/\s+|\S+/g).map(part => {
            if (!/\S/.test(part)) return document.createTextNode(part);
            const word = document.createElement('span');
            word.className = 'statement-wind-word';
            word.textContent = part;
            words.push(word);
            return word;
          });
          node.replaceWith(...parts);
          wrappedText.push({ node, parts });
        }
      }
      for (const { block, marker, numeral } of noteMarkers) {
        block.classList.add('statement-wind-list-item');
        block.prepend(marker);
        words.push(numeral);
      }

      const visibleWords = words.filter(word => {
        const bounds = word.getBoundingClientRect();
        return bounds.bottom > 0 && bounds.top < innerHeight;
      });
      visibleWords.forEach((word, index) => {
        const drift = 52 + Math.random() * 42;
        const lift = 14 + Math.random() * 18;
        const delay = index === 0 ? 0 : Math.min(index, 140) * 1.25 + Math.random() * 165;
        if (index % 11 === 0 && !word.closest('.statement-notes, .note-ref')) {
          word.classList.add('statement-wind-dust');
          word.style.setProperty('--dust-delay', `${delay + 160}ms`);
        }
        animations.push(word.animate([
          { left: '0px', top: '0px', opacity: 1 },
          { left: `${drift * .11}px`, top: `${-lift * .20}px`, opacity: .92, offset: .24 },
          { left: `${drift * .48}px`, top: `${-lift * .48}px`, opacity: .59, offset: .56 },
          { left: `${drift * .81}px`, top: `${-lift * .85}px`, opacity: .18, offset: .81 },
          { left: `${drift}px`, top: `${-lift}px`, opacity: 0 },
        ], { duration: 1710 + Math.random() * 160, delay, easing: 'cubic-bezier(.29,.12,.48,.98)', fill: 'both' }));
      });
      const fade = { duration: 1710, easing: 'ease-in-out', fill: 'both' };
      const notes = statement.querySelector('.statement-notes');
      const exit = statement.querySelector('.statement-exit');
      for (const section of [statement, notes].filter(Boolean)) {
        animations.push(section.animate([
          { borderColor: getComputedStyle(section).borderColor },
          { borderColor: 'transparent' },
        ], fade));
      }
      if (exit) animations.push(exit.animate([{ opacity: 1 }, { opacity: 0 }], fade));
      const [page] = await Promise.all([
        nextRoom,
        Promise.allSettled(animations.map(animation => animation.finished)),
      ]);
      return page;
    } finally {
      signal.removeEventListener('abort', restore);
      reducedMotion.removeEventListener('change', cancel);
      if (!signal.aborted) restore();
    }
  }

  function scrollToRoom(url, top) {
    const fragment = url.hash.slice(1);
    if (top != null) window.scrollTo(0, top);
    else if (fragment && document.getElementById(fragment)) {
      document.getElementById(fragment).scrollIntoView();
    } else window.scrollTo(0, 0);
  }

  async function loadRoom(url, signal) {
    const response = await fetch(url, { signal });
    if (!response.ok) throw new Error('Exhibition page unavailable');
    return new DOMParser().parseFromString(await response.text(), 'text/html');
  }

  async function navigate(url, fromHistory) {
    request?.abort();
    const current = request = new AbortController();
    const top = fromHistory ? history.state?.exhibitionTop : undefined;
    try {
      const nextRoom = loadRoom(url, current.signal);
      const statement = document.querySelector('.statement');
      const destination = url.pathname.replace(/\.html$/, '');
      const shouldDissolve = !fromHistory && statement && destination === directory + 'body' && !reducedMotion.matches;
      const page = await (shouldDissolve ? dissolveStatement(statement, current.signal, nextRoom) : nextRoom);
      if (current.signal.aborted) return;
      const parts = ['main', '.bar .brand-group', '.bar .nav'];
      const replacements = parts.map(selector => page.querySelector(selector));
      if (replacements.some(node => !node)) throw new Error('Exhibition page incomplete');

      if (!fromHistory) {
        history.replaceState({ exhibitionTop: window.scrollY }, '');
        history.pushState(null, '', url);
      }
      displayedPath = url.pathname;
      room.abort();
      document.querySelector('.overview-dialog[open]')?.close();
      parts.forEach((selector, index) => document.querySelector(selector).replaceWith(replacements[index]));
      document.title = page.title;
      mountRoom();
      document.querySelector('main').focus({ preventScroll: true });
      scrollToRoom(url, top);
    } catch (error) {
      if (current.signal.aborted) return;
      if (fromHistory) location.reload();
      else location.assign(url.href);
    }
  }

  mountRoom();
  // file:// copies use regular links because browsers restrict loading local documents via fetch.
  if (!/^https?:$/.test(location.protocol)) return;

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download')) return;
    const url = new URL(link.href);
    const roomName = url.pathname.slice(directory.length).replace(/\.html$/, '');
    if (url.origin !== location.origin || !url.pathname.startsWith(directory) ||
        !roomNames.has(roomName) || url.pathname === location.pathname) return;
    event.preventDefault();
    navigate(url, false);
  });

  window.addEventListener('popstate', () => {
    if (location.pathname === displayedPath) request?.abort();
    else navigate(new URL(location.href), true);
  });
}
