import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export function initScrollStorytelling() {
  const mm = gsap.matchMedia();

  mm.add('(prefers-reduced-motion: no-preference)', () => {
    const ctx = gsap.context(() => {
      // Staggered chapter cards on index.html and roadmap.html
      const chapGrids = gsap.utils.toArray('.chap-grid, .chapter-timeline');
      chapGrids.forEach((grid) => {
        const cards = grid.querySelectorAll('.chap-cell, .chapter-card');
        if (!cards.length) return;
        gsap.fromTo(
          cards,
          { opacity: 0, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 0.45,
            ease: 'power2.out',
            stagger: 0.08,
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: grid,
              start: 'top 86%',
              once: true,
            },
          }
        );
      });

      // Staggered pipeline nodes in lab flowcharts
      const flows = gsap.utils.toArray('.flow-track');
      flows.forEach((track) => {
        const nodes = track.querySelectorAll('.flow-step, .flow-arrow');
        if (!nodes.length) return;
        gsap.fromTo(
          nodes,
          { opacity: 0, y: 10 },
          {
            opacity: 1,
            y: 0,
            duration: 0.35,
            ease: 'power2.out',
            stagger: 0.06,
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: track,
              start: 'top 88%',
              once: true,
            },
          }
        );
      });

      // Subtle entrance for lesson acts & quick shortcuts strip
      const shortcuts = document.querySelectorAll('.res-strip a');
      if (shortcuts.length) {
        gsap.fromTo(
          shortcuts,
          { opacity: 0, y: 12 },
          {
            opacity: 1,
            y: 0,
            duration: 0.36,
            ease: 'power2.out',
            stagger: 0.06,
            clearProps: 'transform,opacity',
            scrollTrigger: {
              trigger: '.res-strip',
              start: 'top 90%',
              once: true,
            },
          }
        );
      }
    });

    return () => ctx.revert();
  });

  return () => {
    mm.revert();
    ScrollTrigger.getAll().forEach((t) => t.kill());
  };
}
