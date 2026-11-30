# KUROVERSE — Dark Luxury Anime Streetwear Shopify Theme

> **Tagline:** *WEAR YOUR UNIVERSE.*  
> **Philosophy:** *Not just merchandise. It's an identity.*

**KUROVERSE** is a custom **Shopify Online Store 2.0** theme built directly on top of official **Shopify Dawn**. It uses native Shopify **Liquid**, **JSON templates**, **CSS3**, **vanilla JavaScript**, and the **Shopify Ajax Cart API** (with zero React, Next.js, or third-party Shopify apps).

---

## Key Features

### 1. Category-Based Storefront & Zero-404 Fallbacks
- **Desktop & Mobile Navigation** (`NEW DROPS`, `HOODIES`, `T-SHIRTS`, `JACKETS`, `FOOTWEAR`, `ACCESSORIES`, `BUILD YOUR BOX (X/3)`) implemented in `snippets/header-mega-menu.liquid`, `snippets/header-dropdown-menu.liquid`, `snippets/header-drawer.liquid`, and `sections/header.liquid`.
- Links resolve automatically to real Shopify collections when populated (`collections['hoodies']`, `collections['footwear']`, `collections['t-shirts']`, `collections['jackets']`, `collections['accessories']`, `collections['new-drops']`), and fall back safely to category-specific Liquid templates (`/collections/all?view=<category>` via `templates/collection.*.json`) plus curated cards in `snippets/kuroverse-archive-catalog.liquid` when Admin collections are empty.

### 2. Inline `ADD TO BOX` Product Cards & Variant Handling
- Every eligible product card renders an always-visible **`ADD TO BOX`** button (`snippets/card-box-control.liquid` inside `snippets/card-product.liquid`, or `snippets/kuroverse-archive-catalog.liquid`), paired with variant/size selection and a **`DETAILS`** link/panel.
- Clicking **`ADD TO BOX`** saves the selected variant ID, title, selected size/option, image, and price to the centralized selection manager, updates all header counters immediately without a reload, shows a confirmation toast (`Added to your KUROVERSE Box`), and switches the button state to **`ADDED ✓`** (preventing duplicate additions).

### 3. Central Shared 3-Item Build Your Box System
- Managed across all pages via `window.KuroverseBoxStore` (`assets/kuroverse-box-store.js`) using `localStorage` (`kuroverse_box_draft_v1` and `kuroverse_saved_boxes_v1`).
- Enforces **exactly 3 products**: attempting a 4th item blocks selection and displays `"YOUR BOX IS FULL — REMOVE AN ITEM TO ADD ANOTHER."`.
- **Slide-out Box & Billing Drawer** (`snippets/kuroverse-box-drawer.liquid`): accessible from any page with live subtotal, compare-at savings, Save for Later, and Clear controls.
- **Redesigned `YOUR KUROVERSE BOX` Visual Stage** (`sections/build-your-box.liquid`, `assets/build-your-box.js`, `assets/build-your-box.css`): displays all 3 selected product images side by side with names, selected sizes, prices, visible **`REMOVE`** buttons, progress counter (`0/3 SELECTED` → `3/3 SELECTED` / `YOUR BOX IS READY.`), billing breakdown, and **`ADD COMPLETE BOX TO CART`**.

### 4. One-Click Bundled Add-to-Cart & Grouped Cart Display
- Submitting a completed 3-piece box sends **one** `POST /cart/add.js` request containing all 3 selected Shopify variant IDs tagged with matching line-item properties:
  - `_box_id` (`KVBOX-...`)
  - `_box_name` (`KUROVERSE CUSTOM BOX`)
  - `_box_position` (`1`, `2`, `3`)
  - `_box_size` (`3 ITEMS`)
- Both **Dawn Cart Drawer** (`snippets/cart-drawer.liquid`) and **`/cart`** (`sections/main-cart-items.liquid`) visually group the 3 items under one **`KUROVERSE CUSTOM BOX`** header (`snippets/cart-box-header.liquid`), display **`PICK 01 / 02 / 03`** badges (`snippets/cart-drawer-item.liquid`, `snippets/cart-page-item.liquid`), keep regular non-box products separate, and provide an atomic **`REMOVE BOX`** button (`assets/kuroverse-cart-box.js`, one `POST /cart/update.js` call).
- *(If archive fallback preview items are selected while Shopify Admin has 0 published products, `resolveCheckoutVariants()` attempts live lookup via `/products.json` and prompts to publish products in Shopify Admin rather than simulating a fake cart.)*

### 5. Editorial Storefront & 3D Motion System
- **Color Palette** (`config/settings_data.json`, `assets/kuroverse.css`): `#101010` primary dark ground, `#181818` surface, `#202020` card surface, `#F5F3EF` warm white text, `#A4A4A4` muted text, `#B51F2B` accent crimson, `#333333` borders.
- **Typography**: `oswald_n7` condensed display headings + `dm_sans_n4` body text.
- **Custom Sections & 3D Effects**: `kuro-hero.liquid`, `kuro-brand-intro.liquid`, `kuro-category-grid.liquid`, `kuro-3d-showcase.liquid`, `kuro-box-campaign.liquid`, `kuro-brand-story.liquid`, powered by `assets/kuroverse-3d.css`, `assets/kuroverse-3d.js`, and curated media assets (`kv-*.jpg`, `kv-anime-motion-bg.gif`, `kv-anime-aura-ring.gif`).

---

## Project Structure (Key Custom & Modified Files)

```text
assets/
  kuroverse.css                  # Design tokens, header, cards, drawer & cart box styles
  kuroverse-sections.css         # Homepage & editorial section styles
  kuroverse-3d.css / .js         # 3D kinetic typography & tilt card interactions
  kuroverse-box-store.js         # Central box state, localStorage, drawer & variant sync
  kuroverse-cart-box.js          # Atomic <cart-remove-box> grouped box deletion
  build-your-box.css / .js       # 3-slot Build Your Box visual stage & catalog controller
sections/
  header.liquid                  # Responsive sticky header + mobile BOX (X/3) indicator
  main-collection-banner.liquid  # Category banners, artwork fallbacks & live box counter
  main-collection-product-grid.liquid
  main-cart-items.liquid         # Grouped custom box rendering on /cart
  build-your-box.liquid          # Build Your Box workspace section
  kuro-*.liquid                  # Hero, intro, category grid, 3D showcase, campaign, story
snippets/
  header-mega-menu.liquid        # Desktop category navbar & live box count
  header-drawer.liquid           # Mobile category drawer & live box CTA
  card-product.liquid            # Product card + NEW DROP / LIMITED EDITION badges
  card-box-control.liquid        # Inline ADD TO BOX / ADDED ✓ card control
  kuroverse-archive-catalog.liquid
  kuroverse-box-drawer.liquid    # Floating trigger, toast & slide-out Box/Billing drawer
  cart-box-header.liquid         # Grouped box header + combined total + REMOVE BOX
  cart-drawer.liquid / cart-drawer-item.liquid / cart-page-item.liquid
templates/
  index.json, collection.json, collection.*.json, page.build-your-box.json, cart.json, product.json
```

---

## Shopify Admin Setup

To enable full live Shopify Cart & Checkout across every category:
1. **Publish Products** in **Shopify Admin → Products** (Status: `Active`, Sales Channel: `Online Store`).
2. **Create Collections** in **Shopify Admin → Products → Collections** with handles:
   - `new-drops`
   - `hoodies`
   - `t-shirts`
   - `jackets`
   - `footwear`
   - `accessories`
3. *(Optional)* Create a Page **`Build Your Box`** (handle `build-your-box`) using template **`page.build-your-box`**.
4. *(Optional)* Tag products with `new` / `new-drop` for **`NEW DROP`** badges or `limited` / `limited-edition` for **`LIMITED EDITION`** badges.

---

## Development & CLI Deployment

### Run Local Dev Preview
```powershell
shopify theme dev --store hmxcqn-4s.myshopify.com
```

### Lint Theme Code (`0 errors`)
```powershell
shopify theme check
```

### Upload as Unpublished Theme
```powershell
shopify theme push --store hmxcqn-4s.myshopify.com --unpublished --theme KUROVERSE
```

### Live Store Theme Details
- **Store:** `hmxcqn-4s.myshopify.com`
- **Uploaded Theme:** `KUROVERSE` (`#200219426999`, role: `unpublished`)
- **Preview URL:** `https://hmxcqn-4s.myshopify.com?preview_theme_id=200219426999`
- **Theme Editor:** `https://hmxcqn-4s.myshopify.com/admin/themes/200219426999/editor`

---

## License

Built on [Shopify Dawn](https://github.com/Shopify/dawn). See [LICENSE.md](file:///d:/KUROVERSE/LICENSE.md) for upstream license details.
