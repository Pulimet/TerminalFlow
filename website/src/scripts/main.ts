const root = document.documentElement;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const finePointer = matchMedia('(hover: hover) and (pointer: fine)');
const THEME_KEY = 'tf-theme';

type Theme = 'dark' | 'light';
const currentTheme = (): Theme => (root.dataset.theme === 'light' ? 'light' : 'dark');
const themeListeners: Array<() => void> = [];

// Theme: system preference on load, manual override remembered in localStorage.
function applyTheme(theme: Theme) {
  root.dataset.theme = theme;
  const toggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
  toggle?.setAttribute('aria-label', theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme');
  themeListeners.forEach((fn) => fn());
}

function initTheme() {
  applyTheme(currentTheme());
  const toggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
  toggle?.addEventListener('click', (event) => {
    const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(THEME_KEY, next); } catch { /* storage unavailable */ }
    const doc = document as Document & { startViewTransition?: (cb: () => void) => unknown };
    if (!doc.startViewTransition || reducedMotion.matches) {
      applyTheme(next);
      return;
    }
    const rect = toggle.getBoundingClientRect();
    const x = event.clientX || rect.left + rect.width / 2;
    const y = event.clientY || rect.top + rect.height / 2;
    root.style.setProperty('--vt-x', `${x}px`);
    root.style.setProperty('--vt-y', `${y}px`);
    doc.startViewTransition(() => applyTheme(next));
  });
  matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => {
    let stored: string | null = null;
    try { stored = localStorage.getItem(THEME_KEY); } catch { /* ignore */ }
    if (!stored) applyTheme(e.matches ? 'light' : 'dark');
  });
}

function initMenu() {
  const btn = document.querySelector<HTMLButtonElement>('[data-menu-toggle]');
  const nav = document.getElementById('topnav');
  if (!btn || !nav) return;
  const set = (open: boolean) => {
    btn.setAttribute('aria-expanded', String(open));
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    nav.classList.toggle('is-open', open);
  };
  btn.addEventListener('click', () => set(btn.getAttribute('aria-expanded') !== 'true'));
  nav.addEventListener('click', (e) => { if ((e.target as Element).closest('a')) set(false); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && nav.classList.contains('is-open')) { set(false); btn.focus(); }
  });

  const topbar = document.querySelector('[data-topbar]');
  const onScroll = () => topbar?.classList.toggle('is-scrolled', scrollY > 8);
  addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

function initReveal() {
  const items = document.querySelectorAll<HTMLElement>('.reveal');
  if (reducedMotion.matches || !('IntersectionObserver' in window)) {
    items.forEach((el) => el.classList.add('is-visible'));
    return;
  }
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        io.unobserve(entry.target);
      }
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  items.forEach((el, i) => {
    el.style.setProperty('--reveal-delay', `${(i % 4) * 70}ms`);
    io.observe(el);
  });
}

// Hover glow follows the pointer; tilt adds a subtle 3D rotation. Both skip reduced motion and touch.
function initPointerEffects() {
  document.querySelectorAll<HTMLElement>('.glow, .tilt').forEach((el) => {
    el.addEventListener('pointermove', (e) => {
      if (!finePointer.matches) return;
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      el.style.setProperty('--mx', `${px * 100}%`);
      el.style.setProperty('--my', `${py * 100}%`);
      if (el.classList.contains('tilt') && !reducedMotion.matches) {
        el.style.setProperty('--rx', `${(0.5 - py) * 5}deg`);
        el.style.setProperty('--ry', `${(px - 0.5) * 7}deg`);
      }
    });
    el.addEventListener('pointerleave', () => {
      el.style.setProperty('--rx', '0deg');
      el.style.setProperty('--ry', '0deg');
    });
  });
}

function initTabs() {
  document.querySelectorAll<HTMLElement>('[data-tabs]').forEach((wrap) => {
    const tabs = [...wrap.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    const indicator = wrap.querySelector<HTMLElement>('.tabs__indicator');
    const moveIndicator = (tab: HTMLElement) => {
      if (!indicator) return;
      indicator.style.width = `${tab.offsetWidth}px`;
      indicator.style.transform = `translateX(${tab.offsetLeft}px)`;
    };
    const select = (tab: HTMLButtonElement, focus = true) => {
      tabs.forEach((t) => {
        const on = t === tab;
        t.setAttribute('aria-selected', String(on));
        t.tabIndex = on ? 0 : -1;
        const panel = document.getElementById(t.getAttribute('aria-controls') ?? '');
        if (panel) panel.hidden = !on;
      });
      moveIndicator(tab);
      if (focus) tab.focus();
    };
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => select(tab, false));
      tab.addEventListener('keydown', (e) => {
        const keys: Record<string, number> = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 };
        if (!(e.key in keys)) return;
        e.preventDefault();
        select(tabs[(keys[e.key] + tabs.length) % tabs.length]);
      });
    });
    const active = tabs.find((t) => t.getAttribute('aria-selected') === 'true') ?? tabs[0];
    requestAnimationFrame(() => moveIndicator(active));
    addEventListener('resize', () => moveIndicator(tabs.find((t) => t.getAttribute('aria-selected') === 'true') ?? tabs[0]));
  });
}

// Sticky tour: the step closest to the viewport centre selects the screenshot.
function initTour() {
  const tour = document.querySelector<HTMLElement>('[data-tour]');
  if (!tour) return;
  const steps = [...tour.querySelectorAll<HTMLElement>('.tour__step')];
  const shotsEls = [...tour.querySelectorAll<HTMLElement>('.tour__shot')];
  const dots = [...tour.querySelectorAll<HTMLElement>('[data-dot]')];
  let active = -1;
  const activate = (index: number) => {
    if (index === active) return;
    active = index;
    steps.forEach((s, i) => s.classList.toggle('is-active', i === index));
    shotsEls.forEach((s, i) => s.classList.toggle('is-active', i === index));
    dots.forEach((d, i) => d.classList.toggle('is-active', i === index));
  };
  const io = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) activate(steps.indexOf(entry.target as HTMLElement));
    }
  }, { rootMargin: '-45% 0px -45% 0px' });
  steps.forEach((s) => io.observe(s));
  activate(0);
}

interface GalleryShot { id: string; alt: string; }

function initLightbox() {
  const dialog = document.querySelector<HTMLDialogElement>('[data-lightbox]');
  if (!dialog) return;
  const list: GalleryShot[] = JSON.parse(dialog.dataset.shots ?? '[]');
  const base = dialog.dataset.base ?? '';
  const img = dialog.querySelector<HTMLImageElement>('.lightbox__img')!;
  const caption = dialog.querySelector<HTMLElement>('[data-lb-caption]')!;
  const count = dialog.querySelector<HTMLElement>('[data-lb-count]')!;
  let index = 0;
  let opener: HTMLElement | null = null;

  const render = () => {
    const shot = list[index];
    img.src = `${base}/screenshots/${currentTheme()}/${shot.id}.webp`;
    img.alt = shot.alt;
    caption.textContent = shot.alt;
    count.textContent = `${index + 1} / ${list.length}`;
  };
  const go = (delta: number) => {
    index = (index + delta + list.length) % list.length;
    render();
  };
  const open = (id: string, from: HTMLElement) => {
    const i = list.findIndex((s) => s.id === id);
    index = i < 0 ? 0 : i;
    opener = from;
    render();
    dialog.showModal();
    root.classList.add('no-scroll');
  };

  document.querySelectorAll<HTMLElement>('[data-open-shot]').forEach((el) => {
    el.addEventListener('click', () => open(el.dataset.openShot!, el));
  });
  dialog.querySelector('[data-lb-prev]')?.addEventListener('click', () => go(-1));
  dialog.querySelector('[data-lb-next]')?.addEventListener('click', () => go(1));
  dialog.querySelector('[data-lb-close]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  });
  dialog.addEventListener('close', () => {
    root.classList.remove('no-scroll');
    opener?.focus();
  });
  themeListeners.push(() => { if (dialog.open) render(); });

  // Touch swipe.
  let startX = 0;
  dialog.addEventListener('touchstart', (e) => { startX = e.touches[0].clientX; }, { passive: true });
  dialog.addEventListener('touchend', (e) => {
    const dx = e.changedTouches[0].clientX - startX;
    if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
  });
}

function initCopy() {
  document.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const text = btn.dataset.copy ?? '';
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const area = document.createElement('textarea');
        area.value = text;
        document.body.append(area);
        area.select();
        document.execCommand('copy');
        area.remove();
      }
      const label = btn.querySelector('.code__copy-text');
      btn.classList.add('is-copied');
      if (label) label.textContent = 'Copied';
      setTimeout(() => {
        btn.classList.remove('is-copied');
        if (label) label.textContent = 'Copy';
      }, 1600);
    });
  });
}

initTheme();
initMenu();
initReveal();
initPointerEffects();
initTabs();
initTour();
initLightbox();
initCopy();
