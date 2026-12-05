function attachPhotoRipple(surface, hint, signal) {
  const image = surface.querySelector('img');
  const canvas = surface.querySelector('.photo-ripple');
  const trigger = surface.querySelector('.photo-trigger');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const context = canvas.getContext('2d', { willReadFrequently: true });

  let frameId;
  let fallbackWave;

  function stopRipple() {
    cancelAnimationFrame(frameId);
    canvas.hidden = true;
    fallbackWave?.remove();
  }

  function showFallback(x, y) {
    const wave = document.createElement('span');
    wave.className = 'photo-wave';
    wave.setAttribute('aria-hidden', 'true');
    wave.style.left = x + 'px';
    wave.style.top = y + 'px';
    wave.addEventListener('animationend', () => wave.remove(), { once: true });
    trigger.before(wave);
    fallbackWave = wave;
  }

  function readPhoto(width, height) {
    // Match the crop applied to the photograph by object-fit and object-position.
    const fit = getComputedStyle(image);
    const chooseScale = fit.objectFit === 'contain' ? Math.min : Math.max;
    const scale = chooseScale(width / image.naturalWidth, height / image.naturalHeight);
    const photoWidth = image.naturalWidth * scale;
    const photoHeight = image.naturalHeight * scale;
    const [left, top] = fit.objectPosition.split(' ').map(value => parseFloat(value) / 100);
    context.drawImage(image, (width - photoWidth) * left, (height - photoHeight) * top, photoWidth, photoHeight);
    const pixels = context.getImageData(0, 0, width, height).data;
    context.clearRect(0, 0, width, height);
    return pixels;
  }

  function rippleAt(event) {
    if (reducedMotion.matches) return;
    stopRipple();

    const bounds = trigger.getBoundingClientRect();
    const x = event?.detail ? event.clientX - bounds.left : bounds.width / 2;
    const y = event?.detail ? event.clientY - bounds.top : bounds.height / 2;
    const resolution = Math.min(1, 760 / Math.max(bounds.width, bounds.height));
    const width = canvas.width = Math.round(bounds.width * resolution);
    const height = canvas.height = Math.round(bounds.height * resolution);
    if (!context || !image.complete || !image.naturalWidth || !width || !height) {
      showFallback(x, y);
      return;
    }

    let photo;
    try {
      photo = readPhoto(width, height);
    } catch {
      // Some browsers restrict pixel reads of local files in the offline edition.
      showFallback(x, y);
      return;
    }

    const centerX = x * width / bounds.width;
    const centerY = y * height / bounds.height;
    const reach = Math.min(215, Math.max(105, bounds.width * .42)) * resolution;
    const left = Math.max(0, Math.floor(centerX - reach));
    const top = Math.max(0, Math.floor(centerY - reach));
    const patchWidth = Math.min(width, Math.ceil(centerX + reach)) - left;
    const patchHeight = Math.min(height, Math.ceil(centerY + reach)) - top;
    const patch = context.createImageData(patchWidth, patchHeight);
    const output = patch.data;
    const started = performance.now();

    function animate(now) {
      const progress = (now - started) / 1080;
      if (progress >= 1) {
        stopRipple();
        return;
      }

      const front = reach * progress;
      const band = 31 * resolution;
      const strength = 1 - progress;
      for (let row = 0; row < patchHeight; row++) {
        for (let col = 0; col < patchWidth; col++) {
          const index = (row * patchWidth + col) * 4;
          const dx = left + col - centerX;
          const dy = top + row - centerY;
          const radius = Math.hypot(dx, dy);
          const phase = (radius - front) / band;
          if (Math.abs(phase) >= 1 || radius < 1) {
            output[index + 3] = 0;
            continue;
          }

          const wave = Math.sin(phase * Math.PI * 3) * (1 - Math.abs(phase)) * strength;
          const offset = 12 * resolution * wave / radius;
          const sourceX = Math.max(0, Math.min(width - 1, Math.round(left + col + dx * offset)));
          const sourceY = Math.max(0, Math.min(height - 1, Math.round(top + row + dy * offset)));
          const source = (sourceY * width + sourceX) * 4;
          const light = 26 * wave;
          output[index] = photo[source] + light;
          output[index + 1] = photo[source + 1] + light;
          output[index + 2] = photo[source + 2] + light;
          output[index + 3] = photo[source + 3];
        }
      }

      context.putImageData(patch, left, top);
      frameId = requestAnimationFrame(animate);
    }

    canvas.hidden = false;
    frameId = requestAnimationFrame(animate);
  }

  trigger.hidden = false;
  trigger.addEventListener('click', rippleAt);
  hint.hidden = false;
  hint.addEventListener('click', () => rippleAt());
  window.addEventListener('resize', stopRipple);
  reducedMotion.addEventListener('change', stopRipple);
  signal.addEventListener('abort', () => {
    stopRipple();
    window.removeEventListener('resize', stopRipple);
    reducedMotion.removeEventListener('change', stopRipple);
  }, { once: true });
  return stopRipple;
}
