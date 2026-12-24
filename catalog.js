"use strict";

// Сколько карточек показывать на одной странице (15 или 30).
const DEFAULT_PAGE_SIZE = 15;
let pageSize = DEFAULT_PAGE_SIZE;

// Ссылки на элементы страницы, с которыми будет работать JavaScript.
const productGrid = document.getElementById("product-grid");
const pagination = document.getElementById("pagination");
const resultsMeta = document.getElementById("results-meta");
const resultsSection = document.querySelector(".results");
const categoryOptions = document.getElementById("category-options");
const resetButton = document.getElementById("reset-filters");
const stockUpdated = document.getElementById("stock-updated");
const pageSizeSelect = document.getElementById("page-size");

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
const lightboxOrder = document.getElementById("lightbox-order");
const lightboxClose = document.getElementById("lightbox-close");
const lightboxPrev = document.getElementById("lightbox-prev");
const lightboxNext = document.getElementById("lightbox-next");
const lightboxNav = document.getElementById("lightbox-nav");

// Номер открытой страницы. При изменении фильтров возвращаем его к первой странице.
let currentPage = 1;

// Список товаров, которые прошли фильтры. Нужен для стрелок в Lightbox.
let filteredProducts = [];
let lightboxIndex = -1;
let lastFocusedElement = null;
let selectedCategories = [];

// Четыре простые категории каталога. Сопоставление идёт по группе товара (theme).
const CATEGORY_NAMES = ["Букеты", "Ёлки", "Деревья", "Кашпо"];

// Для каждого названия цвета — его код. По этим кодам рисуются цветные кружки.
const COLOR_STYLES = {
  "Темно-фиолетовый": "#5b3a8c",
  "без расцветки": "#d7d7d7",
  "бело-желтый": "#fff1a8",
  "бело-зелёный": "#cfe3c4",
  "бело-лимонный": "#f4f4b4",
  "бело-малиновый": "#f1bdd3",
  "бело-розовый": "#ffb6c1",
  "бело-синий": "#d7e2f6",
  "бело-сиреневый": "#d9c0e8",
  "бело-фиолетовый": "#e3d4f2",
  "белый": "#f0f3f6",
  "белый комбинированный": "#f1ece8",
  "белый с зеленой серединой": "#eff4e9",
  "белый с кантом": "#f3e9e0",
  "белый с малиновым кантом": "#f5d2df",
  "бордо": "#7b1f32",
  "бордовый": "#990000",
  "голубая ель": "#008080",
  "голубой": "#6699ff",
  "голубой комбинированный": "#6aaed6",
  "желто-белый": "#fff2b8",
  "желто-оранжевый": "#ffc45c",
  "желтый": "#ffcc00",
  "желтый комби": "#f6a34c",
  "желтый комбинированный": "#ffd43b",
  "желтый с кантом": "#ffcc00",
  "заснеженная": "#e9f2ef",
  "зелено-желтый": "#c4d86e",
  "зеленый": "#008000",
  "зеленый комбинированный": "#546636",
  "золото": "linear-gradient(135deg,#f8e6a6,#d4aa4f,#8e6d2e)",
  "как на фото": "conic-gradient(#cb6d75,#e7bd6c,#95b996,#99a7ce,#cb6d75)",
  "красно-белый": "#f4c2bb",
  "красно-желтый": "#fb824e",
  "красно-черный": "linear-gradient(135deg,#b52e2e,#1f1515)",
  "красный": "#cc3333",
  "красный комби": "#cc3333",
  "красный с черным кантом": "#cc3333",
  "кремовый": "#f6e8c9",
  "кремовый комби": "#f3e1c0",
  "лимонный": "#ccff66",
  "лимонный комбинированный": "#ccff66",
  "лососевый": "#f39b8a",
  "малиновый": "#cc3366",
  "малиновый комби": "#cc3366",
  "микс": "conic-gradient(#e7657a, #f5b759, #82b985, #b983d1, #e7657a)",
  "нежно-голубой": "#a7d3f3",
  "нежно-малиновый": "#e6809a",
  "нежно-розовый": "#f8c8d6",
  "нежно-сиреневый": "#d1bce2",
  "нежно-фиолетовый": "#c5b0e2",
  "оранжево-желтый": "#ffb238",
  "оранжевый": "#ff9933",
  "оранжевый комби": "#ff9933",
  "осенний": "#e0d9ad",
  "патина": "#bdc392",
  "персиковый": "#ff9999",
  "персиковый комби": "#ff9999",
  "пудровый": "#d9b4a6",
  "розово-сиреневый": "#d6a0cf",
  "розовый": "#ff99cc",
  "розовый комбинированный": "#ff99cc",
  "розовый с кантом": "#ff99cc",
  "свекольный": "#8d2b4a",
  "светло-желтый": "#ffe680",
  "светло-зеленый": "#b7d9a8",
  "светло-лимонный": "#e7ee86",
  "серебро": "linear-gradient(135deg,#f8f8f6,#b9bcc2,#868991)",
  "синий": "#3366cc",
  "синий комбинированный": "#3366cc",
  "сиренево-белый": "#e7d9ef",
  "сиренево-персиковый": "#f0c6c5",
  "сиреневый": "#993399",
  "сиреневый комби": "#b08fcf",
  "сиреневый с кантом": "#993399",
  "темно-желтый": "#c59a18",
  "темно-зеленый": "#485239",
  "темно-красный": "#8c1e22",
  "темно-малиновый": "#9c244d",
  "темно-розовый": "#b14d6d",
  "темно-синий": "#203c87",
  "темно-сиреневый": "#6b4b88",
  "тонированный": "#cdb9a9",
  "фиолетовый": "#6666cc",
  "фиолетовый комби": "#6666cc",
  "фиолетовый с кантом": "#6666cc",
  "фуксия": "#cc5882",
  "фуксия с кантом": "#cc5882",
  "чернильный": "#86756f",
  "черный": "#111111",
  "ярко-желтый": "#ffd900",
  "ярко-лимонный": "#e7f255",
  "ярко-розовый": "#ff6666",
};

// Если в данных встретится цвет, которого нет в списке выше.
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

// Берём свежие остатки из stock.js и заменяем ими количество из products.js.
// Если остаток стал нулевым, товар остаётся в массиве, но каталог его больше не показывает.
function applyStockSnapshot() {
  if (typeof stockSnapshot === "undefined") return;

  products.forEach(function (product) {
    if (Object.prototype.hasOwnProperty.call(stockSnapshot.items, product.sku)) {
      const localStock = Number(stockSnapshot.items[product.sku]) || 0;
      product.localQuantity = localStock;
      product.quantity = localStock;
      product.inStock = localStock > 0;
    }
  });
}

// В каталог попадают только товары, которые сейчас есть в Волгограде.
function getAvailableProducts() {
  return products.filter(function (product) {
    return product.inStock && product.localQuantity > 0;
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

function getColorStyle(color) {
  return COLOR_STYLES[color] || DEFAULT_COLOR;
}

function getBadgeClass(badge) {
  if (badge === "Новинка") return "badge--new";
  if (badge === "Акция") return "badge--sale";
  return "badge--hit";
}

function getOrderLink(product) {
  // Кнопка «Заказать» ведёт к телефону и почте в подвале страницы.
  return "#contacts";
}

function createColorDots(product) {
  return product.colors.map(function (color) {
    return '<span class="color-dot" style="background: ' + getColorStyle(color) +
      ';" title="' + escapeHTML(color) + '"></span>';
  }).join("");
}

// Собираем HTML одной карточки по данным одного объекта из products.js.
function createProductCard(product) {
  const colorDots = createColorDots(product);
  const orderLink = getOrderLink(product);
  const stockText = "В наличии · " + product.localQuantity + " шт.";

  return [
    '<article class="product-card">',
    '  <div class="product-media">',
    '    <button class="product-photo-button" type="button" data-lightbox-sku="' +
      escapeHTML(product.sku) + '" aria-label="Увеличить фото: ' + escapeHTML(product.name) + '">',
    '      <img src="' + product.image + '" alt="' + escapeHTML(product.name) +
      '" width="800" height="640" decoding="async">',
    "    </button>",
    '    <span class="badge ' + getBadgeClass(product.badge) + '">' + escapeHTML(product.badge) + "</span>",
    "  </div>",
    '  <div class="product-body">',
    '    <div class="product-meta">',
    '      <span class="product-sku">Арт. ' + escapeHTML(product.sku) + "</span>",
    '      <span class="product-stock is-in-stock">' + stockText + "</span>",
    "    </div>",
    '    <h3 class="product-title">' + escapeHTML(product.name) + "</h3>",
    '    <p class="product-description" title="' + escapeHTML(product.description) + '">' +
      escapeHTML(product.description) + "</p>",
    '    <ul class="product-specs">',
    "      <li><span>Размер</span><strong>" + escapeHTML(product.size) + "</strong></li>",
    "      <li><span>Материал</span><strong>" + escapeHTML(product.material) + "</strong></li>",
    "      <li><span>Тип</span><strong>" + escapeHTML(product.type) + "</strong></li>",
    "    </ul>",
    '    <div class="product-colors" aria-label="Цвета: ' + escapeHTML(product.colors.join(", ")) +
      '"><span class="color-label">Цвет</span>' + colorDots + "</div>",
    '    <div class="product-footer">',
    '      <span class="product-price">' + formatPrice(product.price) + "</span>",
    '      <a class="btn-order" href="' + orderLink + '">Заказать</a>',
    "    </div>",
    "  </div>",
    "</article>"
  ].join("\n");
}

// Превращает группу товара в одну из трёх кнопок-фильтров.
function getProductCategory(product) {
  if (product.theme === "Букеты цветов") return "Букеты";
  if (product.theme === "Ёлки новогодние") return "Ёлки";
  if (product.theme === "Деревья") return "Деревья";
  return "Кашпо";
}

// Если категории не выбраны — показываем весь каталог.
function getFilteredProducts() {
  const available = getAvailableProducts();
  if (selectedCategories.length === 0) return available;
  return available.filter(function (product) {
    return selectedCategories.includes(getProductCategory(product));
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

// Главная функция: получить отфильтрованный список, взять 15 или 30 товаров для
// текущей страницы, нарисовать карточки, пагинацию и подпись «показано … из …».
function renderCatalog(scrollToTop) {
  filteredProducts = getFilteredProducts();
  const totalItems = filteredProducts.length;
  const totalPages = Math.ceil(totalItems / pageSize);

  if (totalItems === 0) {
    productGrid.innerHTML =
      '<div class="empty-state"><h3>Ничего не найдено</h3>' +
      "<p>Попробуйте выбрать другую категорию или нажмите «Показать все».</p></div>";
    resultsMeta.textContent = "Ничего не найдено";
    pagination.innerHTML = "";
    return;
  }

  // Если после смены размера страницы номер стал больше, чем нужно, открываем последнюю.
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

// Обновляем нажатое состояние трёх кнопок-фильтров.
function updateCategoryButtons() {
  categoryOptions.querySelectorAll("[data-category]").forEach(function (button) {
    const isActive = selectedCategories.includes(button.dataset.category);
    button.classList.toggle("is-active", isActive);
    button.setAttribute("aria-pressed", isActive ? "true" : "false");
  });
  resetButton.disabled = selectedCategories.length === 0;
}

// Создаём четыре простые кнопки: Букеты, Ёлки, Деревья, Кашпо.
function renderCategoryFilters() {
  const counts = {};
  CATEGORY_NAMES.forEach(function (name) { counts[name] = 0; });
  getAvailableProducts().forEach(function (product) {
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
      if (selectedCategories.includes(name)) {
        selectedCategories = selectedCategories.filter(function (item) { return item !== name; });
      } else {
        selectedCategories.push(name);
      }
      currentPage = 1;
      updateCategoryButtons();
      renderCatalog(false);
    });
    categoryOptions.appendChild(button);
  });

  updateCategoryButtons();
}

// ---------- Lightbox: большое фото и полное описание ----------

function renderLightbox() {
  const product = filteredProducts[lightboxIndex];
  if (!product) return;

  lightboxImage.src = product.image;
  lightboxImage.alt = product.name;
  lightboxBadge.className = "badge " + getBadgeClass(product.badge);
  lightboxBadge.textContent = product.badge;
  lightboxStock.textContent = "В наличии · " + product.localQuantity + " шт.";
  lightboxSku.textContent = "Артикул " + product.sku;
  lightboxTitle.textContent = product.name;
  lightboxPrice.textContent = formatPrice(product.price);
  lightboxDescription.textContent = product.description;
  lightboxSpecs.innerHTML =
    "<li><span>Размер</span><strong>" + escapeHTML(product.size) + "</strong></li>" +
    "<li><span>Материал</span><strong>" + escapeHTML(product.material) + "</strong></li>" +
    "<li><span>Тип</span><strong>" + escapeHTML(product.type) + "</strong></li>";
  lightboxColors.innerHTML = '<span class="color-label">Цвет</span>' + createColorDots(product);
  lightboxOrder.setAttribute("href", getOrderLink(product));
  lightboxNav.hidden = filteredProducts.length <= 1;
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

function showLightboxByOffset(offset) {
  if (filteredProducts.length === 0) return;
  lightboxIndex = (lightboxIndex + offset + filteredProducts.length) % filteredProducts.length;
  renderLightbox();
}

// «Показать все» снимает выбранные категории.
function resetFilters() {
  selectedCategories = [];
  currentPage = 1;
  updateCategoryButtons();
  renderCatalog(false);
}

// События пагинации и Lightbox. Кнопки категорий получают обработчики при создании.
pageSizeSelect.addEventListener("change", function () {
  pageSize = Number(pageSizeSelect.value) || DEFAULT_PAGE_SIZE;
  currentPage = 1;
  renderCatalog(false);
});
resetButton.addEventListener("click", resetFilters);

productGrid.addEventListener("click", function (event) {
  const button = event.target.closest("[data-lightbox-sku]");
  if (!button) return;
  openLightbox(button.getAttribute("data-lightbox-sku"), button);
});
lightboxClose.addEventListener("click", closeLightbox);
document.querySelector("[data-lightbox-close]").addEventListener("click", closeLightbox);
lightboxPrev.addEventListener("click", function () { showLightboxByOffset(-1); });
lightboxNext.addEventListener("click", function () { showLightboxByOffset(1); });
lightboxOrder.addEventListener("click", function () {
  if (!lightbox.hidden) closeLightbox();
});
document.addEventListener("keydown", function (event) {
  if (lightbox.hidden) return;
  if (event.key === "Escape") {
    closeLightbox();
  } else if (event.key === "ArrowLeft") {
    showLightboxByOffset(-1);
  } else if (event.key === "ArrowRight") {
    showLightboxByOffset(1);
  }
});

// Запуск каталога после загрузки страницы.
applyStockSnapshot();
renderStockStatus();
renderCategoryFilters();
renderCatalog(false);
