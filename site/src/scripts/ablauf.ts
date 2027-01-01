/** Fallback for browsers without scroll-driven animations: run the reaction arrow once when the steps come into view. */
const ablauf = document.querySelector<HTMLElement>('[data-ablauf]');

if (ablauf && !CSS.supports('animation-timeline: view()')) {
  ablauf.classList.add('wartet');
  const beobachter = new IntersectionObserver(
    (eintraege) => {
      if (!eintraege.some((e) => e.isIntersecting)) return;
      ablauf.classList.replace('wartet', 'laeuft');
      beobachter.disconnect();
    },
    { rootMargin: '0px 0px -35% 0px' },
  );
  beobachter.observe(ablauf);
}
export {};
