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

  async function dissolveStatement(statement, signal) {
    const animations = [];
    const wrappedText = [];
    const noteMarkers = [];
    const words = [];
    const cancel = () => animations.forEach(animation => animation.cancel());
    const blocks = statement.querySelectorAll('.statement-heading > *, .statement-copy > p, .statement-notes :is(h2, li), .statement-exit a');
    signal.addEventListener('abort', cancel, { once: true });
    reducedMotion.addEventListener('change', cancel, { once: true });
    statement.classList.add('is-dissolving');
    try {
      for (const block of blocks) {
        const bounds = block.getBoundingClientRect();
        if (bounds.bottom <= 0 || bounds.top >= innerHeight) continue;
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

      const visibleWords = words.flatMap(word => {
        const bounds = word.getBoundingClientRect();
        return bounds.bottom > 0 && bounds.top < innerHeight ? [{ word, bounds }] : [];
      });
      visibleWords.forEach(({ word, bounds }, index) => {
        const drift = Math.min(innerWidth * .16, 78) + Math.random() * 24;
        const lift = 26 + Math.random() * 26;
        // Let the breeze cross the page so notes and text in the same area lift together.
        const delay = Math.max(0, bounds.left) / innerWidth * 230 + Math.random() * 120;
        if (index % 11 === 0) {
          word.classList.add('statement-wind-dust');
          word.style.setProperty('--dust-delay', `${delay + 440}ms`);
        }
        animations.push(word.animate([
          { left: '0px', top: '0px', opacity: 1, easing: 'ease-in-out' },
          { left: `${drift * .12}px`, top: `${-lift * .37}px`, opacity: .94, offset: .26, easing: 'ease-in-out' },
          { left: `${drift * .42}px`, top: `${-lift * .53}px`, opacity: .67, offset: .53, easing: 'ease-in-out' },
          { left: `${drift * .79}px`, top: `${-lift * .87}px`, opacity: .24, offset: .79, easing: 'ease-out' },
          { left: `${drift}px`, top: `${-lift}px`, opacity: 0 },
        ], { duration: 1920 + Math.random() * 200, delay, fill: 'both' }));
      });
      await Promise.allSettled(animations.map(animation => animation.finished));
    } finally {
      signal.removeEventListener('abort', cancel);
      reducedMotion.removeEventListener('change', cancel);
      cancel();
      for (const { block, marker } of noteMarkers) {
        marker.remove();
        block.classList.remove('statement-wind-list-item');
      }
      for (const { node, parts } of wrappedText) {
        parts[0].replaceWith(node);
        parts.slice(1).forEach(part => part.remove());
      }
      statement.classList.remove('is-dissolving');
    }
  }

  function scrollToRoom(url, top) {
    const fragment = url.hash.slice(1);
    if (top != null) window.scrollTo(0, top);
    else if (fragment && document.getElementById(fragment)) {
      document.getElementById(fragment).scrollIntoView();
    } else window.scrollTo(0, 0);
  }

  async function navigate(url, fromHistory) {
    request?.abort();
    const current = request = new AbortController();
    const top = fromHistory ? history.state?.exhibitionTop : undefined;
    try {
      const response = await fetch(url, { signal: current.signal });
      if (!response.ok) throw new Error('Exhibition page unavailable');
      const page = new DOMParser().parseFromString(await response.text(), 'text/html');
      const parts = ['main', '.bar .brand-group', '.bar .nav'];
      const replacements = parts.map(selector => page.querySelector(selector));
      if (replacements.some(node => !node)) throw new Error('Exhibition page incomplete');
      if (current.signal.aborted) return;

      const statement = document.querySelector('.statement');
      const destination = url.pathname.replace(/\.html$/, '');
      if (!fromHistory && statement && destination === directory + 'body' && !reducedMotion.matches) {
        await dissolveStatement(statement, current.signal);
        if (current.signal.aborted) return;
      }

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
