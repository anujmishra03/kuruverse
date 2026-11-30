(function () {
  const DRAFT_KEY = 'kuroverse_box_draft_v1';
  const SAVED_KEY = 'kuroverse_saved_boxes_v1';
  const MAX_ITEMS = 3;
  const BOX_FULL_MESSAGE = 'YOUR BOX IS FULL — REMOVE AN ITEM TO ADD ANOTHER.';

  function safeParse(raw, fallback) {
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : fallback;
    } catch {
      return fallback;
    }
  }

  function formatMoney(cents, moneyFormat) {
    if (typeof cents === 'string') cents = cents.replace('.', '');
    const numericCents = Number(cents) || 0;
    const formatString = moneyFormat || window.kuroverseMoneyFormat || '${{amount}}';
    const placeholderRegex = /\{\{\s*(\w+)\s*\}\}/;

    function formatWithDelimiters(number, precision = 2, thousands = ',', decimal = '.') {
      if (Number.isNaN(number) || number == null) return '0';
      const fixed = (number / 100.0).toFixed(precision);
      const parts = fixed.split('.');
      const dollars = parts[0].replace(/(\d)(?=(\d\d\d)+(?!\d))/g, `$1${thousands}`);
      const centsPart = parts[1] ? `${decimal}${parts[1]}` : '';
      return dollars + centsPart;
    }

    const match = formatString.match(placeholderRegex);
    if (!match) return `$${(numericCents / 100).toFixed(2)}`;

    let value = '';
    switch (match[1]) {
      case 'amount':
        value = formatWithDelimiters(numericCents, 2);
        break;
      case 'amount_no_decimals':
        value = formatWithDelimiters(numericCents, 0);
        break;
      case 'amount_with_comma_separator':
        value = formatWithDelimiters(numericCents, 2, '.', ',');
        break;
      case 'amount_no_decimals_with_comma_separator':
        value = formatWithDelimiters(numericCents, 0, '.', ',');
        break;
      case 'amount_with_apostrophe_separator':
        value = formatWithDelimiters(numericCents, 2, "'", '.');
        break;
      default:
        value = formatWithDelimiters(numericCents, 2);
    }

    return formatString.replace(placeholderRegex, value);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  let toastTimer = null;

  const Store = {
    maxItems: MAX_ITEMS,
    boxFullMessage: BOX_FULL_MESSAGE,

    getDraft() {
      return safeParse(localStorage.getItem(DRAFT_KEY), [])
        .filter((item) => item && Number(item.variantId) > 0 && item.available !== false)
        .slice(0, MAX_ITEMS);
    },

    setDraft(items) {
      const next = (Array.isArray(items) ? items : [])
        .filter((item) => item && Number(item.variantId) > 0 && item.available !== false)
        .slice(0, MAX_ITEMS);
      localStorage.setItem(DRAFT_KEY, JSON.stringify(next));
      this.syncHeaderCounters(next);
      this.notify('draft');
      return next;
    },

    syncHeaderCounters(draft = this.getDraft()) {
      const count = draft.length;
      const isComplete = count === MAX_ITEMS;
      document.querySelectorAll('[data-header-box-count]').forEach((el) => {
        el.textContent = String(count);
      });
      document.querySelectorAll('[data-header-box-link]').forEach((link) => {
        link.classList.toggle('is-box-complete', isComplete);
      });
    },

    showToast(message) {
      const toast = document.querySelector('[data-kv-box-toast]');
      const msgEl = document.querySelector('[data-kv-box-toast-msg]');
      if (!toast || !msgEl) return;

      msgEl.textContent = message;
      toast.classList.add('is-visible');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        toast.classList.remove('is-visible');
      }, 4200);
    },

    async validateStoredDraft() {
      const draft = this.getDraft();
      if (!draft.length || typeof fetch !== 'function') return;

      try {
        const checks = await Promise.all(
          draft.map(async (item) => {
            if (item.isArchivePreview || Number(item.variantId) >= 900000) {
              return { item, valid: true };
            }
            try {
              const res = await fetch(`/variants/${Number(item.variantId)}.js`, { cache: 'no-store' });
              if (!res.ok) return { item, valid: false };
              const data = await res.json();
              if (!data || !data.available) return { item, valid: false };
              return {
                item: {
                  ...item,
                  price: Number(data.price ?? item.price),
                  compareAtPrice: Number(data.compare_at_price ?? item.compareAtPrice ?? 0),
                  available: true,
                },
                valid: true,
              };
            } catch {
              return { item, valid: true };
            }
          })
        );

        const validItems = checks.filter((c) => c.valid).map((c) => c.item);
        if (validItems.length !== draft.length) {
          this.setDraft(validItems);
          this.showToast('An unavailable or outdated item was removed from your box.');
        }
      } catch {
        // Non-fatal offline/preview guard
      }
    },

    addPick(pick) {
      const draft = this.getDraft();
      if (pick && draft.some((p) => String(p.productId) === String(pick.productId))) {
        return { ok: false, reason: 'duplicate', message: 'Already in your KUROVERSE Box.', draft };
      }
      if (draft.length >= MAX_ITEMS) {
        return { ok: false, reason: 'full', message: BOX_FULL_MESSAGE, draft };
      }
      if (!pick || !pick.variantId || !pick.available) {
        return { ok: false, reason: 'unavailable', message: 'Selected variant is sold out or unavailable.', draft };
      }
      draft.push({
        productId: String(pick.productId),
        title: String(pick.title || ''),
        variantId: Number(pick.variantId),
        variantTitle: String(pick.variantTitle || ''),
        price: Number(pick.price || 0),
        compareAtPrice: Number(pick.compareAtPrice || 0),
        image: String(pick.image || ''),
        url: String(pick.url || ''),
        available: true,
        isArchivePreview: Boolean(pick.isArchivePreview),
      });
      const updated = this.setDraft(draft);
      return { ok: true, draft: updated };
    },

    removePickAt(index) {
      const draft = this.getDraft();
      if (index < 0 || index >= draft.length) return draft;
      draft.splice(index, 1);
      return this.setDraft(draft);
    },

    removeProduct(productId) {
      const pid = String(productId);
      const draft = this.getDraft().filter((item) => String(item.productId) !== pid);
      return this.setDraft(draft);
    },

    clearDraft() {
      return this.setDraft([]);
    },

    getSavedBoxes() {
      return safeParse(localStorage.getItem(SAVED_KEY), []);
    },

    saveDraftForLater(customName) {
      const draft = this.getDraft();
      if (!draft.length) return { ok: false, reason: 'empty' };

      const saved = this.getSavedBoxes();
      const billing = this.getBillingSummary(draft);
      const entry = {
        id: `SAVED-${Date.now().toString(36).toUpperCase()}`,
        name: customName || `CUSTOM BOX #${saved.length + 1}`,
        savedAt: new Date().toISOString(),
        items: draft,
        subtotal: billing.itemsSubtotal,
      };
      saved.unshift(entry);
      localStorage.setItem(SAVED_KEY, JSON.stringify(saved.slice(0, 10)));
      this.notify('saved');
      return { ok: true, entry };
    },

    loadSavedBox(savedId) {
      const found = this.getSavedBoxes().find((b) => b.id === savedId);
      if (!found || !Array.isArray(found.items)) return false;
      this.setDraft(found.items);
      return true;
    },

    deleteSavedBox(savedId) {
      const next = this.getSavedBoxes().filter((b) => b.id !== savedId);
      localStorage.setItem(SAVED_KEY, JSON.stringify(next));
      this.notify('saved');
      return next;
    },

    getBillingSummary(items = this.getDraft()) {
      const itemsCount = items.length;
      const itemsSubtotal = items.reduce((sum, p) => sum + Number(p.price || 0), 0);
      const compareTotal = items.reduce((sum, p) => {
        const cmp = Number(p.compareAtPrice || 0);
        const pr = Number(p.price || 0);
        return sum + (cmp > pr ? cmp : pr);
      }, 0);
      const savings = Math.max(0, compareTotal - itemsSubtotal);
      return {
        itemsCount,
        itemsSubtotal,
        compareTotal,
        savings,
        estimatedTotal: itemsSubtotal,
      };
    },

    generateBoxId() {
      const timePart = Date.now().toString(36).toUpperCase();
      const randPart = Math.random().toString(36).slice(2, 6).toUpperCase();
      return `KVBOX-${timePart}-${randPart}`;
    },

    async resolveCheckoutVariants(items) {
      const needsLookup = items.some((p) => p.isArchivePreview || Number(p.variantId) >= 900000);
      if (!needsLookup) return items;

      let liveProducts = [];
      try {
        const res = await fetch('/products.json?limit=250', { cache: 'no-store' });
        if (res.ok) {
          const data = await res.json();
          liveProducts = Array.isArray(data?.products) ? data.products : [];
        }
      } catch {
        liveProducts = [];
      }

      const resolved = items.map((pick) => {
        if (!pick.isArchivePreview && Number(pick.variantId) < 900000) return pick;
        const matchProd = liveProducts.find(
          (lp) => lp.title && lp.title.trim().toLowerCase() === String(pick.title || '').trim().toLowerCase()
        );
        if (!matchProd || !Array.isArray(matchProd.variants)) return null;
        const desiredOption = String(pick.variantTitle || '').trim().toLowerCase();
        const matchVar =
          matchProd.variants.find(
            (v) => v.available && desiredOption && String(v.title || '').trim().toLowerCase() === desiredOption
          ) || matchProd.variants.find((v) => v.available);
        if (!matchVar) return null;
        return { ...pick, variantId: Number(matchVar.id), isArchivePreview: false };
      });

      if (resolved.some((r) => !r)) {
        throw new Error(
          'Your selected picks are KUROVERSE archive previews because your Shopify Admin catalog has no published products matching them yet. Publish your products in Shopify Admin → Products to add boxes to Shopify Checkout.'
        );
      }
      return resolved;
    },

    async addItemsToCart(items, triggerElement) {
      if (!Array.isArray(items) || items.length !== MAX_ITEMS) {
        throw new Error(`Please select exactly ${MAX_ITEMS} pieces before adding your box to cart.`);
      }
      const invalid = items.find((p) => !p.variantId || !p.available);
      if (invalid) {
        throw new Error('One of the selected variants is unavailable. Please select an in-stock variant.');
      }

      const checkoutItems = await this.resolveCheckoutVariants(items);
      const boxId = this.generateBoxId();
      const cartDrawer = document.querySelector('cart-drawer');
      const sections = cartDrawer
        ? cartDrawer.getSectionsToRender().map((section) => section.id)
        : ['cart-icon-bubble'];

      const payload = {
        items: checkoutItems.map((pick, index) => ({
          id: Number(pick.variantId),
          quantity: 1,
          properties: {
            _box_id: boxId,
            _box_name: 'KUROVERSE CUSTOM BOX',
            _box_position: String(index + 1),
            _box_size: `${MAX_ITEMS} ITEMS`,
          },
        })),
        sections,
        sections_url: window.location.pathname,
      };

      const addUrl = `${window.routes?.cart_add_url || '/cart/add'}.js`;
      const response = await fetch(addUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify(payload),
      });

      const data = await response.json();
      if (!response.ok || data.status) {
        throw new Error(data.description || data.message || window.cartStrings?.error || 'Could not add box to cart.');
      }

      if (typeof publish === 'function' && typeof PUB_SUB_EVENTS !== 'undefined') {
        await publish(PUB_SUB_EVENTS.cartUpdate, {
          source: 'kuroverse-box',
          cartData: data,
        });
      }

      if (cartDrawer) {
        cartDrawer.classList.remove('is-empty');
        if (triggerElement) cartDrawer.setActiveElement(triggerElement);
        cartDrawer.renderContents(data);
      } else {
        window.location.href = window.routes?.cart_url || '/cart';
      }

      return data;
    },

    notify(scope) {
      window.dispatchEvent(
        new CustomEvent('kuroverse:box-changed', {
          detail: {
            scope,
            draft: this.getDraft(),
            saved: this.getSavedBoxes(),
          },
        })
      );
    },

    formatMoney,
    escapeHtml,
  };

  window.KuroverseBoxStore = Store;

  class KuroverseBoxDrawer extends HTMLElement {
    constructor() {
      super();
      this.fab = this.querySelector('[data-box-drawer-open]');
      this.fabCount = this.querySelector('[data-box-drawer-fab-count]');
      this.panel = this.querySelector('[data-box-drawer-panel]');
      this.overlay = this.querySelector('[data-box-drawer-overlay]');
      this.closeBtn = this.querySelector('[data-box-drawer-close]');
      this.counterEl = this.querySelector('[data-drawer-box-counter]');
      this.slotsEl = this.querySelector('[data-drawer-box-slots]');
      this.subtotalEl = this.querySelector('[data-drawer-box-subtotal]');
      this.savingsRowEl = this.querySelector('[data-drawer-box-savings-row]');
      this.savingsEl = this.querySelector('[data-drawer-box-savings]');
      this.totalEl = this.querySelector('[data-drawer-box-total]');
      this.checkoutBtn = this.querySelector('[data-drawer-box-checkout]');
      this.saveBtn = this.querySelector('[data-drawer-box-save]');
      this.clearBtn = this.querySelector('[data-drawer-box-clear]');
      this.noticeEl = this.querySelector('[data-drawer-box-notice]');
      this.savedListEl = this.querySelector('[data-drawer-saved-list]');
      this.isSubmitting = false;

      this.bindEvents();
      this.render();
      Store.syncHeaderCounters();
      Store.validateStoredDraft();
    }

    bindEvents() {
      if (this.fab) this.fab.addEventListener('click', () => this.open());
      if (this.overlay) this.overlay.addEventListener('click', () => this.close());
      if (this.closeBtn) this.closeBtn.addEventListener('click', () => this.close());
      if (this.checkoutBtn) this.checkoutBtn.addEventListener('click', () => this.handleCheckout());
      if (this.saveBtn) this.saveBtn.addEventListener('click', () => this.handleSave());
      if (this.clearBtn) {
        this.clearBtn.addEventListener('click', () => {
          Store.clearDraft();
          this.showNotice('Box selection cleared.');
        });
      }

      document.addEventListener('keydown', (evt) => {
        if (evt.key === 'Escape' && this.classList.contains('is-open')) {
          this.close();
        }
      });

      window.addEventListener('kuroverse:box-changed', () => {
        Store.syncHeaderCounters();
        this.render();
      });
      window.addEventListener('kuroverse:open-box-drawer', (evt) => {
        if (evt.detail?.message) this.showNotice(evt.detail.message);
        this.open();
      });
    }

    open() {
      this.classList.add('is-open');
      if (this.panel) this.panel.focus();
    }

    close() {
      this.classList.remove('is-open');
    }

    showNotice(msg) {
      if (!this.noticeEl) return;
      this.noticeEl.textContent = msg;
      this.noticeEl.hidden = !msg;
    }

    async handleCheckout() {
      if (this.isSubmitting) return;
      const draft = Store.getDraft();
      if (draft.length !== MAX_ITEMS) {
        this.showNotice(`CHOOSE ${MAX_ITEMS - draft.length} MORE ITEM${MAX_ITEMS - draft.length === 1 ? '' : 'S'} TO COMPLETE YOUR BOX`);
        return;
      }

      this.isSubmitting = true;
      this.render();
      this.showNotice('');

      try {
        await Store.addItemsToCart(draft, this.checkoutBtn);
        Store.clearDraft();
        this.close();
      } catch (err) {
        this.showNotice(err.message || 'Unable to add box to cart.');
      } finally {
        this.isSubmitting = false;
        this.render();
      }
    }

    handleSave() {
      const res = Store.saveDraftForLater();
      if (!res.ok) {
        this.showNotice('Add at least 1 piece before saving for later.');
        return;
      }
      this.showNotice(`Saved "${res.entry.name}" for later!`);
    }

    render() {
      const draft = Store.getDraft();
      const saved = Store.getSavedBoxes();
      const billing = Store.getBillingSummary(draft);
      const count = draft.length;

      if (this.fabCount) {
        this.fabCount.textContent = `${count} / ${MAX_ITEMS}`;
      }
      if (this.fab) {
        const onBuilderPage = Boolean(document.querySelector('kuroverse-box-builder'));
        this.fab.hidden = onBuilderPage;
      }

      if (this.counterEl) this.counterEl.textContent = `${count} / ${MAX_ITEMS} PIECES`;
      if (this.subtotalEl) this.subtotalEl.textContent = formatMoney(billing.itemsSubtotal);
      if (this.totalEl) this.totalEl.textContent = formatMoney(billing.estimatedTotal);
      if (this.savingsRowEl && this.savingsEl) {
        this.savingsRowEl.hidden = billing.savings <= 0;
        this.savingsEl.textContent = `-${formatMoney(billing.savings)}`;
      }

      if (this.checkoutBtn) {
        this.checkoutBtn.disabled = count !== MAX_ITEMS || this.isSubmitting;
        this.checkoutBtn.textContent = this.isSubmitting
          ? 'ADDING BOX TO CART...'
          : count === MAX_ITEMS
            ? 'ADD COMPLETE BOX TO CART'
            : `CHOOSE ${MAX_ITEMS - count} MORE ITEM${MAX_ITEMS - count === 1 ? '' : 'S'}`;
      }

      if (this.saveBtn) this.saveBtn.disabled = count === 0 || this.isSubmitting;
      if (this.clearBtn) this.clearBtn.disabled = count === 0 || this.isSubmitting;

      if (this.slotsEl) {
        this.slotsEl.innerHTML = '';
        for (let i = 0; i < MAX_ITEMS; i++) {
          const item = draft[i];
          const row = document.createElement('div');
          if (item) {
            row.className = 'kv-box-slot';
            row.innerHTML = `
              <div class="kv-box-slot__thumb">
                ${item.image ? `<img src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}">` : `0${i + 1}`}
              </div>
              <div class="kv-box-slot__info">
                <span class="kv-box-slot__kicker">PRODUCT ${i + 1}</span>
                <span class="kv-box-slot__name">${escapeHtml(item.title)}</span>
                ${item.variantTitle ? `<span class="kv-box-slot__variant">${escapeHtml(item.variantTitle)}</span>` : ''}
                <span class="kv-box-slot__price">${escapeHtml(formatMoney(item.price))}</span>
              </div>
              <button type="button" class="kv-box-slot__remove" aria-label="Remove ${escapeHtml(item.title)}" data-drawer-remove="${i}">&times;</button>
            `;
            row.querySelector('[data-drawer-remove]').addEventListener('click', () => Store.removePickAt(i));
          } else {
            row.className = 'kv-box-slot kv-box-slot--empty';
            row.innerHTML = `
              <div class="kv-box-slot__thumb">0${i + 1}</div>
              <div class="kv-box-slot__info">
                <span class="kv-box-slot__kicker">PRODUCT ${i + 1}</span>
                <span class="kv-box-slot__variant">Click "ADD TO BOX" on any product</span>
              </div>
            `;
          }
          this.slotsEl.appendChild(row);
        }
      }

      if (this.savedListEl) {
        if (!saved.length) {
          this.savedListEl.innerHTML = '<p class="kv-saved-empty">No saved boxes yet. Save your current picks to buy later.</p>';
        } else {
          this.savedListEl.innerHTML = '';
          saved.forEach((box) => {
            const card = document.createElement('div');
            card.className = 'kv-saved-card';
            const titles = box.items.map((it) => `${it.title}${it.variantTitle ? ` (${it.variantTitle})` : ''}`).join(' • ');
            card.innerHTML = `
              <div class="kv-saved-card__top">
                <strong class="kv-saved-card__name">${escapeHtml(box.name)}</strong>
                <span class="kv-saved-card__price">${escapeHtml(formatMoney(box.subtotal))}</span>
              </div>
              <p class="kv-saved-card__items">${escapeHtml(titles)}</p>
              <div class="kv-saved-card__actions">
                <button type="button" class="kv-saved-btn" data-load-saved="${escapeHtml(box.id)}">LOAD TO BOX</button>
                ${
                  box.items.length === MAX_ITEMS
                    ? `<button type="button" class="kv-saved-btn kv-saved-btn--primary" data-buy-saved="${escapeHtml(box.id)}">BUY NOW</button>`
                    : ''
                }
                <button type="button" class="kv-saved-btn" data-del-saved="${escapeHtml(box.id)}" aria-label="Delete saved box">&times;</button>
              </div>
            `;
            card.querySelector('[data-load-saved]')?.addEventListener('click', () => {
              Store.loadSavedBox(box.id);
              this.showNotice(`Loaded "${box.name}" into your active box.`);
            });
            card.querySelector('[data-buy-saved]')?.addEventListener('click', async () => {
              try {
                await Store.addItemsToCart(box.items);
                this.close();
              } catch (err) {
                this.showNotice(err.message || 'Unable to add saved box to cart.');
              }
            });
            card.querySelector('[data-del-saved]')?.addEventListener('click', () => {
              Store.deleteSavedBox(box.id);
            });
            this.savedListEl.appendChild(card);
          });
        }
      }
    }
  }

  class KuroverseCardBox extends HTMLElement {
    constructor() {
      super();
      this.productId = this.dataset.productId;
      this.productTitle = this.dataset.productTitle;
      this.productUrl = this.dataset.productUrl;
      this.defaultImage = this.dataset.productImage;
      this.selectEl = this.querySelector('[data-card-box-variant]');
      this.button = this.querySelector('[data-card-box-add]');
      this.detailsToggle = this.querySelector('[data-archive-details-toggle]');
      this.detailsPanel = this.querySelector('[data-archive-details-panel]');
      this.variantsScript = this.querySelector('[data-card-box-variants-json]');
      this.variants = this.variantsScript ? safeParse(this.variantsScript.textContent, []) : [];

      if (this.selectEl) {
        this.selectEl.addEventListener('change', () => this.onVariantChange());
      }
      if (this.detailsToggle && this.detailsPanel) {
        this.detailsToggle.addEventListener('click', (evt) => {
          evt.preventDefault();
          evt.stopPropagation();
          const nextHidden = !this.detailsPanel.hidden;
          this.detailsPanel.hidden = nextHidden;
          this.detailsToggle.setAttribute('aria-expanded', String(!nextHidden));
        });
      }
      if (this.button) {
        this.button.addEventListener('click', (evt) => {
          evt.preventDefault();
          evt.stopPropagation();
          this.handleAdd();
        });
      }

      window.addEventListener('kuroverse:box-changed', () => this.syncButton());
      this.syncButton();
    }

    getSelectedVariant() {
      if (this.selectEl) {
        const id = Number(this.selectEl.value);
        return this.variants.find((v) => Number(v.id) === id) || null;
      }
      const fallbackId = Number(this.dataset.defaultVariantId);
      return this.variants.find((v) => Number(v.id) === fallbackId) || this.variants.find((v) => v.available) || this.variants[0] || null;
    }

    onVariantChange() {
      const variant = this.getSelectedVariant();
      if (variant) {
        const cardWrapper = this.closest('.card-wrapper');
        if (cardWrapper) {
          if (variant.featured_image?.src) {
            const img = cardWrapper.querySelector('.card__media img');
            if (img) {
              img.src = variant.featured_image.src;
              if (img.hasAttribute('srcset')) img.removeAttribute('srcset');
            }
          }
          const priceEl = cardWrapper.querySelector('.price__regular .price-item--regular, .price__sale .price-item--last');
          if (priceEl && variant.price != null) {
            priceEl.textContent = formatMoney(variant.price);
          }
        }
      }
      this.syncButton();
    }

    handleAdd() {
      const draft = Store.getDraft();
      const alreadyInBox = draft.some((p) => String(p.productId) === String(this.productId));
      if (alreadyInBox) {
        Store.showToast(`Already in your KUROVERSE Box (${draft.length}/${MAX_ITEMS}).`);
        this.syncButton();
        return;
      }

      const variant = this.getSelectedVariant();
      if (!variant || !variant.available) {
        Store.showToast('Selected variant is sold out or unavailable.');
        return;
      }

      const res = Store.addPick({
        productId: this.productId,
        title: this.productTitle,
        variantId: variant.id,
        variantTitle: variant.title === 'Default Title' ? '' : variant.title,
        price: variant.price,
        compareAtPrice: variant.compare_at_price || 0,
        image: variant.featured_image?.src || this.defaultImage,
        url: this.productUrl,
        available: true,
        isArchivePreview: this.dataset.archivePreview === 'true',
      });

      if (!res.ok && res.reason === 'full') {
        Store.showToast(BOX_FULL_MESSAGE);
      } else if (res.ok) {
        if (res.draft.length === MAX_ITEMS) {
          Store.showToast('Added to your KUROVERSE Box — YOUR BOX IS READY!');
        } else {
          Store.showToast(`Added to your KUROVERSE Box (${res.draft.length}/${MAX_ITEMS}).`);
        }
      }
    }

    syncButton() {
      if (!this.button) return;
      const variant = this.getSelectedVariant();
      const draft = Store.getDraft();
      const inBox = draft.some((p) => String(p.productId) === String(this.productId));

      if (inBox) {
        this.button.disabled = false;
        this.button.classList.add('is-in-box', 'is-added');
        this.button.setAttribute('aria-pressed', 'true');
        this.button.textContent = 'ADDED ✓';
        return;
      }

      this.button.classList.remove('is-in-box', 'is-added');
      this.button.setAttribute('aria-pressed', 'false');

      if (!variant || !variant.available) {
        this.button.disabled = true;
        this.button.textContent = 'SOLD OUT';
        return;
      }

      this.button.disabled = false;
      this.button.textContent = 'ADD TO BOX';
    }
  }

  class KuroversePdpBox extends HTMLElement {
    constructor() {
      super();
      this.productId = this.dataset.productId;
      this.productTitle = this.dataset.productTitle;
      this.productUrl = this.dataset.productUrl;
      this.defaultImage = this.dataset.productImage;
      this.variantsScript = this.querySelector('[data-pdp-variants-json]');
      this.variants = this.variantsScript ? safeParse(this.variantsScript.textContent, []) : [];
      this.addBtn = this.querySelector('[data-pdp-add-box]');
      this.viewBtn = this.querySelector('[data-pdp-view-box]');

      if (this.addBtn) {
        this.addBtn.addEventListener('click', () => this.handleAdd());
      }
      if (this.viewBtn) {
        this.viewBtn.addEventListener('click', () => {
          window.dispatchEvent(new CustomEvent('kuroverse:open-box-drawer'));
        });
      }

      const productInfo = this.closest('product-info') || document;
      productInfo.addEventListener('change', () => setTimeout(() => this.syncButton(), 50));
      window.addEventListener('kuroverse:box-changed', () => this.syncButton());
      this.syncButton();
    }

    getCurrentVariant() {
      const formScope = this.closest('product-form') || document;
      const idInput = formScope.querySelector('input[name="id"]');
      const currentId = idInput ? Number(idInput.value) : Number(this.dataset.defaultVariantId);
      return this.variants.find((v) => Number(v.id) === currentId) || this.variants[0] || null;
    }

    handleAdd() {
      const draft = Store.getDraft();
      if (draft.some((p) => String(p.productId) === String(this.productId))) {
        Store.showToast(`Already in your KUROVERSE Box (${draft.length}/${MAX_ITEMS}).`);
        this.syncButton();
        return;
      }

      const variant = this.getCurrentVariant();
      if (!variant || !variant.available) {
        Store.showToast('Selected variant is sold out or unavailable.');
        return;
      }

      const res = Store.addPick({
        productId: this.productId,
        title: this.productTitle,
        variantId: variant.id,
        variantTitle: variant.title === 'Default Title' ? '' : variant.title,
        price: variant.price,
        compareAtPrice: variant.compare_at_price || 0,
        image: variant.featured_image?.src || this.defaultImage,
        url: this.productUrl,
        available: true,
        isArchivePreview: this.dataset.archivePreview === 'true',
      });

      if (!res.ok && res.reason === 'full') {
        Store.showToast(BOX_FULL_MESSAGE);
      } else if (res.ok) {
        if (res.draft.length === MAX_ITEMS) {
          Store.showToast('Added to your KUROVERSE Box — YOUR BOX IS READY!');
        } else {
          Store.showToast(`Added to your KUROVERSE Box (${res.draft.length}/${MAX_ITEMS}).`);
        }
      }
    }

    syncButton() {
      if (!this.addBtn) return;
      const variant = this.getCurrentVariant();
      const draft = Store.getDraft();
      const inBox = draft.some((p) => String(p.productId) === String(this.productId));

      if (inBox) {
        this.addBtn.disabled = false;
        this.addBtn.setAttribute('aria-pressed', 'true');
        this.addBtn.textContent = 'ADDED ✓';
        return;
      }

      this.addBtn.setAttribute('aria-pressed', 'false');
      if (!variant || !variant.available) {
        this.addBtn.disabled = true;
        this.addBtn.textContent = 'VARIANT UNAVAILABLE FOR BOX';
        return;
      }
      this.addBtn.disabled = false;
      this.addBtn.textContent =
        draft.length >= MAX_ITEMS
          ? 'BOX FULL (3/3)'
          : `ADD TO BOX (${draft.length}/${MAX_ITEMS})`;
    }
  }

  if (!customElements.get('kuroverse-box-drawer')) {
    customElements.define('kuroverse-box-drawer', KuroverseBoxDrawer);
  }
  if (!customElements.get('kuroverse-card-box')) {
    customElements.define('kuroverse-card-box', KuroverseCardBox);
  }
  if (!customElements.get('kuroverse-pdp-box')) {
    customElements.define('kuroverse-pdp-box', KuroversePdpBox);
  }
  Store.syncHeaderCounters();
  Store.notify('init');
})();
