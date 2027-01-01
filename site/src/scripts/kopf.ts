/** Header follows the surface below it; the mobile menu closes after a choice. */
const kopf = document.querySelector<HTMLElement>('[data-kopf]');

if (kopf) {
  const flaechen = document.querySelectorAll<HTMLElement>('[data-grund]');
  const beobachter = new IntersectionObserver(
    (eintraege) => {
      for (const e of eintraege) {
        if (!e.isIntersecting) continue;
        const papier = (e.target as HTMLElement).dataset.grund === 'papier';
        kopf.classList.toggle('papier', papier);
        kopf.classList.toggle('dunkel', !papier);
      }
    },
    { rootMargin: '-34px 0px -95% 0px' },
  );
  flaechen.forEach((f) => beobachter.observe(f));

  const menue = kopf.querySelector('details');
  menue?.addEventListener('click', (e) => {
    if ((e.target as Element).closest('a')) menue.open = false;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && menue?.open) {
      menue.open = false;
      menue.querySelector('summary')?.focus();
    }
  });
  document.addEventListener('click', (e) => {
    if (menue?.open && !menue.contains(e.target as Node)) menue.open = false;
  });
}
export {};
