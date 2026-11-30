(function () {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isFinePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  function splitWordsFor3DMotion() {
    const headings = document.querySelectorAll(
      '.kv-3d-text, .collection__title .title, .newsletter__wrapper h2, .collection-hero__title, .product__title h1'
    );
    if (!headings.length) return;

    headings.forEach((heading) => {
      if (heading.dataset.kvWordsSplit === 'true') return;
      heading.dataset.kvWordsSplit = 'true';

      const fullText = heading.textContent.replace(/\s+/g, ' ').trim();
      if (fullText) {
        heading.setAttribute('aria-label', fullText);
      }

      if (prefersReducedMotion) {
        heading.classList.add('is-words-visible');
        return;
      }

      let wordIndex = 0;
      const nodes = Array.from(heading.childNodes);
      const fragment = document.createDocumentFragment();

      nodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE) {
          const tokens = node.textContent.split(/(\s+)/);
          tokens.forEach((token) => {
            if (!token) return;
            if (/^\s+$/.test(token)) {
              fragment.appendChild(document.createTextNode(' '));
            } else {
              const span = document.createElement('span');
              span.className = 'kv-3d-word';
              span.style.setProperty('--kv-word-index', String(wordIndex++));
              span.setAttribute('aria-hidden', 'true');
              span.textContent = token;
              fragment.appendChild(span);
            }
          });
        } else if (node.nodeName === 'BR') {
          fragment.appendChild(document.createElement('br'));
        } else {
          fragment.appendChild(node.cloneNode(true));
        }
      });

      heading.textContent = '';
      heading.appendChild(fragment);

      if (heading.classList.contains('kv-3d-text--hero')) {
        requestAnimationFrame(() => heading.classList.add('is-words-visible'));
      }
    });
  }

  function initRevealObserver() {
    const els = document.querySelectorAll(
      '.kv-3d-reveal, .kv-3d-text:not(.kv-3d-text--hero), .collection__title .title, .newsletter__wrapper h2, .collection-hero__title, .product__title h1'
    );
    if (!els.length) return;

    if (prefersReducedMotion || !('IntersectionObserver' in window)) {
      els.forEach((el) => el.classList.add('is-in-view', 'is-words-visible'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in-view', 'is-words-visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    els.forEach((el) => observer.observe(el));
  }

  function bindTiltCards() {
    if (prefersReducedMotion || !isFinePointer) return;

    const selector = '[data-kv-tilt], .product-card-wrapper .card, .kv-category-card, .kv-box-card';
    document.addEventListener('pointermove', (event) => {
      const target = event.target.closest(selector);
      if (!target) return;

      const rect = target.getBoundingClientRect();
      if (!rect.width || !rect.height) return;

      const px = (event.clientX - rect.left) / rect.width;
      const py = (event.clientY - rect.top) / rect.height;
      const rx = ((0.5 - py) * 9).toFixed(2);
      const ry = ((px - 0.5) * 9).toFixed(2);

      target.style.setProperty('--kv-rx', `${rx}deg`);
      target.style.setProperty('--kv-ry', `${ry}deg`);
      target.style.setProperty('--kv-sheen-x', `${(px * 100).toFixed(1)}%`);
      target.style.setProperty('--kv-sheen-y', `${(py * 100).toFixed(1)}%`);
    });

    document.addEventListener(
      'pointerout',
      (event) => {
        const target = event.target.closest(selector);
        if (!target) return;
        if (event.relatedTarget && target.contains(event.relatedTarget)) return;
        target.style.setProperty('--kv-rx', '0deg');
        target.style.setProperty('--kv-ry', '0deg');
      },
      true
    );
  }

  function bindHeroTextParallax() {
    if (prefersReducedMotion || !isFinePointer) return;

    document.querySelectorAll('.kv-hero').forEach((hero) => {
      const headline = hero.querySelector('.kv-3d-text--hero');
      if (!headline) return;

      hero.addEventListener('pointermove', (event) => {
        const rect = hero.getBoundingClientRect();
        const nx = (event.clientX - rect.left) / rect.width - 0.5;
        const ny = (event.clientY - rect.top) / rect.height - 0.5;
        headline.style.transform = `perspective(900px) rotateX(${(-ny * 6).toFixed(2)}deg) rotateY(${(nx * 6).toFixed(2)}deg)`;
      });

      hero.addEventListener('pointerleave', () => {
        headline.style.transform = '';
      });
    });
  }

  class KuroverseVault extends HTMLElement {
    constructor() {
      super();
      this.stageImg = this.querySelector('[data-vault-stage-img]');
      this.stageTag = this.querySelector('[data-vault-stage-tag]');
      this.stageName = this.querySelector('[data-vault-stage-name]');
      this.stageDesc = this.querySelector('[data-vault-stage-desc]');
      this.stageLink = this.querySelector('[data-vault-stage-link]');
      this.cards = Array.from(this.querySelectorAll('[data-vault-card]'));

      this.cards.forEach((card) => {
        card.addEventListener('click', () => this.activateCard(card));
      });
    }

    activateCard(activeCard) {
      this.cards.forEach((c) => {
        const active = c === activeCard;
        c.classList.toggle('is-active', active);
        c.setAttribute('aria-pressed', String(active));
      });

      const img = activeCard.dataset.image;
      const title = activeCard.dataset.title;
      const tag = activeCard.dataset.tag;
      const desc = activeCard.dataset.desc;
      const link = activeCard.dataset.link;

      if (this.stageImg && img) {
        this.stageImg.classList.add('is-swapping');
        setTimeout(() => {
          this.stageImg.src = img;
          this.stageImg.alt = title || '';
          this.stageImg.classList.remove('is-swapping');
        }, 160);
      }

      if (this.stageTag && tag) this.stageTag.textContent = tag;
      if (this.stageName && title) this.stageName.textContent = title;
      if (this.stageDesc && desc) this.stageDesc.textContent = desc;
      if (this.stageLink && link) this.stageLink.href = link;
    }
  }

  if (!customElements.get('kuroverse-vault')) {
    customElements.define('kuroverse-vault', KuroverseVault);
  }

  document.addEventListener('DOMContentLoaded', () => {
    splitWordsFor3DMotion();
    initRevealObserver();
    bindTiltCards();
    bindHeroTextParallax();
  });
})();
