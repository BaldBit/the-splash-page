import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * Site-wide motion. Everything runs inside gsap.matchMedia so visitors who ask for reduced
 * motion get the final state immediately, and nothing is hidden if JavaScript never runs
 * (elements are only hidden here, right before they are animated in).
 *
 * Hooks:
 *  - [data-splash]  the home page splash: one orchestrated opening sequence.
 *  - .page-head     other pages: a short caption-and-headline entrance.
 *  - [data-pop]     a grid of panels; its children pop in as they scroll into view.
 */
gsap.registerPlugin(ScrollTrigger);

const mm = gsap.matchMedia();

mm.add('(prefers-reduced-motion: no-preference)', () => {
  const splash = document.querySelector<HTMLElement>('[data-splash]');

  if (splash) {
    const tl = gsap.timeline({ defaults: { ease: 'power3.out' } });
    tl.from(splash.querySelector('.burst'), { scale: 0.2, rotation: -40, autoAlpha: 0, duration: 0.9, ease: 'expo.out' })
      .from(splash.querySelectorAll('.splash-title > span'), {
        // Each line slams in like a lettered sound effect.
        scale: 1.9,
        y: -30,
        rotation: (i) => (i % 2 ? 5 : -5),
        autoAlpha: 0,
        duration: 0.55,
        stagger: 0.12,
        ease: 'back.out(2.2)',
      }, '-=0.6')
      .from(splash.querySelector('.caption'), { x: -40, rotation: -8, autoAlpha: 0, duration: 0.4 }, '-=0.3')
      .from(splash.querySelectorAll('.cover'), {
        // Cover panels drop onto the rack one after another.
        y: -120,
        rotation: (i) => [-25, 18, 30][i % 3],
        autoAlpha: 0,
        duration: 0.6,
        stagger: 0.1,
        ease: 'back.out(1.5)',
        clearProps: 'transform',
      }, '-=0.5')
      .from(splash.querySelectorAll('.lede, .splash-actions > *'), { y: 18, autoAlpha: 0, duration: 0.45, stagger: 0.08 }, '-=0.2')
      // The map and route panels follow the splash, so they are looked up page-wide.
      .from(document.querySelectorAll('[data-splash-panel]'), {
        y: 70,
        rotation: (i) => (i % 2 ? -2.5 : 2.5),
        autoAlpha: 0,
        duration: 0.7,
        stagger: 0.12,
        ease: 'back.out(1.4)',
      }, '-=0.25');
  } else {
    const head = document.querySelector<HTMLElement>('.page-head');
    if (head) {
      gsap.from(head.children, { y: 22, autoAlpha: 0, duration: 0.5, stagger: 0.07, ease: 'power3.out' });
    }
  }

  // Panels in a [data-pop] grid pop in as they enter the viewport, a few at a time.
  const panels = gsap.utils.toArray<HTMLElement>('[data-pop] > *');
  if (panels.length) {
    gsap.set(panels, { autoAlpha: 0, y: 36, scale: 0.94, rotation: () => gsap.utils.random(-2.5, 2.5) });
    ScrollTrigger.batch(panels, {
      start: 'top 92%',
      once: true,
      onEnter: (batch) =>
        gsap.to(batch, {
          autoAlpha: 1,
          y: 0,
          scale: 1,
          rotation: 0,
          duration: 0.5,
          stagger: 0.07,
          ease: 'back.out(1.6)',
          overwrite: true,
          // Hand control back to CSS so hover lifts keep working.
          clearProps: 'transform',
        }),
    });
  }
});
