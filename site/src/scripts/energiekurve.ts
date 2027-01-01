/** Fallback for browsers without scroll-driven animations: draw the energy curves once when they come into view. */
const kurven = document.querySelector<HTMLElement>('[data-kurven]');

if (kurven && !CSS.supports('animation-timeline: view()')) {
  kurven.classList.add('wartet');
  const beobachter = new IntersectionObserver(
    (eintraege) => {
      if (!eintraege.some((e) => e.isIntersecting)) return;
      kurven.classList.replace('wartet', 'laeuft');
      beobachter.disconnect();
    },
    { threshold: 0.35 },
  );
  beobachter.observe(kurven);
}
export {};
