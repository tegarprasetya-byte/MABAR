(() => {
  const scene = document.querySelector('.hero-scene');
  if (!scene || !window.matchMedia('(hover: hover) and (pointer: fine)').matches || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const phone = scene.querySelector('.hero-phone');
  const cards = [...scene.querySelectorAll('.scene-card')];
  const curve = scene.querySelector('.hero-curve');
  let frame = 0;
  let targetX = 0;
  let targetY = 0;
  let currentX = 0;
  let currentY = 0;

  const render = () => {
    currentX += (targetX - currentX) * 0.11;
    currentY += (targetY - currentY) * 0.11;
    phone.style.setProperty('--mouse-x', `${currentX * 1.15}px`);
    phone.style.setProperty('--mouse-y', `${currentY * 0.8}px`);
    // Tilt the screen plane toward the pointer. Horizontal movement controls
    // rotateY; vertical movement controls rotateX, creating a real 3D card tilt.
    phone.style.setProperty('--tilt-y', `${currentX * 0.86}deg`);
    phone.style.setProperty('--tilt-x', `${-currentY * 0.58}deg`);
    cards.forEach((card, index) => {
      const depth = index % 2 ? 0.42 : 0.24;
      card.style.setProperty('--mouse-x', `${currentX * depth}px`);
      card.style.setProperty('--mouse-y', `${currentY * depth}px`);
    });
    if (curve) {
      curve.style.setProperty('--mouse-x', `${currentX * 0.18}px`);
      curve.style.setProperty('--mouse-y', `${currentY * 0.12}px`);
    }
    frame = requestAnimationFrame(render);
  };

  scene.addEventListener('pointermove', (event) => {
    const bounds = scene.getBoundingClientRect();
    targetX = ((event.clientX - bounds.left) / bounds.width - 0.5) * 24;
    targetY = ((event.clientY - bounds.top) / bounds.height - 0.5) * 18;
  });

  scene.addEventListener('pointerleave', () => {
    targetX = 0;
    targetY = 0;
  });

  frame = requestAnimationFrame(render);
  window.addEventListener('pagehide', () => cancelAnimationFrame(frame), { once: true });
})();


(() => {
  const grid = document.querySelector('.service-grid');
  const prev = document.querySelector('[data-service-prev]');
  const next = document.querySelector('[data-service-next]');
  if (!grid || !prev || !next) return;
  const sync = () => {
    const page = grid.dataset.servicePage === '2' ? 2 : 1;
    prev.setAttribute('aria-disabled', page === 1 ? 'true' : 'false');
    next.setAttribute('aria-disabled', page === 2 ? 'true' : 'false');
  };
  const setPage = (page) => {
    grid.dataset.servicePage = String(page);
    grid.classList.remove('service-page-changing');
    requestAnimationFrame(() => grid.classList.add('service-page-changing'));
    sync();
  };
  prev.addEventListener('click', () => {
    if (grid.dataset.servicePage !== '1') setPage(1);
  });
  next.addEventListener('click', () => {
    if (grid.dataset.servicePage !== '2') setPage(2);
  });
  sync();
})();
