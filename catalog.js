"use strict";

// Рабочий адрес формы Formspree. Письма приходят на почту аккаунта, под которым создана форма.
const FORM_ENDPOINT = "https://formspree.io/f/myejlqqd";
const CART_STORAGE_KEY = "eternaBloomCart";
// Минимальная сумма товаров для оформления предварительной заявки.
const MIN_ORDER_TOTAL = 2000;

// Сколько карточек показывать на одной странице (16 или 32): 16 карточек
// ровно заполняют четыре ряда по четыре карточки на компьютере.
const DEFAULT_PAGE_SIZE = 16;
let pageSize = DEFAULT_PAGE_SIZE;

// Ссылки на элементы страницы, с которыми будет работать JavaScript.
const productGrid = document.getElementById("product-grid");
const pagination = document.getElementById("pagination");
const resultsMeta = document.getElementById("results-meta");
const resultsTitle = document.getElementById("results-title");
const resultsSection = document.querySelector(".results");
const categoryOptions = document.getElementById("category-options");
const resetButton = document.getElementById("reset-filters");
const stockUpdated = document.getElementById("stock-updated");
const pageSizeSelect = document.getElementById("page-size");
const searchInput = document.getElementById("search-query");
const priceMinInput = document.getElementById("price-min");
const priceMaxInput = document.getElementById("price-max");
const colorFilterSelect = document.getElementById("color-filter");
const inStockOnlyInput = document.getElementById("in-stock-only");

// Ссылки на элементы модального окна с увеличенным фото.
const lightbox = document.getElementById("lightbox");
const lightboxImage = document.getElementById("lightbox-image");
const lightboxBadge = document.getElementById("lightbox-badge");
const lightboxStock = document.getElementById("lightbox-stock");
const lightboxSku = document.getElementById("lightbox-sku");
const lightboxTitle = document.getElementById("lightbox-title");
const lightboxPrice = document.getElementById("lightbox-price");
const lightboxDescription = document.getElementById("lightbox-description");
const lightboxSpecs = document.getElementById("lightbox-specs");
const lightboxColors = document.getElementById("lightbox-colors");
const lightboxColorCaption = document.getElementById("lightbox-color-caption");
const lightboxOrder = document.getElementById("lightbox-order");
const lightboxOrderUnavailable = document.getElementById("lightbox-order-unavailable");
const lightboxClose = document.getElementById("lightbox-close");
const lightboxPrev = document.getElementById("lightbox-prev");
const lightboxNext = document.getElementById("lightbox-next");
const lightboxNav = document.getElementById("lightbox-nav");

// Ссылки на корзину, её счётчик и форму заказа.
const cartOpenButton = document.getElementById("cart-open");
const cartCount = document.getElementById("cart-count");
const cartModal = document.getElementById("cart-modal");
const cartClose = document.getElementById("cart-close");
const cartEmpty = document.getElementById("cart-empty");
const cartLayout = document.getElementById("cart-layout");
const cartItemsContainer = document.getElementById("cart-items");
const cartClear = document.getElementById("cart-clear");
const cartTotal = document.getElementById("cart-total");
const cartGoodsTotal = document.getElementById("cart-goods-total");
const cartDelivery = document.getElementById("cart-delivery");
const cartDeliveryNote = document.getElementById("cart-delivery-note");
const cartMinimum = document.getElementById("cart-minimum");
const orderForm = document.getElementById("order-form");
const orderPhone = document.getElementById("order-phone");
const orderName = document.getElementById("order-name");
const orderComment = document.getElementById("order-comment");
const orderAddress = document.getElementById("order-address");
const orderConsent = document.getElementById("order-consent");
const orderGotcha = document.getElementById("order-gotcha");
const orderSubmit = document.getElementById("order-submit");
const orderStatus = document.getElementById("order-status");
const orderPhoneError = document.getElementById("order-phone-error");
const orderAddressError = document.getElementById("order-address-error");
const orderConsentError = document.getElementById("order-consent-error");
const cartToast = document.getElementById("cart-toast");

// Номер открытой страницы. При изменении фильтров возвращаем его к первой странице.
let currentPage = 1;

// Список товаров, которые прошли фильтры. Нужен для открытия карточки в Lightbox.
let filteredProducts = [];
let lightboxIndex = -1;
let lastFocusedElement = null;
let lastCartFocusedElement = null;
let cartItems = [];
let cartToastTimer = null;
let orderSubmitting = false;

// Состояние поиска и фильтров. По умолчанию, как и раньше, показываем товары,
// у которых есть хотя бы один цвет в наличии.
const DEFAULT_IN_STOCK_ONLY = true;
const filterState = {
  categories: [],
  query: "",
  priceMin: "",
  priceMax: "",
  color: "",
  inStockOnly: DEFAULT_IN_STOCK_ONLY
};

// Какой цвет выбран вручную в каждой карточке: sku товара → offerId цвета.
// offerId, а не название: у семи товаров есть цвета с одинаковыми названиями.
const selectedVariantOffers = new Map();

// Четыре простые категории каталога. Сопоставление идёт по группе товара (theme).
const CATEGORY_NAMES = ["Букеты", "Ёлки", "Деревья", "Кашпо"];
const DEFAULT_COLOR = "#d8c4bc";

// Если в тексте есть символы < > & ", они не должны ломать HTML-разметку.
function escapeHTML(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// 1500 превращаем в «1 500 ₽».
function formatPrice(value) {
  const number = new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value);
  return number.replace(".", ",") + " ₽";
}

// Свежие остаток и итоговую цену каждого цвета берём из stock.js и подставляем
// варианту с тем же offerId. Цена в stock.js уже учитывает скидку, поэтому
// повторная синхронизация не вернёт старую цену. Сумма по товару нужна только
// как справочная и для общего признака наличия хотя бы одного цвета.
function applyStockSnapshot() {
  if (typeof stockSnapshot === "undefined") return;

  products.forEach(function (product) {
    if (!Array.isArray(product.variants)) return;
    let firstFreshPrice = null;

    if (stockSnapshot.items && Object.prototype.hasOwnProperty.call(stockSnapshot.items, product.sku)) {
      const freshVariants = stockSnapshot.items[product.sku];
      if (Array.isArray(freshVariants)) {
        product.variants.forEach(function (variant) {
          const fresh = freshVariants.find(function (item) {
            return String(item.offerId) === String(variant.offerId);
          });
          if (fresh) {
            variant.stock = Math.max(0, Number(fresh.stock) || 0);
            if (fresh.price !== undefined && fresh.price !== null && Number.isFinite(Number(fresh.price))) {
              variant.price = Number(fresh.price);
              if (firstFreshPrice === null) firstFreshPrice = variant.price;
            }
          }
        });
      }
    }

    if (firstFreshPrice !== null) product.price = firstFreshPrice;
    const total = product.variants.reduce(function (sum, variant) {
      return sum + (Number(variant.stock) || 0);
    }, 0);
    product.localQuantity = total;
    product.quantity = total;
    product.inStock = total > 0;
  });
}

// Эти товары есть хотя бы в одном цвете. По ним считаем категории и скрываем
// полностью нулевые позиции, когда включён фильтр «В наличии».
function getProductsWithAnyStock() {
  return products.filter(function (product) {
    return Array.isArray(product.variants) && product.variants.some(function (variant) {
      return Number(variant.stock) > 0;
    });
  });
}

function renderStockStatus() {
  if (typeof stockSnapshot === "undefined" || !stockSnapshot.updatedAt) return;

  const date = new Date(stockSnapshot.updatedAt);
  const formatted = new Intl.DateTimeFormat("ru-RU", {
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Moscow"
  }).format(date);

  stockUpdated.textContent = "Наличие в Волгограде проверено: " + formatted + " (МСК)";
}

function getBadgeClass(badge) {
  if (badge === "Новинка") return "badge--new";
  if (badge === "Акция") return "badge--sale";
  return "badge--hit";
}

// Цена и артикул могут быть как у товара, так и у отдельного цвета. Если у
// варианта своего значения нет, используется общее значение товара.
function getVariantPrice(product, variant) {
  if (variant.price !== undefined && variant.price !== null && variant.price !== "" && Number.isFinite(Number(variant.price))) {
    return Number(variant.price);
  }
  return product.price;
}

function getVariantSku(product, variant) {
  return variant.sku ? String(variant.sku) : String(product.sku);
}

function isVariantInStock(variant) {
  return Number(variant.stock) > 0;
}

function getVariantStockText(variant) {
  return isVariantInStock(variant) ? "В наличии · " + Number(variant.stock) + " шт." : "Нет в наличии";
}

function getVariantStockClass(variant) {
  return "product-stock " + (isVariantInStock(variant) ? "is-in-stock" : "is-out-of-stock");
}

function getVariantBackground(variant) {
  return variant.colorSwatch || variant.colorHex || DEFAULT_COLOR;
}

// Сначала ищем цвет, выбранный в фильтре, а внутри подходящих цветов — первый
// с остатком. Если положительных остатков нет, показываем первый такой цвет:
// на карточке будет честное «Нет в наличии».
function getDefaultVariant(product) {
  let candidates = product.variants;
  if (filterState.color) {
    const matching = candidates.filter(function (variant) {
      return variant.colorName === filterState.color;
    });
    if (matching.length) candidates = matching;
  }
  return candidates.find(isVariantInStock) || candidates[0];
}

function getSelectedVariant(product) {
  const chosenOfferId = selectedVariantOffers.get(product.sku);
  if (chosenOfferId !== undefined) {
    const chosen = product.variants.find(function (variant) {
      return String(variant.offerId) === String(chosenOfferId);
    });
    if (chosen) return chosen;
  }
  return getDefaultVariant(product);
}

// Все кружки — кнопки. Активный выделяется рамкой и галочкой; подсказка и
// aria-label содержат название цвета и его собственный остаток.
function createColorDots(product, activeOfferId) {
  const activeId = String(activeOfferId);
  return product.variants.map(function (variant) {
    const isActive = String(variant.offerId) === activeId;
    const stockNote = isVariantInStock(variant) ? Number(variant.stock) + " шт. в наличии" : "нет в наличии";
    return '<button type="button" class="color-dot' + (isActive ? " is-active" : "") +
      '" style="background: ' + escapeHTML(getVariantBackground(variant)) +
      ';" data-color-sku="' + escapeHTML(product.sku) +
      '" data-color-offer="' + escapeHTML(variant.offerId) +
      '" aria-pressed="' + (isActive ? "true" : "false") +
      '" aria-label="Цвет: ' + escapeHTML(variant.colorName) + ", " + escapeHTML(stockNote) +
      '" title="' + escapeHTML(variant.colorName) + " — " + escapeHTML(stockNote) + '"></button>';
  }).join("");
}

function createOrderControl(product, variant) {
  if (isVariantInStock(variant)) {
    return '<button class="btn-order btn-add-to-cart" type="button" data-add-sku="' + escapeHTML(product.sku) +
      '" data-add-offer="' + escapeHTML(variant.offerId) + '" aria-label="Добавить в корзину: ' +
      escapeHTML(product.name + ", " + variant.colorName) + '">В корзину</button>';
  }
  return '<button class="btn-order btn-order--unavailable" type="button" disabled>Нет в наличии</button>';
}

// Собираем HTML одной карточки. Показываем фото, остаток, артикул и цену
// выбранного цвета, а не общую сумму по всем цветам.
function createProductCard(product) {
  const variant = getSelectedVariant(product);
  const colorDots = createColorDots(product, variant.offerId);
  const placeholderClass = variant.photoMissing ? " is-photo-placeholder" : "";
  const altText = product.name + " — " + variant.colorName + (variant.photoMissing ? " (фото уточняется)" : "");

  return [
    '<article class="product-card" data-sku="' + escapeHTML(product.sku) + '">',
    '  <div class="product-media">',
    '    <button class="product-photo-button" type="button" data-lightbox-sku="' +
      escapeHTML(product.sku) + '" aria-label="Увеличить фото: ' + escapeHTML(altText) + '">',
    '      <img class="' + placeholderClass.trim() + '" src="' + escapeHTML(variant.img) + '" alt="' + escapeHTML(altText) +
      '" width="800" height="640" decoding="async">',
    "    </button>",
    '    <span class="badge ' + getBadgeClass(product.badge) + '">' + escapeHTML(product.badge) + "</span>",
    "  </div>",
    '  <div class="product-body">',
    '    <div class="product-meta">',
    '      <span class="product-sku">Арт. ' + escapeHTML(getVariantSku(product, variant)) + "</span>",
    '      <span class="' + getVariantStockClass(variant) + '">' + escapeHTML(getVariantStockText(variant)) + "</span>",
    "    </div>",
    '    <h3 class="product-title">' + escapeHTML(product.name) + "</h3>",
    '    <p class="product-description" title="' + escapeHTML(product.description) + '">' +
      escapeHTML(product.description) + "</p>",
    '    <ul class="product-specs">',
    "      <li><span>Размер</span><strong>" + escapeHTML(product.size) + "</strong></li>",
    "      <li><span>Материал</span><strong>" + escapeHTML(product.material) + "</strong></li>",
    "      <li><span>Тип</span><strong>" + escapeHTML(product.type) + "</strong></li>",
    "    </ul>",
    '    <div class="product-colors" role="group" aria-label="Цвета товара: ' + escapeHTML(product.name) +
      '"><span class="color-label">Цвет</span>' + colorDots + "</div>",
    '    <div class="product-footer">',
    '      <span class="product-price">' + formatPrice(getVariantPrice(product, variant)) + "</span>",
    "      " + createOrderControl(product, variant),
    "    </div>",
    "  </div>",
    "</article>"
  ].join("\n");
}

// Превращает группу товара в одну из четырёх кнопок-фильтров.
function getProductCategory(product) {
  if (product.theme === "Букеты цветов") return "Букеты";
  if (product.theme === "Ёлки новогодние") return "Ёлки";
  if (product.theme === "Деревья") return "Деревья";
  return "Кашпо";
}

// Артикул сравниваем без регистра, пробелов и знаков: «141.535» и «141535»
// одинаково удобны для поиска. Проверяем основной артикул и артикул каждого цвета.
function normalizeArticle(value) {
  return String(value).toLowerCase().replace(/[^a-zа-яё0-9]/gi, "");
}

function matchesArticleQuery(product, query) {
  const needle = normalizeArticle(query);
  if (!needle) return true;

  const articles = [product.sku];
  product.variants.forEach(function (variant) {
    if (variant.sku) articles.push(variant.sku);
  });

  return articles.some(function (article) {
    return normalizeArticle(article).includes(needle);
  });
}

// Пустое поле не ограничивает. Границы включительные, цены — целые рубли.
function readPriceBound(rawValue) {
  const text = String(rawValue).trim().replace(",", ".");
  if (!text) return null;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

function getPriceBounds() {
  return {
    min: readPriceBound(filterState.priceMin),
    max: readPriceBound(filterState.priceMax)
  };
}

function getFilteredProducts() {
  const priceBounds = getPriceBounds();
  return products.filter(function (product) {
    if (filterState.categories.length > 0 && !filterState.categories.includes(getProductCategory(product))) {
      return false;
    }

    if (!matchesArticleQuery(product, filterState.query)) return false;

    // Сравниваем с ценой, которую покупатель видит в карточке: с учётом
    // выбранного цвета и итоговой скидки. Границы включительные.
    const displayedPrice = Number(getVariantPrice(product, getSelectedVariant(product)));
    if (priceBounds.min !== null && displayedPrice < priceBounds.min) return false;
    if (priceBounds.max !== null && displayedPrice > priceBounds.max) return false;

    if (filterState.color) {
      const matchingColor = product.variants.filter(function (variant) {
        return variant.colorName === filterState.color;
      });
      if (matchingColor.length === 0) return false;

      // При выбранном цвете «В наличии» означает: этот цвет есть в наличии.
      // Товар не пропадает, если у него есть другие цвета с остатком.
      if (filterState.inStockOnly && !matchingColor.some(isVariantInStock)) return false;
    } else if (filterState.inStockOnly) {
      // Без выбранного цвета оставляем товар, если в наличии хотя бы один цвет.
      if (!product.variants.some(isVariantInStock)) return false;
    }

    return true;
  });
}

// Возвращает номера для пагинации. Если страниц много, далёкие заменяются на «…».
function getPaginationItems(totalPages, activePage) {
  const items = [];

  for (let page = 1; page <= totalPages; page++) {
    const isEdge = page === 1 || page === totalPages;
    const isNear = Math.abs(page - activePage) <= 1;

    if (isEdge || isNear) {
      items.push(page);
    } else if (items[items.length - 1] !== "…") {
      items.push("…");
    }
  }

  return items;
}

// Кнопка пагинации. По клику меняется номер страницы и каталог перерисовывается.
function createPageButton(label, targetPage, totalPages, ariaLabel) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "page-btn";
  button.textContent = label;

  if (ariaLabel) button.setAttribute("aria-label", ariaLabel);

  button.addEventListener("click", function () {
    if (targetPage < 1 || targetPage > totalPages || targetPage === currentPage) return;
    currentPage = targetPage;
    renderCatalog(true);
  });

  return button;
}

function renderPagination(totalPages, totalItems) {
  pagination.innerHTML = "";
  if (totalPages === 0 || totalItems === 0) return;

  const previous = createPageButton("‹", currentPage - 1, totalPages, "Предыдущая страница");
  previous.disabled = currentPage === 1;
  pagination.appendChild(previous);

  getPaginationItems(totalPages, currentPage).forEach(function (item) {
    if (item === "…") {
      const dots = document.createElement("span");
      dots.className = "page-dots";
      dots.textContent = "…";
      dots.setAttribute("aria-hidden", "true");
      pagination.appendChild(dots);
      return;
    }

    const button = createPageButton(String(item), item, totalPages, "");
    if (item === currentPage) {
      button.classList.add("is-active");
      button.disabled = true;
      button.setAttribute("aria-current", "page");
    }
    pagination.appendChild(button);
  });

  const next = createPageButton("›", currentPage + 1, totalPages, "Следующая страница");
  next.disabled = currentPage === totalPages;
  pagination.appendChild(next);
}

// Главная функция: получить отфильтрованный список, взять 16 или 32 товара для
// текущей страницы, нарисовать карточки, пагинацию и подпись «показано … из …».
function renderCatalog(scrollToTop) {
  filteredProducts = getFilteredProducts();
  const totalItems = filteredProducts.length;
  const totalPages = Math.ceil(totalItems / pageSize);

  resultsTitle.textContent = filterState.inStockOnly ? "Товары в наличии" : "Товары каталога";

  if (totalItems === 0) {
    productGrid.innerHTML =
      '<div class="empty-state"><h3>Ничего не найдено</h3>' +
      "<p>Попробуйте изменить запрос, цену, цвет или нажмите «Сбросить фильтры».</p></div>";
    resultsMeta.textContent = "Ничего не найдено";
    pagination.innerHTML = "";
    return;
  }

  // Если после смены размера страницы или фильтра номер стал больше, открываем последнюю.
  if (currentPage > totalPages) currentPage = totalPages;

  const start = (currentPage - 1) * pageSize;
  const pageProducts = filteredProducts.slice(start, start + pageSize);

  productGrid.innerHTML = pageProducts.map(createProductCard).join("\n");
  resultsMeta.textContent = "Страница " + currentPage + " из " + totalPages +
    " · показано " + pageProducts.length + " из " + totalItems;

  renderPagination(totalPages, totalItems);

  // После нажатия на номер страницы возвращаем взгляд к началу результатов.
  if (scrollToTop) {
    resultsSection.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

// Обновляем нажатое состояние кнопок категорий.
function updateCategoryButtons() {
  categoryOptions.querySelectorAll("[data-category]").forEach(function (button) {
    const isActive = filterState.categories.includes(button.dataset.category);
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
}

// Кнопка сброса активна, только когда хотя бы один фильтр отличается от начального.
function updateResetButton() {
  const hasChanges = filterState.categories.length > 0 ||
    Boolean(filterState.query.trim()) ||
    Boolean(String(filterState.priceMin).trim()) ||
    Boolean(String(filterState.priceMax).trim()) ||
    Boolean(filterState.color) ||
    filterState.inStockOnly !== DEFAULT_IN_STOCK_ONLY;
  resetButton.disabled = !hasChanges;
}

// Создаём четыре кнопки: Букеты, Ёлки, Деревья, Кашпо. Счётчики, как и раньше,
// показывают число товаров с остатком хотя бы одного цвета.
function renderCategoryFilters() {
  const counts = {};
  CATEGORY_NAMES.forEach(function (name) { counts[name] = 0; });
  getProductsWithAnyStock().forEach(function (product) {
    const category = getProductCategory(product);
    counts[category] = (counts[category] || 0) + 1;
  });

  CATEGORY_NAMES.forEach(function (name) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "category-chip";
    button.dataset.category = name;
    button.setAttribute("aria-pressed", "false");

    const label = document.createElement("span");
    label.textContent = name;
    const count = document.createElement("span");
    count.className = "category-chip__count";
    count.textContent = String(counts[name] || 0);

    button.appendChild(label);
    button.appendChild(count);
    button.addEventListener("click", function () {
      if (filterState.categories.includes(name)) {
        filterState.categories = filterState.categories.filter(function (item) { return item !== name; });
      } else {
        filterState.categories.push(name);
      }
      currentPage = 1;
      updateCategoryButtons();
      updateResetButton();
      renderCatalog(false);
    });
    categoryOptions.appendChild(button);
  });

  updateCategoryButtons();
}

// Список цветов для выпадающего фильтра собираем из реальных вариантов товаров.
function renderColorFilterOptions() {
  const names = [];
  const seen = new Set();
  products.forEach(function (product) {
    product.variants.forEach(function (variant) {
      if (variant.colorName && !seen.has(variant.colorName)) {
        seen.add(variant.colorName);
        names.push(variant.colorName);
      }
    });
  });
  names.sort(function (a, b) { return a.localeCompare(b, "ru"); });

  names.forEach(function (name) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    colorFilterSelect.appendChild(option);
  });
}

// ---------- Lightbox: большое фото и полное описание ----------

function findColorButton(container, sku, offerId) {
  return Array.from(container.querySelectorAll("[data-color-offer]")).find(function (button) {
    return button.getAttribute("data-color-sku") === String(sku) &&
      button.getAttribute("data-color-offer") === String(offerId);
  });
}

// Рисуем Lightbox по выбранному цвету: фото, остаток, активный кружок,
// подпись цвета, артикул, цена и доступность кнопки заказа.
function renderLightbox() {
  const product = filteredProducts[lightboxIndex];
  if (!product) return;

  const variant = getSelectedVariant(product);
  const inStock = isVariantInStock(variant);
  const variantIndex = product.variants.findIndex(function (item) {
    return String(item.offerId) === String(variant.offerId);
  });
  const altText = product.name + " — " + variant.colorName + (variant.photoMissing ? " (фото уточняется)" : "");

  lightboxImage.src = variant.img;
  lightboxImage.alt = altText;
  lightboxImage.classList.toggle("is-photo-placeholder", Boolean(variant.photoMissing));
  lightboxBadge.className = "badge " + getBadgeClass(product.badge);
  lightboxBadge.textContent = product.badge;
  lightboxStock.className = getVariantStockClass(variant);
  lightboxStock.textContent = getVariantStockText(variant);
  lightboxSku.textContent = "Артикул " + getVariantSku(product, variant);
  lightboxTitle.textContent = product.name;
  lightboxPrice.textContent = formatPrice(getVariantPrice(product, variant));
  lightboxDescription.textContent = product.description;
  lightboxSpecs.innerHTML =
    "<li><span>Размер</span><strong>" + escapeHTML(product.size) + "</strong></li>" +
    "<li><span>Материал</span><strong>" + escapeHTML(product.material) + "</strong></li>" +
    "<li><span>Тип</span><strong>" + escapeHTML(product.type) + "</strong></li>";
  lightboxColors.innerHTML = '<span class="color-label">Цвет</span>' + createColorDots(product, variant.offerId);
  lightboxColorCaption.innerHTML = "Цвет: <strong>" + escapeHTML(variant.colorName) + "</strong> · вариант " +
    (variantIndex + 1) + " из " + product.variants.length +
    (variant.photoMissing ? " · фото уточняется" : "");

  // Стрелки теперь листают цвета одного товара; если цвет один — прячем их.
  lightboxNav.hidden = product.variants.length <= 1;

  // Если выбранного цвета нет в наличии, вместо кнопки корзины показываем
  // заблокированную кнопку «Нет в наличии».
  lightboxOrder.hidden = !inStock;
  lightboxOrderUnavailable.hidden = inStock;
  if (inStock) {
    lightboxOrder.setAttribute("data-add-sku", product.sku);
    lightboxOrder.setAttribute("data-add-offer", variant.offerId);
    lightboxOrder.setAttribute("aria-label", "Добавить в корзину: " + product.name + ", " + variant.colorName);
  } else {
    lightboxOrder.removeAttribute("data-add-sku");
    lightboxOrder.removeAttribute("data-add-offer");
  }
}

function openLightbox(sku, trigger) {
  const index = filteredProducts.findIndex(function (product) {
    return product.sku === sku;
  });
  if (index === -1) return;

  lightboxIndex = index;
  lastFocusedElement = trigger || document.activeElement;
  renderLightbox();
  lightbox.hidden = false;
  document.body.classList.add("lightbox-open");
  lightboxClose.focus();
}

function closeLightbox() {
  if (lightbox.hidden) return;
  lightbox.hidden = true;
  document.body.classList.remove("lightbox-open");
  if (lastFocusedElement && document.body.contains(lastFocusedElement)) {
    lastFocusedElement.focus();
  }
}

// Стрелки и клавиши ←/→ переходят к предыдущему/следующему цвету открытого
// товара. Названия цветов могут повторяться, поэтому сравниваем offerId.
function showLightboxColorByOffset(offset) {
  const product = filteredProducts[lightboxIndex];
  if (!product || product.variants.length <= 1) return;

  const current = getSelectedVariant(product);
  const currentIndex = product.variants.findIndex(function (variant) {
    return String(variant.offerId) === String(current.offerId);
  });
  const nextIndex = (currentIndex + offset + product.variants.length) % product.variants.length;
  const nextVariant = product.variants[nextIndex];
  selectedVariantOffers.set(product.sku, String(nextVariant.offerId));
  renderLightbox();
}

// ---------- Корзина: localStorage, количество и лимиты остатка ----------

function getCartKey(sku, offerId) {
  return String(sku) + "::" + String(offerId);
}

function findCatalogVariant(sku, offerId) {
  const product = products.find(function (item) {
    return String(item.sku) === String(sku);
  });
  if (!product) return null;
  const variant = product.variants.find(function (item) {
    return String(item.offerId) === String(offerId);
  });
  return variant ? { product: product, variant: variant } : null;
}

function getVariantStock(variant) {
  return Math.max(0, Math.floor(Number(variant.stock) || 0));
}

function makeCartItem(product, variant, qty) {
  return {
    sku: String(product.sku),
    offerId: String(variant.offerId),
    name: String(product.name),
    colorName: String(variant.colorName),
    colorHex: String(variant.colorHex || DEFAULT_COLOR),
    img: String(variant.img),
    price: Number(getVariantPrice(product, variant)),
    qty: Math.max(1, Math.floor(Number(qty) || 1))
  };
}

function readCartStorage() {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    return [];
  }
}

function saveCart() {
  const stored = cartItems.map(function (item) {
    return {
      sku: item.sku,
      offerId: item.offerId,
      name: item.name,
      colorName: item.colorName,
      colorHex: item.colorHex,
      img: item.img,
      price: item.price,
      qty: item.qty
    };
  });
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(stored));
  } catch (error) {
    // Если браузер запретил localStorage, корзина продолжит работать в памяти до перезагрузки.
  }
}

// Приводим сохранённые позиции к актуальному каталогу: цена, название и фото
// берутся из текущих данных, количество ограничивается остатком цвета.
function normalizeCart(rawItems) {
  const merged = new Map();
  (Array.isArray(rawItems) ? rawItems : []).forEach(function (raw) {
    if (!raw || typeof raw !== "object") return;
    const found = findCatalogVariant(raw.sku, raw.offerId);
    if (!found) return;
    const stock = getVariantStock(found.variant);
    if (stock <= 0) return;
    const key = getCartKey(found.product.sku, found.variant.offerId);
    const requested = Math.min(stock, Math.max(1, Math.floor(Number(raw.qty) || 1)));
    const existing = merged.get(key);
    if (existing) {
      existing.qty = Math.min(stock, existing.qty + requested);
      return;
    }
    merged.set(key, makeCartItem(found.product, found.variant, requested));
  });
  return Array.from(merged.values());
}

function getCartTotals() {
  const totals = cartItems.reduce(function (result, item) {
    const qty = Math.max(0, Number(item.qty) || 0);
    result.qty += qty;
    result.goodsTotal += Number(item.price) * qty;
    return result;
  }, { qty: 0, goodsTotal: 0 });
  // Итоговая сумма в корзине — только стоимость товаров. Доставка оплачивается
  // отдельно, её окончательная стоимость зависит от района и уточняется по телефону.
  totals.total = totals.goodsTotal;
  return totals;
}

function getMinimumOrderMessage(totals) {
  if (cartItems.length === 0 || totals.goodsTotal >= MIN_ORDER_TOTAL) return "";
  const shortage = MIN_ORDER_TOTAL - totals.goodsTotal;
  return "Минимальная сумма заказа — " + MIN_ORDER_TOTAL + " ₽. Добавьте ещё товаров на " + formatPrice(shortage);
}

// Подставляем значение константы в подвал и подпись под кнопкой,
// чтобы при изменении MIN_ORDER_TOTAL текст не расходился с расчётом.
function syncBusinessRulesText() {
  document.querySelectorAll("[data-min-order]").forEach(function (element) {
    element.textContent = String(MIN_ORDER_TOTAL);
  });
}

function showCartToast(message) {
  if (cartToastTimer) window.clearTimeout(cartToastTimer);
  cartToast.textContent = message;
  cartToast.hidden = false;
  cartToastTimer = window.setTimeout(function () {
    cartToast.hidden = true;
    cartToast.textContent = "";
  }, 2800);
}

function setOrderStatus(message, type) {
  orderStatus.textContent = message || "";
  orderStatus.className = "order-status" + (type ? " is-" + type : "");
}

function renderCartCounter() {
  const totalQty = getCartTotals().qty;
  cartCount.textContent = String(totalQty);
  cartCount.classList.toggle("is-empty", totalQty === 0);
  cartOpenButton.setAttribute("aria-label", "Открыть корзину, товаров: " + totalQty);
}

function renderCartItems() {
  cartItemsContainer.innerHTML = cartItems.map(function (item) {
    const found = findCatalogVariant(item.sku, item.offerId);
    const stock = found ? getVariantStock(found.variant) : 0;
    const key = getCartKey(item.sku, item.offerId);
    const lineTotal = Number(item.price) * Number(item.qty);
    const minusDisabled = Number(item.qty) <= 1 ? " disabled" : "";
    const plusDisabled = Number(item.qty) >= stock ? " disabled" : "";
    const placeholder = item.img === "images/color-photo-pending.svg" ? " is-photo-placeholder" : "";
    return [
      '<article class="cart-item" data-cart-key="' + escapeHTML(key) + '">',
      '  <div class="cart-item__media">',
      '    <img class="cart-item__image' + placeholder + '" src="' + escapeHTML(item.img) + '" alt="' +
        escapeHTML(item.name + " — " + item.colorName) + '" width="120" height="96">',
      "  </div>",
      '  <div class="cart-item__info">',
      '    <h3 class="cart-item__name">' + escapeHTML(item.name) + "</h3>",
      '    <p class="cart-item__color"><span class="cart-color-dot" style="background: ' +
        escapeHTML(item.colorHex) + ';"></span>' + escapeHTML(item.colorName) + "</p>",
      '    <p class="cart-item__price">Цена за шт.: <strong>' + formatPrice(item.price) + "</strong></p>",
      '    <p class="cart-item__stock">В наличии ' + stock + " шт.</p>",
      '    <p class="cart-item__line">Сумма: <strong>' + formatPrice(lineTotal) + "</strong></p>",
      "  </div>",
      '  <div class="cart-item__controls">',
      '    <div class="cart-qty" role="group" aria-label="Количество: ' + escapeHTML(item.name + ", " + item.colorName) + '">',
      '      <button class="cart-qty__button" type="button" data-cart-action="minus" aria-label="Уменьшить количество"' +
        minusDisabled + ">−</button>",
      '      <input class="cart-qty__input" type="number" inputmode="numeric" min="1" max="' + stock +
        '" step="1" value="' + Number(item.qty) + '" aria-label="Количество: ' +
        escapeHTML(item.name + ", " + item.colorName) + '">',
      '      <button class="cart-qty__button" type="button" data-cart-action="plus" aria-label="Увеличить количество"' +
        plusDisabled + ">+</button>",
      "    </div>",
      '    <button class="cart-item__remove" type="button" data-cart-action="remove" aria-label="Удалить позицию: ' +
        escapeHTML(item.name + ", " + item.colorName) + '">×</button>',
      "  </div>",
      "</article>"
    ].join("\n");
  }).join("\n");
}

function renderCart() {
  const totals = getCartTotals();
  renderCartCounter();
  const empty = cartItems.length === 0;
  cartGoodsTotal.textContent = formatPrice(totals.goodsTotal);
  cartDelivery.textContent = empty ? "0 ₽" : "уточняется по телефону";
  cartDeliveryNote.hidden = empty;
  cartTotal.textContent = formatPrice(totals.total);
  const minimumMessage = empty ? "" : getMinimumOrderMessage(totals);
  cartMinimum.textContent = minimumMessage;
  cartMinimum.hidden = !minimumMessage;
  cartEmpty.hidden = !empty;
  cartLayout.hidden = empty;
  orderSubmit.disabled = orderSubmitting || empty || totals.goodsTotal < MIN_ORDER_TOTAL;
  if (empty) cartItemsContainer.innerHTML = "";
  else renderCartItems();
}

function loadCartFromStorage() {
  cartItems = normalizeCart(readCartStorage());
  saveCart();
  renderCart();
}

function openCart() {
  lastCartFocusedElement = document.activeElement;
  renderCart();
  cartModal.hidden = false;
  document.body.classList.add("cart-open");
  cartClose.focus();
}

function closeCart() {
  if (cartModal.hidden) return;
  cartModal.hidden = true;
  document.body.classList.remove("cart-open");
  if (lastCartFocusedElement && document.body.contains(lastCartFocusedElement)) {
    lastCartFocusedElement.focus();
  }
}

function addToCart(sku, offerId) {
  const found = findCatalogVariant(sku, offerId);
  if (!found) return;
  const stock = getVariantStock(found.variant);
  if (stock <= 0) {
    showCartToast("Нет в наличии");
    return;
  }
  const key = getCartKey(found.product.sku, found.variant.offerId);
  const existing = cartItems.find(function (item) { return getCartKey(item.sku, item.offerId) === key; });
  if (existing) {
    if (existing.qty >= stock) {
      showCartToast("В наличии " + stock + " шт.");
      renderCart();
      return;
    }
    existing.qty += 1;
    Object.assign(existing, makeCartItem(found.product, found.variant, existing.qty));
  } else {
    cartItems.push(makeCartItem(found.product, found.variant, 1));
  }
  setOrderStatus("", "");
  saveCart();
  renderCart();
  showCartToast("Добавлено в корзину: " + found.variant.colorName);
}

function getCartItemByElement(element) {
  const host = element.closest(".cart-item");
  if (!host) return null;
  const key = host.getAttribute("data-cart-key");
  return cartItems.find(function (item) { return getCartKey(item.sku, item.offerId) === key; }) || null;
}

function setCartItemQty(item, requestedQty) {
  const found = findCatalogVariant(item.sku, item.offerId);
  if (!found) return;
  const stock = getVariantStock(found.variant);
  if (stock <= 0) {
    cartItems = cartItems.filter(function (entry) { return entry !== item; });
    saveCart();
    renderCart();
    return;
  }
  let qty = Math.floor(Number(requestedQty));
  if (!Number.isFinite(qty) || qty < 1) qty = 1;
  if (qty > stock) {
    qty = stock;
    showCartToast("В наличии " + stock + " шт.");
  }
  item.qty = Math.min(stock, qty);
  Object.assign(item, makeCartItem(found.product, found.variant, item.qty));
  setOrderStatus("", "");
  saveCart();
  renderCart();
}

function removeCartItem(item) {
  cartItems = cartItems.filter(function (entry) { return entry !== item; });
  setOrderStatus("", "");
  saveCart();
  renderCart();
  showCartToast("Товар удалён из корзины");
}

function handleCartAction(button) {
  const item = getCartItemByElement(button);
  if (!item) return;
  const action = button.getAttribute("data-cart-action");
  if (action === "remove") {
    removeCartItem(item);
  } else if (action === "minus") {
    if (item.qty > 1) setCartItemQty(item, item.qty - 1);
  } else if (action === "plus") {
    const found = findCatalogVariant(item.sku, item.offerId);
    const stock = found ? getVariantStock(found.variant) : 0;
    if (item.qty < stock) setCartItemQty(item, item.qty + 1);
    else showCartToast("В наличии " + stock + " шт.");
  }
}

// ---------- Форма предварительной заявки и отправка через Formspree ----------

function isFormEndpointConfigured() {
  return /^https:\/\/formspree\.io\/f\/[A-Za-z0-9_-]+$/.test(FORM_ENDPOINT);
}

function clearOrderErrors() {
  orderPhoneError.textContent = "";
  orderAddressError.textContent = "";
  orderConsentError.textContent = "";
  orderPhone.removeAttribute("aria-invalid");
  orderAddress.removeAttribute("aria-invalid");
  orderConsent.removeAttribute("aria-invalid");
  orderPhone.closest(".form-field").classList.remove("has-error");
  orderAddress.closest(".form-field").classList.remove("has-error");
  orderConsent.closest(".form-consent").classList.remove("has-error");
}

function setOrderFieldError(field, errorElement, message) {
  errorElement.textContent = message || "";
  if (message) {
    field.setAttribute("aria-invalid", "true");
    const host = field.closest(".form-field, .form-consent");
    if (host) host.classList.add("has-error");
  } else {
    field.removeAttribute("aria-invalid");
    const host = field.closest(".form-field, .form-consent");
    if (host) host.classList.remove("has-error");
  }
}

function validateOrderForm() {
  clearOrderErrors();
  let firstInvalid = null;
  const digits = orderPhone.value.replace(/\D/g, "");
  if (digits.length < 10) {
    setOrderFieldError(orderPhone, orderPhoneError, "Укажите телефон, содержащий не менее 10 цифр.");
    firstInvalid = orderPhone;
  }
  if (!orderAddress.value.trim()) {
    setOrderFieldError(orderAddress, orderAddressError, "Укажите адрес доставки.");
    if (!firstInvalid) firstInvalid = orderAddress;
  }
  if (!orderConsent.checked) {
    setOrderFieldError(orderConsent, orderConsentError, "Необходимо согласие на обработку персональных данных.");
    if (!firstInvalid) firstInvalid = orderConsent;
  }
  return firstInvalid;
}

function buildOrderText(phone, name, comment, address, totals) {
  const lines = ["Предварительная заявка с сайта Eterna Bloom", "", "Состав предварительной заявки:"];
  cartItems.forEach(function (item, index) {
    lines.push(
      (index + 1) + ". " + item.name,
      "   Артикул: " + item.sku,
      "   Цвет: " + item.colorName,
      "   Количество: " + item.qty + " шт.",
      "   Цена за шт.: " + formatPrice(item.price),
      "   Сумма: " + formatPrice(item.price * item.qty)
    );
  });
  lines.push(
    "",
    "Сумма товаров: " + formatPrice(totals.goodsTotal),
    "Доставка: уточняется по телефону; для дальних районов может быть выше",
    "Итого за товары (без доставки): " + formatPrice(totals.total),
    "Стоимость доставки в итоговую сумму не входит.",
    "Адрес доставки: " + address,
    "Телефон: " + phone,
    "Имя: " + (name || "не указано"),
    "Комментарий: " + (comment || "не указан")
  );
  return lines.join("\n");
}

function buildOrderPayload() {
  const phone = orderPhone.value.trim();
  const name = orderName.value.trim();
  const comment = orderComment.value.trim();
  const address = orderAddress.value.trim();
  const totals = getCartTotals();
  return {
    _subject: "Новая предварительная заявка с сайта Eterna Bloom",
    phone: phone,
    name: name || "Не указано",
    comment: comment || "Не указан",
    address: address,
    goodsTotal: totals.goodsTotal,
    delivery: "уточняется по телефону; для дальних районов может быть выше",
    total: totals.total,
    items: cartItems.map(function (item) {
      return {
        sku: item.sku,
        name: item.name,
        colorName: item.colorName,
        qty: item.qty,
        price: item.price,
        lineTotal: item.price * item.qty
      };
    }),
    order: buildOrderText(phone, name, comment, address, totals),
    _gotcha: orderGotcha ? orderGotcha.value : ""
  };
}

async function submitOrderForm() {
  if (orderSubmitting) return;
  if (cartItems.length === 0) {
    setOrderStatus("Корзина пуста", "error");
    return;
  }
  const totals = getCartTotals();
  if (totals.goodsTotal < MIN_ORDER_TOTAL) {
    setOrderStatus(getMinimumOrderMessage(totals), "error");
    renderCart();
    return;
  }
  const firstInvalid = validateOrderForm();
  if (firstInvalid) {
    setOrderStatus("Проверьте обязательные поля формы.", "error");
    firstInvalid.focus();
    return;
  }
  if (!isFormEndpointConfigured()) {
    setOrderStatus("Форма заявки ещё не подключена. Вставьте адрес формы Formspree в константу FORM_ENDPOINT.", "error");
    return;
  }

  orderSubmitting = true;
  orderSubmit.disabled = true;
  orderSubmit.classList.add("is-sending");
  orderSubmit.textContent = "Отправляем заявку…";
  setOrderStatus("Отправляем заявку…", "pending");
  try {
    const response = await fetch(FORM_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json" },
      body: JSON.stringify(buildOrderPayload())
    });
    let result = null;
    try { result = await response.json(); } catch (error) { result = null; }
    if (!response.ok) {
      const detail = result && Array.isArray(result.errors) ? result.errors.map(function (item) { return item.message; }).join("; ") : "";
      throw new Error(detail || "HTTP " + response.status);
    }
    cartItems = [];
    saveCart();
    orderForm.reset();
    clearOrderErrors();
    renderCart();
    setOrderStatus("Заявка отправлена! Мы свяжемся с вами для подтверждения заказа.", "success");
  } catch (error) {
    setOrderStatus("Не удалось отправить заявку. Проверьте соединение и попробуйте ещё раз или свяжитесь с нами по телефону.", "error");
  } finally {
    orderSubmitting = false;
    orderSubmit.classList.remove("is-sending");
    orderSubmit.textContent = "Заказать";
    renderCart();
  }
}

// «Сбросить фильтры» возвращает категории, поиск, цену, цвет и наличие к
// начальному состоянию и снимает ручной выбор цвета в карточках.
function resetFilters() {
  filterState.categories = [];
  filterState.query = "";
  filterState.priceMin = "";
  filterState.priceMax = "";
  filterState.color = "";
  filterState.inStockOnly = DEFAULT_IN_STOCK_ONLY;
  selectedVariantOffers.clear();
  currentPage = 1;

  searchInput.value = "";
  priceMinInput.value = "";
  priceMaxInput.value = "";
  colorFilterSelect.value = "";
  inStockOnlyInput.checked = DEFAULT_IN_STOCK_ONLY;

  updateCategoryButtons();
  updateResetButton();
  renderCatalog(false);
}

// Меняем цвет в карточке: карточка заново рисуется с фото, остатком, артикулом
// и ценой выбранного варианта. После перерисовки возвращаем фокус на кружок.
function selectCardColor(sku, offerId) {
  const product = products.find(function (item) { return item.sku === sku; });
  if (!product) return;
  selectedVariantOffers.set(product.sku, String(offerId));
  renderCatalog(false);
  const nextButton = findColorButton(productGrid, product.sku, offerId);
  if (nextButton) nextButton.focus({ preventScroll: true });
}

// Выбор цвета в Lightbox не закрывает окно и сразу обновляет его содержимое.
function selectLightboxColor(sku, offerId) {
  selectedVariantOffers.set(sku, String(offerId));
  renderLightbox();
  const nextButton = findColorButton(lightboxColors, sku, offerId);
  if (nextButton) nextButton.focus({ preventScroll: true });
}

// События фильтров, поиска, карточек и Lightbox.
pageSizeSelect.addEventListener("change", function () {
  pageSize = Number(pageSizeSelect.value) || DEFAULT_PAGE_SIZE;
  currentPage = 1;
  renderCatalog(false);
});

searchInput.addEventListener("input", function () {
  filterState.query = searchInput.value;
  currentPage = 1;
  updateResetButton();
  renderCatalog(false);
});

function handlePriceInput() {
  filterState.priceMin = priceMinInput.value;
  filterState.priceMax = priceMaxInput.value;
  currentPage = 1;
  updateResetButton();
  renderCatalog(false);
}

priceMinInput.addEventListener("input", handlePriceInput);
priceMaxInput.addEventListener("input", handlePriceInput);

colorFilterSelect.addEventListener("change", function () {
  filterState.color = colorFilterSelect.value;
  selectedVariantOffers.clear();
  currentPage = 1;
  updateResetButton();
  renderCatalog(false);
});

inStockOnlyInput.addEventListener("change", function () {
  filterState.inStockOnly = inStockOnlyInput.checked;
  selectedVariantOffers.clear();
  currentPage = 1;
  updateResetButton();
  renderCatalog(false);
});

resetButton.addEventListener("click", resetFilters);

productGrid.addEventListener("click", function (event) {
  const colorButton = event.target.closest("[data-color-offer]");
  if (colorButton) {
    selectCardColor(colorButton.getAttribute("data-color-sku"), colorButton.getAttribute("data-color-offer"));
    return;
  }

  const addButton = event.target.closest("[data-add-sku]");
  if (addButton) {
    addToCart(addButton.getAttribute("data-add-sku"), addButton.getAttribute("data-add-offer"));
    return;
  }

  const photoButton = event.target.closest("[data-lightbox-sku]");
  if (photoButton) openLightbox(photoButton.getAttribute("data-lightbox-sku"), photoButton);
});

lightboxColors.addEventListener("click", function (event) {
  const colorButton = event.target.closest("[data-color-offer]");
  if (!colorButton) return;
  selectLightboxColor(colorButton.getAttribute("data-color-sku"), colorButton.getAttribute("data-color-offer"));
});

lightboxClose.addEventListener("click", closeLightbox);
document.querySelector("[data-lightbox-close]").addEventListener("click", closeLightbox);
lightboxPrev.addEventListener("click", function () { showLightboxColorByOffset(-1); });
lightboxNext.addEventListener("click", function () { showLightboxColorByOffset(1); });
lightboxOrder.addEventListener("click", function () {
  if (lightbox.hidden || lightboxOrder.hidden) return;
  const sku = lightboxOrder.getAttribute("data-add-sku");
  const offerId = lightboxOrder.getAttribute("data-add-offer");
  if (sku && offerId) addToCart(sku, offerId);
});

// Открытие, закрытие и изменения в корзине.
cartOpenButton.addEventListener("click", openCart);
cartClose.addEventListener("click", closeCart);
document.querySelector("[data-cart-close]").addEventListener("click", closeCart);
cartClear.addEventListener("click", function () {
  if (cartItems.length === 0) return;
  cartItems = [];
  setOrderStatus("", "");
  saveCart();
  renderCart();
  showCartToast("Корзина очищена");
});
cartItemsContainer.addEventListener("click", function (event) {
  const actionButton = event.target.closest("[data-cart-action]");
  if (actionButton) handleCartAction(actionButton);
});
cartItemsContainer.addEventListener("change", function (event) {
  if (!event.target.classList.contains("cart-qty__input")) return;
  const item = getCartItemByElement(event.target);
  if (item) setCartItemQty(item, event.target.value);
});
orderForm.addEventListener("submit", function (event) {
  event.preventDefault();
  submitOrderForm();
});
orderPhone.addEventListener("input", function () {
  if (orderPhoneError.textContent) setOrderFieldError(orderPhone, orderPhoneError, "");
});
orderAddress.addEventListener("input", function () {
  if (orderAddressError.textContent) setOrderFieldError(orderAddress, orderAddressError, "");
});
orderConsent.addEventListener("change", function () {
  if (orderConsentError.textContent) setOrderFieldError(orderConsent, orderConsentError, "");
});

window.addEventListener("storage", function (event) {
  if (event.key !== CART_STORAGE_KEY) return;
  cartItems = normalizeCart(readCartStorage());
  renderCart();
});

document.addEventListener("keydown", function (event) {
  if (cartModal.hidden) return;
  if (event.key === "Escape") closeCart();
});

document.addEventListener("keydown", function (event) {
  if (lightbox.hidden) return;
  if (event.key === "Escape") {
    closeLightbox();
  } else if (event.key === "ArrowLeft") {
    showLightboxColorByOffset(-1);
  } else if (event.key === "ArrowRight") {
    showLightboxColorByOffset(1);
  }
});

// Запуск каталога после загрузки страницы.
syncBusinessRulesText();
applyStockSnapshot();
loadCartFromStorage();
renderStockStatus();
renderColorFilterOptions();
inStockOnlyInput.checked = filterState.inStockOnly;
renderCategoryFilters();
updateResetButton();
renderCatalog(false);
