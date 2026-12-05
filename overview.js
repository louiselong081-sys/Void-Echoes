function mountOverview(viewer, signal) {
  const cards = [...document.querySelectorAll('.overview-card')];
  const photo = viewer.querySelector('img');
  const title = viewer.querySelector('#viewer-title cite');
  const meta = viewer.querySelector('.viewer-meta');
  const count = viewer.querySelector('.viewer-count');
  const workLink = viewer.querySelector('.viewer-work');
  const stopRipple = attachPhotoRipple(viewer.querySelector('.viewer-photo'), viewer.querySelector('.photo-hint'), signal);

  let current = 0;
  let trigger;

  function show(index) {
    stopRipple();
    current = (index + cards.length) % cards.length;
    const card = cards[current];
    photo.alt = card.querySelector('img').alt;
    photo.src = card.href;
    title.textContent = card.dataset.title;
    meta.textContent = card.dataset.artist + ' · ' + card.dataset.section;
    count.textContent = (current + 1) + ' / ' + cards.length;

    workLink.hidden = !card.dataset.work;
    if (card.dataset.work) workLink.href = card.dataset.work;
    else workLink.removeAttribute('href');
  }

  if (typeof viewer.showModal === 'function') {
    cards.forEach((card, index) => {
      card.addEventListener('click', event => {
        if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        trigger = card;
        show(index);
        viewer.showModal();
      });
    });
  }

  viewer.querySelector('.viewer-close').addEventListener('click', () => viewer.close());
  viewer.querySelector('.viewer-prev').addEventListener('click', () => show(current - 1));
  viewer.querySelector('.viewer-next').addEventListener('click', () => show(current + 1));
  viewer.addEventListener('click', event => {
    if (event.target === viewer) viewer.close();
  });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      show(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
  });
  viewer.addEventListener('close', () => {
    stopRipple();
    trigger?.focus({ preventScroll: true });
  });
}
