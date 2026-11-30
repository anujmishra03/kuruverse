class KuroverseBoxBuilder extends HTMLElement {
  constructor() {
    super();
    this.maxItems = parseInt(this.dataset.boxSize || '3', 10);
    this.boxName = this.dataset.boxName || 'KUROVERSE CUSTOM BOX';
    this.moneyFormat = this.dataset.moneyFormat || '${{amount}}';
    this.selectedPicks = this.readInitialDraft();
    this.isSubmitting = false;

    this.cards = Array.from(this.querySelectorAll('[data-box-card]'));
    this.stepPills = Array.from(this.querySelectorAll('[data-box-step]'));
    this.filterButtons = Array.from(this.querySelectorAll('[data-box-filter]'));
    this.slotsContainer = this.querySelector('[data-box-slots]');
    this.counterEl = this.querySelector('[data-box-counter]');
    this.statusLineEl = this.querySelector('[data-box-status-line]');
    this.subtotalEl = this.querySelector('[data-box-subtotal]');
    this.savingsRowEl = this.querySelector('[data-box-savings-row]');
    this.savingsEl = this.querySelector('[data-box-savings]');
    this.totalEl = this.querySelector('[data-box-total]');
    this.submitBtn = this.querySelector('[data-box-submit]');
    this.saveBtn = this.querySelector('[data-box-save]');
    this.clearBtn = this.querySelector('[data-box-clear]');
    this.savedListEl = this.querySelector('[data-box-saved-list]');
    this.alertEl = this.querySelector('[data-box-alert]');
    this.alertTextEl = this.querySelector('[data-box-alert-text]');
    this.alertCloseBtn = this.querySelector('[data-box-alert-close]');
    this.errorEl = this.querySelector('[data-box-error]');
    this.mobileCountEl = this.querySelector('[data-box-mobile-count]');
    this.mobilePriceEl = this.querySelector('[data-box-mobile-price]');
    this.mobileActionBtn = this.querySelector('[data-box-mobile-action]');
    this.summaryPanel = this.querySelector('[data-box-summary]');

    this.bindEvents();
    this.render();
  }

  readInitialDraft() {
    if (window.KuroverseBoxStore) {
      return window.KuroverseBoxStore.getDraft();
    }
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem('kuroverse_box_draft_v1') : null;
      const parsed = raw ? JSON.parse(raw) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item) => item && Number(item.variantId) > 0 && item.available !== false).slice(0, 3);
    } catch {
      return [];
    }
  }

  bindEvents() {
    this.cards.forEach((card) => {
      const selectEl = card.querySelector('[data-variant-select]');
      const toggleBtn = card.querySelector('[data-select-toggle]');
      const addAnotherBtn = card.querySelector('[data-add-another]');

      if (selectEl) {
        selectEl.addEventListener('change', () => this.onVariantChange(card, selectEl));
      }

      if (toggleBtn) {
        toggleBtn.addEventListener('click', () => this.onToggleProduct(card));
      }

      if (addAnotherBtn) {
        addAnotherBtn.addEventListener('click', () => this.onAddAnother(card));
      }
    });

    this.filterButtons.forEach((btn) => {
      btn.addEventListener('click', () => this.onFilterClick(btn));
    });

    if (this.saveBtn) {
      this.saveBtn.addEventListener('click', () => {
        if (!window.KuroverseBoxStore) return;
        const res = window.KuroverseBoxStore.saveDraftForLater();
        if (!res.ok) {
          this.showAlert('Select at least 1 piece before saving for later.');
        } else {
          this.showAlert(`Saved "${res.entry.name}" for later!`);
        }
      });
    }

    if (this.clearBtn) {
      this.clearBtn.addEventListener('click', () => this.clearAll());
    }

    if (typeof window.addEventListener === 'function') {
      window.addEventListener('kuroverse:box-changed', () => {
        if (window.KuroverseBoxStore && !this._syncingStore) {
          this.selectedPicks = window.KuroverseBoxStore.getDraft();
          this.render();
        }
      });
    }

    if (this.submitBtn) {
      this.submitBtn.addEventListener('click', () => this.addBoxToCart());
    }

    if (this.alertCloseBtn) {
      this.alertCloseBtn.addEventListener('click', () => this.hideAlert());
    }

    if (this.mobileActionBtn) {
      this.mobileActionBtn.addEventListener('click', () => {
        if (this.selectedPicks.length === this.maxItems) {
          this.addBoxToCart();
        } else {
          this.summaryPanel?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });
    }
  }

  getCardSelectedVariant(card) {
    const variantsScript = card.querySelector('[data-variants-json]');
    const variants = variantsScript ? JSON.parse(variantsScript.textContent) : [];
    const selectEl = card.querySelector('[data-variant-select]');
    const selectedId = selectEl ? Number(selectEl.value) : Number(card.dataset.defaultVariantId);

    const matched = variants.find((v) => Number(v.id) === selectedId);
    if (matched) return matched;

    return variants.find((v) => v.available) || variants[0] || null;
  }

  onVariantChange(card, selectEl) {
    const variant = this.getCardSelectedVariant(card);
    if (!variant) return;

    const priceEl = card.querySelector('[data-card-price]');
    const compareEl = card.querySelector('[data-card-compare]');
    const imgEl = card.querySelector('[data-card-image]');
    const toggleBtn = card.querySelector('[data-select-toggle]');

    if (priceEl) {
      priceEl.textContent = this.formatMoney(variant.price);
    }

    if (compareEl) {
      if (variant.compare_at_price && variant.compare_at_price > variant.price) {
        compareEl.textContent = this.formatMoney(variant.compare_at_price);
        compareEl.hidden = false;
      } else {
        compareEl.hidden = true;
      }
    }

    if (imgEl && variant.featured_image && variant.featured_image.src) {
      imgEl.src = variant.featured_image.src;
      if (variant.featured_image.alt) {
        imgEl.alt = variant.featured_image.alt;
      }
    }

    const productId = card.dataset.productId;
    const matchingPicks = this.selectedPicks.filter((pick) => pick.productId === productId);

    if (matchingPicks.length > 0 && !variant.available) {
      this.selectedPicks = this.selectedPicks.filter((pick) => pick.productId !== productId);
      this.syncStore();
      this.showAlert('That variant is unavailable and was removed from your box.');
    } else if (matchingPicks.length === 1 && variant.available) {
      const existingPick = matchingPicks[0];
      existingPick.variantId = Number(variant.id);
      existingPick.variantTitle = variant.title === 'Default Title' ? '' : variant.title;
      existingPick.price = Number(variant.price);
      existingPick.compareAtPrice = Number(variant.compare_at_price || 0);
      existingPick.image = variant.featured_image?.src || card.dataset.productImage;
      existingPick.available = true;
      this.syncStore();
    }

    if (toggleBtn) {
      if (!variant.available) {
        toggleBtn.disabled = true;
        toggleBtn.textContent = 'SOLD OUT';
      } else {
        toggleBtn.disabled = false;
      }
    }

    this.render();
  }

  onToggleProduct(card) {
    this.hideAlert();
    this.hideError();

    const productId = card.dataset.productId;
    const existingIndex = this.selectedPicks.findIndex((pick) => String(pick.productId) === String(productId));

    if (existingIndex !== -1) {
      this.showAlert('Already in your KUROVERSE Box — use REMOVE above to change or replace it.');
      if (window.KuroverseBoxStore) {
        window.KuroverseBoxStore.showToast(`Already in your KUROVERSE Box (${this.selectedPicks.length}/${this.maxItems}).`);
      }
      return;
    }

    this.addPickFromCard(card);
  }

  onAddAnother(card) {
    this.hideAlert();
    this.hideError();
    this.addPickFromCard(card);
  }

  addPickFromCard(card) {
    const productId = card.dataset.productId;
    if (this.selectedPicks.some((pick) => String(pick.productId) === String(productId))) {
      this.showAlert('Already in your KUROVERSE Box.');
      return;
    }

    if (this.selectedPicks.length >= this.maxItems) {
      const fullMsg = 'YOUR BOX IS FULL — REMOVE AN ITEM TO ADD ANOTHER.';
      this.showAlert(fullMsg);
      if (window.KuroverseBoxStore) {
        window.KuroverseBoxStore.showToast(fullMsg);
      }
      return;
    }

    const variant = this.getCardSelectedVariant(card);
    if (!variant || !variant.available) {
      this.showAlert('Please choose an available variant before adding this piece to your box.');
      return;
    }

    this.selectedPicks.push({
      productId: card.dataset.productId,
      title: card.dataset.productTitle,
      url: card.dataset.productUrl || '',
      variantId: Number(variant.id),
      variantTitle: variant.title === 'Default Title' ? '' : variant.title,
      price: Number(variant.price),
      compareAtPrice: Number(variant.compare_at_price || 0),
      image: variant.featured_image?.src || card.dataset.productImage,
      available: true,
      isArchivePreview: card.dataset.archivePreview === 'true',
    });

    this.syncStore();
    if (window.KuroverseBoxStore) {
      window.KuroverseBoxStore.showToast(
        this.selectedPicks.length === this.maxItems
          ? 'Added to your KUROVERSE Box — YOUR BOX IS READY!'
          : `Added to your KUROVERSE Box (${this.selectedPicks.length}/${this.maxItems}).`
      );
    }
    this.render();
  }

  syncStore() {
    if (!window.KuroverseBoxStore) return;
    this._syncingStore = true;
    window.KuroverseBoxStore.setDraft(this.selectedPicks);
    this._syncingStore = false;
  }

  onFilterClick(activeBtn) {
    const filterValue = activeBtn.dataset.boxFilter;
    this.filterButtons.forEach((btn) => {
      const isActive = btn === activeBtn;
      btn.classList.toggle('is-active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });

    this.cards.forEach((card) => {
      const type = (card.dataset.productType || '').toLowerCase();
      const visible = filterValue === 'all' || type === filterValue.toLowerCase();
      card.hidden = !visible;
    });
  }

  clearAll() {
    this.selectedPicks = [];
    this.syncStore();
    this.hideAlert();
    this.hideError();
    this.render();
  }

  render() {
    const count = this.selectedPicks.length;
    const subtotal = this.selectedPicks.reduce((sum, pick) => sum + Number(pick.price || 0), 0);
    const isComplete = count === this.maxItems;

    // Step tracker
    this.stepPills.forEach((pill, index) => {
      const isFilled = index < count;
      const isActive = index === count && count < this.maxItems;
      pill.classList.toggle('is-complete', isFilled);
      pill.classList.toggle('is-active', isActive);

      const stateEl = pill.querySelector('[data-step-state]');
      if (stateEl) {
        if (isFilled) {
          stateEl.textContent = 'SELECTED';
        } else if (isActive) {
          stateEl.textContent = 'CHOOSE NOW';
        } else {
          stateEl.textContent = 'PENDING';
        }
      }
    });

    // Cards state
    this.cards.forEach((card) => {
      const productId = card.dataset.productId;
      const pickIndices = [];
      this.selectedPicks.forEach((pick, idx) => {
        if (pick.productId === productId) pickIndices.push(idx);
      });
      const pickCount = pickIndices.length;
      const isSelected = pickCount > 0;
      const variant = this.getCardSelectedVariant(card);
      const isAvailable = Boolean(variant && variant.available);

      card.classList.toggle('is-selected', isSelected);

      const badge = card.querySelector('[data-pick-badge]');
      if (badge) {
        badge.hidden = !isSelected;
        if (isSelected) {
          badge.textContent = `ADDED • SLOT 0${pickIndices[0] + 1}`;
        }
      }

      const btn = card.querySelector('[data-select-toggle]');
      if (btn) {
        btn.classList.toggle('is-added', isSelected);
        if (isSelected) {
          btn.disabled = false;
          btn.textContent = 'ADDED ✓';
        } else if (!isAvailable) {
          btn.disabled = true;
          btn.textContent = 'SOLD OUT';
        } else {
          btn.disabled = false;
          btn.textContent = 'ADD TO BOX';
        }
        btn.setAttribute('aria-pressed', String(isSelected));
      }

      const addAnotherBtn = card.querySelector('[data-add-another]');
      if (addAnotherBtn) {
        addAnotherBtn.hidden = true;
      }
    });

    // Visual 3-Slot Showcase
    if (this.slotsContainer) {
      this.slotsContainer.innerHTML = '';
      for (let i = 0; i < this.maxItems; i++) {
        const pick = this.selectedPicks[i];
        const slot = document.createElement('div');
        if (pick) {
          const itemUrl = pick.url ? this.escapeAttr(pick.url) : '#';
          slot.className = 'kv-stage-slot';
          slot.innerHTML = `
            <div class="kv-stage-slot__media">
              ${
                pick.image
                  ? `<a href="${itemUrl}" style="display:block;width:100%;height:100%;"><img src="${this.escapeAttr(pick.image)}" alt="${this.escapeAttr(pick.title)}"></a>`
                  : `<span class="kv-stage-slot__empty-num">0${i + 1}</span>`
              }
              <span class="kv-stage-slot__tag">SLOT 0${i + 1}</span>
            </div>
            <div class="kv-stage-slot__body">
              <h3 class="kv-stage-slot__title">
                ${pick.url ? `<a href="${itemUrl}">${this.escapeHtml(pick.title)}</a>` : this.escapeHtml(pick.title)}
              </h3>
              ${pick.variantTitle ? `<span class="kv-stage-slot__variant">${this.escapeHtml(pick.variantTitle)}</span>` : '<span class="kv-stage-slot__variant">Standard Fit</span>'}
              <span class="kv-stage-slot__price">${this.escapeHtml(this.formatMoney(pick.price))}</span>
              <button type="button" class="kv-stage-slot__remove" aria-label="Remove ${this.escapeAttr(pick.title)} from box" data-remove-index="${i}">
                REMOVE
              </button>
            </div>
          `;
          slot.querySelector('[data-remove-index]').addEventListener('click', () => {
            this.selectedPicks.splice(i, 1);
            this.syncStore();
            this.hideAlert();
            if (window.KuroverseBoxStore) {
              window.KuroverseBoxStore.showToast(`Removed item — Slot 0${i + 1} is now open.`);
            }
            this.render();
          });
        } else {
          slot.className = 'kv-stage-slot kv-stage-slot--empty';
          slot.innerHTML = `
            <div class="kv-stage-slot__media">
              <span class="kv-stage-slot__empty-num">0${i + 1}</span>
              <span class="kv-stage-slot__tag">OPEN SLOT</span>
            </div>
            <div class="kv-stage-slot__body">
              <h3 class="kv-stage-slot__title">SLOT 0${i + 1} EMPTY</h3>
              <span class="kv-stage-slot__variant">Add any piece from Hoodies, Footwear, T-Shirts, Jackets, Accessories, or below.</span>
            </div>
          `;
        }
        this.slotsContainer.appendChild(slot);
      }
    }

    if (this.counterEl) {
      this.counterEl.textContent = `${count}/${this.maxItems} SELECTED`;
    }
    if (this.statusLineEl) {
      const remaining = this.maxItems - count;
      this.statusLineEl.textContent = isComplete
        ? 'YOUR BOX IS READY.'
        : `CHOOSE ${remaining} MORE ITEM${remaining === 1 ? '' : 'S'} TO COMPLETE YOUR BOX`;
      this.statusLineEl.style.color = isComplete ? '#4AD295' : '';
    }

    const formattedSubtotal = this.formatMoney(subtotal);
    const compareTotal = this.selectedPicks.reduce((sum, p) => {
      const cmp = Number(p.compareAtPrice || 0);
      const pr = Number(p.price || 0);
      return sum + (cmp > pr ? cmp : pr);
    }, 0);
    const savings = Math.max(0, compareTotal - subtotal);

    if (this.subtotalEl) {
      this.subtotalEl.textContent = formattedSubtotal;
    }
    if (this.totalEl) {
      this.totalEl.textContent = formattedSubtotal;
    }
    if (this.savingsRowEl && this.savingsEl) {
      this.savingsRowEl.hidden = savings <= 0;
      this.savingsEl.textContent = `-${this.formatMoney(savings)}`;
    }
    if (this.saveBtn) {
      this.saveBtn.disabled = count === 0 || this.isSubmitting;
    }

    if (this.savedListEl && window.KuroverseBoxStore) {
      const saved = window.KuroverseBoxStore.getSavedBoxes();
      if (!saved.length) {
        this.savedListEl.innerHTML = '<p class="kv-saved-empty">No saved boxes yet.</p>';
      } else {
        this.savedListEl.innerHTML = '';
        saved.forEach((box) => {
          const card = document.createElement('div');
          card.className = 'kv-saved-card';
          const titles = box.items.map((it) => `${it.title}${it.variantTitle ? ` (${it.variantTitle})` : ''}`).join(' • ');
          card.innerHTML = `
            <div class="kv-saved-card__top">
              <strong class="kv-saved-card__name">${this.escapeHtml(box.name)}</strong>
              <span class="kv-saved-card__price">${this.escapeHtml(this.formatMoney(box.subtotal))}</span>
            </div>
            <p class="kv-saved-card__items">${this.escapeHtml(titles)}</p>
            <div class="kv-saved-card__actions">
              <button type="button" class="kv-saved-btn" data-builder-load="${this.escapeAttr(box.id)}">LOAD</button>
              ${
                box.items.length === this.maxItems
                  ? `<button type="button" class="kv-saved-btn kv-saved-btn--primary" data-builder-buy="${this.escapeAttr(box.id)}">BUY NOW</button>`
                  : ''
              }
              <button type="button" class="kv-saved-btn" data-builder-del="${this.escapeAttr(box.id)}" aria-label="Delete saved box">&times;</button>
            </div>
          `;
          card.querySelector('[data-builder-load]')?.addEventListener('click', () => {
            window.KuroverseBoxStore.loadSavedBox(box.id);
            this.showAlert(`Loaded "${box.name}" into your box.`);
          });
          card.querySelector('[data-builder-buy]')?.addEventListener('click', async () => {
            try {
              await window.KuroverseBoxStore.addItemsToCart(box.items);
            } catch (err) {
              this.showError(err.message || 'Unable to add saved box to cart.');
            }
          });
          card.querySelector('[data-builder-del]')?.addEventListener('click', () => {
            window.KuroverseBoxStore.deleteSavedBox(box.id);
          });
          this.savedListEl.appendChild(card);
        });
      }
    }

    if (this.submitBtn) {
      this.submitBtn.disabled = !isComplete || this.isSubmitting;
      this.submitBtn.textContent = this.isSubmitting
        ? 'ADDING BOX TO CART...'
        : isComplete
          ? 'ADD COMPLETE BOX TO CART'
          : `CHOOSE ${this.maxItems - count} MORE ITEM${this.maxItems - count === 1 ? '' : 'S'}`;
    }

    if (this.clearBtn) {
      this.clearBtn.disabled = count === 0 || this.isSubmitting;
    }

    if (this.mobileCountEl) {
      this.mobileCountEl.textContent = `${count} / ${this.maxItems} SELECTED`;
    }
    if (this.mobilePriceEl) {
      this.mobilePriceEl.textContent = formattedSubtotal;
    }
    if (this.mobileActionBtn) {
      this.mobileActionBtn.textContent = isComplete ? 'ADD YOUR BOX TO CART' : 'VIEW YOUR BOX';
    }
  }

  generateBoxId() {
    const timePart = Date.now().toString(36).toUpperCase();
    const randPart = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `KVBOX-${timePart}-${randPart}`;
  }

  async addBoxToCart() {
    if (this.isSubmitting) return;
    this.hideError();
    this.hideAlert();

    if (this.selectedPicks.length !== this.maxItems) {
      this.showError(`Please select exactly ${this.maxItems} products before adding your box.`);
      return;
    }

    const invalidPick = this.selectedPicks.find((pick) => !pick.variantId || !pick.available);
    if (invalidPick) {
      this.showError('One of your selected variants is unavailable. Please choose an in-stock variant.');
      return;
    }

    this.isSubmitting = true;
    this.render();

    try {
      const resolvedPicks = window.KuroverseBoxStore?.resolveCheckoutVariants
        ? await window.KuroverseBoxStore.resolveCheckoutVariants(this.selectedPicks)
        : this.selectedPicks;

      const boxId = this.generateBoxId();
      const cartDrawer = document.querySelector('cart-drawer');
      const sections = cartDrawer
        ? cartDrawer.getSectionsToRender().map((section) => section.id)
        : ['cart-icon-bubble'];

      const payload = {
        items: resolvedPicks.map((pick, index) => ({
          id: Number(pick.variantId),
          quantity: 1,
          properties: {
            _box_id: boxId,
            _box_name: this.boxName,
            _box_position: String(index + 1),
            _box_size: `${this.maxItems} ITEMS`,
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
          source: 'build-your-box',
          cartData: data,
        });
      }

      if (cartDrawer) {
        cartDrawer.classList.remove('is-empty');
        cartDrawer.setActiveElement(this.submitBtn);
        cartDrawer.renderContents(data);
      } else {
        window.location.href = window.routes?.cart_url || '/cart';
        return;
      }

      this.selectedPicks = [];
      this.syncStore();
    } catch (err) {
      this.showError(err.message || 'Unable to add your box to cart. Please try again.');
    } finally {
      this.isSubmitting = false;
      this.render();
    }
  }

  showAlert(msg) {
    if (!this.alertEl || !this.alertTextEl) return;
    this.alertTextEl.textContent = msg;
    this.alertEl.hidden = false;
  }

  hideAlert() {
    if (!this.alertEl) return;
    this.alertEl.hidden = true;
  }

  showError(msg) {
    if (!this.errorEl) return;
    this.errorEl.textContent = msg;
    this.errorEl.hidden = false;
  }

  hideError() {
    if (!this.errorEl) return;
    this.errorEl.hidden = true;
  }

  formatMoney(cents) {
    if (typeof cents === 'string') cents = cents.replace('.', '');
    const numericCents = Number(cents) || 0;
    const formatString = this.moneyFormat || '${{amount}}';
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

  escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  escapeAttr(str) {
    return this.escapeHtml(str);
  }
}

if (!customElements.get('kuroverse-box-builder')) {
  customElements.define('kuroverse-box-builder', KuroverseBoxBuilder);
}
