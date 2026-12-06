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
  let dissolveMasks;

  function mountRoom() {
    room = new AbortController();
    const cover = document.querySelector('.cover');
    const viewer = document.querySelector('.overview-dialog');
    if (cover) attachPhotoRipple(cover, document.querySelector('.cover-meta .photo-hint'), room.signal);
    if (viewer) mountOverview(viewer, room.signal);
    if (!dissolveMasks && !reducedMotion.matches && document.querySelector('.statement')) {
      dissolveMasks = Array.from({ length: 6 }, (_, frame) => {
        const mask = new Image();
        mask.src = `effects/dissolve-${frame + 1}.png`;
        return mask;
      });
    }
  }

  async function dissolveStatement(statement, signal) {
    const reset = () => statement.classList.remove('is-dissolving');
    signal.addEventListener('abort', reset, { once: true });
    statement.classList.add('is-dissolving');
    const title = statement.querySelector('h1');
    await Promise.allSettled(title.getAnimations().map(animation => animation.finished));
    signal.removeEventListener('abort', reset);
    reset();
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
