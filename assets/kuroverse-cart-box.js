class CartRemoveBox extends HTMLElement {
  constructor() {
    super();
    this.button = this.querySelector('button');
    if (this.button) {
      this.button.addEventListener('click', (event) => {
        event.preventDefault();
        this.removeBox();
      });
    }
  }

  async removeBox() {
    const rawKeys = this.dataset.lineKeys || '';
    const keys = rawKeys
      .split(',')
      .map((k) => k.trim())
      .filter(Boolean);

    if (!keys.length || this.button.disabled) return;

    this.button.disabled = true;
    const originalText = this.button.textContent;
    this.button.textContent = 'REMOVING...';

    const updates = {};
    keys.forEach((key) => {
      updates[key] = 0;
    });

    const isDrawer = Boolean(this.closest('cart-drawer-items'));
    const mainCartItemsEl = document.getElementById('main-cart-items');
    const mainCartFooterEl = document.getElementById('main-cart-footer');

    let sectionsToRender = [];
    if (isDrawer) {
      sectionsToRender = [
        { id: 'CartDrawer', section: 'cart-drawer', selector: '.drawer__inner' },
        { id: 'cart-icon-bubble', section: 'cart-icon-bubble', selector: '.shopify-section' },
      ];
    } else {
      if (mainCartItemsEl?.dataset.id) {
        sectionsToRender.push({
          id: 'main-cart-items',
          section: mainCartItemsEl.dataset.id,
          selector: '.js-contents',
        });
      }
      sectionsToRender.push({
        id: 'cart-icon-bubble',
        section: 'cart-icon-bubble',
        selector: '.shopify-section',
      });
      sectionsToRender.push({
        id: 'cart-live-region-text',
        section: 'cart-live-region-text',
        selector: '.shopify-section',
      });
      if (mainCartFooterEl?.dataset.id) {
        sectionsToRender.push({
          id: 'main-cart-footer',
          section: mainCartFooterEl.dataset.id,
          selector: '.js-contents',
        });
      }
    }

    const updateUrl = `${window.routes?.cart_update_url || '/cart/update'}.js`;

    try {
      const response = await fetch(updateUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          updates,
          sections: sectionsToRender.map((s) => s.section),
          sections_url: window.location.pathname,
        }),
      });

      const parsedState = await response.json();
      if (!response.ok || parsedState.errors) {
        throw new Error(parsedState.errors || window.cartStrings?.error || 'Could not remove box.');
      }

      const cartDrawerWrapper = document.querySelector('cart-drawer');
      const cartItemsEl = document.querySelector('cart-items');
      const isEmpty = parsedState.item_count === 0;

      if (cartItemsEl) cartItemsEl.classList.toggle('is-empty', isEmpty);
      if (mainCartFooterEl) mainCartFooterEl.classList.toggle('is-empty', isEmpty);
      if (cartDrawerWrapper) cartDrawerWrapper.classList.toggle('is-empty', isEmpty);

      sectionsToRender.forEach((sec) => {
        const htmlText = parsedState.sections?.[sec.section];
        if (!htmlText) return;
        const container = document.getElementById(sec.id);
        if (!container) return;
        const target = container.querySelector(sec.selector) || container;
        const parsedDoc = new DOMParser().parseFromString(htmlText, 'text/html');
        const source = parsedDoc.querySelector(sec.selector);
        if (source) {
          target.innerHTML = source.innerHTML;
        }
      });

      if (typeof publish === 'function' && typeof PUB_SUB_EVENTS !== 'undefined') {
        publish(PUB_SUB_EVENTS.cartUpdate, {
          source: 'cart-remove-box',
          cartData: parsedState,
        });
      }
    } catch (err) {
      console.error(err);
      this.button.disabled = false;
      this.button.textContent = originalText;
      const errBox = document.getElementById('CartDrawer-CartErrors') || document.getElementById('cart-errors');
      if (errBox) {
        errBox.textContent = err.message || window.cartStrings?.error || 'Unable to update cart.';
      }
    }
  }
}

if (!customElements.get('cart-remove-box')) {
  customElements.define('cart-remove-box', CartRemoveBox);
}
