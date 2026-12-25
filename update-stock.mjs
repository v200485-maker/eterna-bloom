// Обновление остатков и итоговых цен Rosa Santana (Волгоград) по каждому цветовому варианту.
// Запуск: node update-stock.mjs
//
// Скрипт читает products.js, открывает карточку каждого товара, разбирает вкладку
// «Палитра» и записывает в stock.js отдельный остаток каждого offerId, а также
// итоговую цену по правилу: basePrice > 1100 → basePrice × 0,75, округление до 10 ₽.
// Скидка всегда считается от basePrice из products.js, поэтому не суммируется
// повторно. Цена, артикул и количество в products.js этот скрипт не переписывает:
// витрина при открытии берёт свежие stock и price из stock.js.

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const folder = path.dirname(fileURLToPath(import.meta.url));
const productsFile = path.join(folder, "products.js");
const stockFile = path.join(folder, "stock.js");
const BASE = "https://volgograd.rosasantana.com";
const CONCURRENCY = 6;

// Единое правило цены витрины. basePrice — цена ДО скидки (уже с наценкой ×2),
// price — итоговая цена для покупателя. Скидка считается только от basePrice,
// поэтому повторный запуск не может применить 25% второй раз.
export const PRICE_POLICY = Object.freeze({
  threshold: 1100,
  multiplier: 0.75,
  rounding: 10,
  discountPercent: 25
});

export function getFinalPrice(basePrice) {
  const base = Number(basePrice);
  if (!Number.isFinite(base) || base < 0) throw new Error("Некорректная базовая цена: " + basePrice);
  if (base <= PRICE_POLICY.threshold) return base;
  return Math.round((base * PRICE_POLICY.multiplier) / PRICE_POLICY.rounding) * PRICE_POLICY.rounding;
}

function getProductPriceInfo(product) {
  const base = Number(product.basePrice);
  if (!Number.isFinite(base) || base < 0) {
    throw new Error("У товара " + product.sku + " нет basePrice. Он нужен, чтобы не применить скидку повторно.");
  }
  return { basePrice: base, price: getFinalPrice(base) };
}

function getVariantPriceInfo(product, variant) {
  const productInfo = getProductPriceInfo(product);
  if (variant.price === undefined && variant.basePrice === undefined) return productInfo;
  const base = Number(variant.basePrice);
  if (!Number.isFinite(base) || base < 0) {
    throw new Error("У цвета " + variant.offerId + " товара " + product.sku + " нет basePrice для собственной цены.");
  }
  return { basePrice: base, price: getFinalPrice(base) };
}

export function checkPricePolicy(products) {
  const warnings = [];
  for (const product of products) {
    const info = getProductPriceInfo(product);
    if (Number(product.price) !== info.price) {
      warnings.push(String(product.sku) + ": в products.js price=" + product.price + ", по правилу должно быть " + info.price + "; в stock.js записана итоговая цена " + info.price);
    }
    for (const variant of product.variants || []) {
      const variantInfo = getVariantPriceInfo(product, variant);
      if ((variant.price !== undefined || variant.basePrice !== undefined) && Number(variant.price) !== variantInfo.price) {
        warnings.push(String(product.sku) + "/" + variant.offerId + ": цена цвета в products.js не совпадает с правилом; в stock.js записана итоговая " + variantInfo.price);
      }
    }
  }
  return warnings;
}

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function decodeEntities(text) {
  return text
    .replace(/&nbsp;/gi, " ")
    .replace(/&quot;/gi, '"')
    .replace(/&#039;|&apos;/gi, "'")
    .replace(/&laquo;/gi, "«")
    .replace(/&raquo;/gi, "»")
    .replace(/&mdash;/gi, "—")
    .replace(/&ndash;/gi, "–")
    .replace(/&amp;/gi, "&")
    .replace(/&#(\d+);/g, function (_, code) { return String.fromCodePoint(Number(code)); })
    .replace(/&#x([0-9a-f]+);/gi, function (_, code) { return String.fromCodePoint(parseInt(code, 16)); });
}

function textOnly(html) {
  return decodeEntities(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
}

// rgb(204 51 51), rgb(204, 51, 51) и #cc3333 приводим к одному виду.
export function normalizeHex(color) {
  const value = String(color || "").trim();
  const rgb = value.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+[\d.]+)?\s*\)$/i);
  if (rgb) {
    return "#" + [rgb[1], rgb[2], rgb[3]]
      .map(function (channel) { return Number(channel).toString(16).padStart(2, "0"); })
      .join("");
  }
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(value)) {
    return "#" + value.slice(1).split("").map(function (c) { return c + c; }).join("").toLowerCase();
  }
  return null;
}

// Разбирает ТОЛЬКО первую (основную) вкладку палитры. На странице бывают её
// мобильные/дополнительные копии, поэтому сначала ограничиваем участок до
// блока «Похожие», а затем идём по карточкам цветов.
export function parseColorVariants(html) {
  const start = html.search(/id=["']palette_\d+["']/);
  if (start === -1) return [];

  const afterStart = start + 10;
  const next = html.slice(afterStart).search(/id=["'](?:similar|companions)_\d+["']/);
  const end = next === -1 ? html.length : afterStart + next;
  const palette = html.slice(start, end);
  const starts = Array.from(palette.matchAll(/id=["']colors_preview_(\d+)["']/g), function (match) {
    return { index: match.index, offerId: match[1] };
  });
  const variants = [];

  for (let i = 0; i < starts.length; i++) {
    const card = palette.slice(starts[i].index, i + 1 < starts.length ? starts[i + 1].index : palette.length);
    const openTag = card.slice(0, card.indexOf(">") + 1);
    const current = openTag.match(/data-stock-current=["'](\d+)["']/);
    const swatch = card.match(/<div[^>]*class=["'][^"']*tab-colors-swatch[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const swatchHtml = swatch ? swatch[1] : "";
    const rawColor = (swatchHtml.match(/background-color\s*:\s*([^;"']*)/i) || [])[1] || "";

    // Запасной вариант чтения остатка: скрытое поле stock_main внутри той же
    // карточки цвета. data-stock-current и stock_main на сайте совпадают.
    const mainTag = (card.match(/<input[^>]*class=["'][^"']*\bstock_main\b[^"']*["'][^>]*>/i) || [])[0];
    const mainValue = mainTag ? (mainTag.match(/value=["'](\d+)["']/i) || [])[1] : undefined;
    const stock = current ? Number(current[1]) : (mainValue === undefined ? null : Number(mainValue));

    variants.push({
      offerId: starts[i].offerId,
      colorName: swatch ? textOnly(swatchHtml) : "",
      colorHex: normalizeHex(rawColor),
      stock: stock === null || !Number.isFinite(stock) ? null : stock
    });
  }

  return variants;
}

// Совместимость со scan-new.mjs: там остаток нового товара показывается одной
// справочной суммой по всем цветам. Для витрины используем только остатки по цветам.
export function parseLocalStock(html) {
  return parseColorVariants(html).reduce(function (sum, variant) {
    return sum + (Number.isFinite(variant.stock) ? variant.stock : 0);
  }, 0);
}

function loadProducts(source) {
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(String(source).replace(/^\uFEFF/, "") + "\nthis.result = products;", sandbox);
  if (!Array.isArray(sandbox.result)) throw new Error("В products.js не найден массив products");
  return sandbox.result;
}

async function fetchHtml(url) {
  let lastError = null;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { "User-Agent": "EternaBloom-stock-updater/2.0 (GitHub Actions)", "Accept": "text/html" },
        redirect: "follow",
        signal: AbortSignal.timeout(45000)
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < 4) await sleep(1500 * attempt + Math.floor(Math.random() * 400));
    }
  }
  throw lastError;
}

async function fetchSourceStocks(products, progress) {
  const result = new Map();
  const failures = [];
  let cursor = 0;
  let finished = 0;

  async function worker() {
    while (true) {
      const index = cursor++;
      if (index >= products.length) return;
      const product = products[index];
      try {
        if (!product.sourceUrl) throw new Error("нет sourceUrl");
        const html = await fetchHtml(product.sourceUrl);
        const variants = parseColorVariants(html);
        if (!variants.length) throw new Error("не найдена палитра цветов");
        if (variants.some(function (variant) { return variant.stock === null; })) {
          throw new Error("не удалось прочитать остаток одного из цветов");
        }
        result.set(String(product.sku), variants);
      } catch (error) {
        failures.push(String(product.sku) + ": " + (error && error.message ? error.message : error));
      }
      finished++;
      if (typeof progress === "function") progress(finished, products.length);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  if (failures.length) {
    throw new Error("Не удалось получить данные Rosa Santana:\n" + failures.join("\n"));
  }
  return result;
}

// Собирает снимок из свежих данных источника. Связь «товар → цвет» идёт по
// offerId, а не по названию: на сайте встречаются два цвета с одинаковым названием.
export function buildStockSnapshot(products, sourceStocks, updatedAt) {
  const items = {};
  const warnings = [];
  let inStockCount = 0;

  for (const product of products) {
    const sku = String(product.sku);
    const sourceVariants = sourceStocks.get(sku) || [];
    const sourceByOffer = new Map(sourceVariants.map(function (variant) { return [String(variant.offerId), variant]; }));
    const productVariants = Array.isArray(product.variants) ? product.variants : [];
    const productPriceInfo = getProductPriceInfo(product);

    if (!productVariants.length) throw new Error("У товара " + sku + " нет массива variants");
    if (!sourceVariants.length) throw new Error("Для товара " + sku + " нет данных палитры");
    if (Number(product.price) !== productPriceInfo.price) {
      warnings.push(sku + ": цена в products.js не совпадает с правилом; в stock.js записана итоговая цена " + productPriceInfo.price);
    }

    const entries = [];
    const knownOffers = new Set();
    for (const variant of productVariants) {
      const offerId = String(variant.offerId);
      if (!offerId) throw new Error("У одного из вариантов товара " + sku + " нет offerId");
      if (knownOffers.has(offerId)) throw new Error("Повторяется offerId " + offerId + " у товара " + sku);
      knownOffers.add(offerId);
      const fresh = sourceByOffer.get(offerId);
      const variantPriceInfo = getVariantPriceInfo(product, variant);
      if ((variant.price !== undefined || variant.basePrice !== undefined) && Number(variant.price) !== variantPriceInfo.price) {
        warnings.push(sku + "/" + offerId + ": цена цвета в products.js не совпадает с правилом; в stock.js записана итоговая " + variantPriceInfo.price);
      }
      if (!fresh) {
        // Цвета больше нет в палитре источника — показываем нулевой остаток,
        // чтобы старые данные не висели как доступные к заказу.
        warnings.push(sku + ": цвет " + variant.colorName + " (" + offerId + ") исчез с Rosa Santana — остаток 0");
        entries.push({ offerId: offerId, colorName: variant.colorName || "", stock: 0, price: variantPriceInfo.price });
      } else {
        entries.push({ offerId: offerId, colorName: fresh.colorName || variant.colorName || "", stock: fresh.stock, price: variantPriceInfo.price });
      }
    }

    for (const fresh of sourceVariants) {
      if (!knownOffers.has(String(fresh.offerId))) {
        warnings.push(sku + ": на Rosa Santana появился новый цвет " + (fresh.colorName || "без названия") + " (" + fresh.offerId + ") — добавьте его в products.js");
        entries.push({ offerId: String(fresh.offerId), colorName: fresh.colorName || "", stock: fresh.stock, price: productPriceInfo.price });
      }
    }

    items[sku] = entries;
    if (entries.some(function (entry) { return entry.stock > 0; })) inStockCount++;
  }

  return {
    snapshot: {
      updatedAt: updatedAt,
      source: BASE,
      totalTracked: products.length,
      inStockCount: inStockCount,
      items: items
    },
    warnings: warnings
  };
}

// Текст stock.js. Каждый товар — массив цветов: у каждого свой stock и
// итоговая цена price по правилу скидки (она не зависит от повторных запусков).
export function renderStockFile(snapshot) {
  const lines = [
    "// Снимок наличия и итоговых цен в Волгограде по цветовым вариантам. Этот файл обновляет update-stock.mjs.",
    "// catalog.js читает stockSnapshot.items[sku] и подставляет варианту с тем же offerId свежие stock и price.",
    "// Общего числа на товар здесь нет: остаток хранится отдельно для каждого цвета.",
    "// price уже окончательная: для basePrice > 1100 применена скидка 25% с округлением до 10 ₽.",
    "const stockSnapshot = {",
    "  updatedAt: " + JSON.stringify(snapshot.updatedAt) + ",",
    "  source: " + JSON.stringify(snapshot.source) + ",",
    "  totalTracked: " + Number(snapshot.totalTracked) + ",",
    "  inStockCount: " + Number(snapshot.inStockCount) + ",",
    "  items: {"
  ];

  for (const [sku, entries] of Object.entries(snapshot.items)) {
    lines.push("    " + JSON.stringify(sku) + ": [");
    for (const entry of entries) {
      lines.push("      { offerId: " + JSON.stringify(String(entry.offerId)) +
        ", colorName: " + JSON.stringify(String(entry.colorName)) +
        ", stock: " + Number(entry.stock) +
        ", price: " + Number(entry.price) + " },");
    }
    lines.push("    ],");
  }

  lines.push("  }", "};", "", "");
  return lines.join("\n");
}

async function main() {
  const products = loadProducts(fs.readFileSync(productsFile, "utf8"));
  if (products.some(function (product) { return !Array.isArray(product.variants); })) {
    throw new Error("products.js ещё не переведён на структуру variants");
  }
  // Ранняя проверка: не тратим время на 619 запросов, если у товара не хватает
  // basePrice для безопасного расчёта итоговой цены.
  checkPricePolicy(products);

  const started = Date.now();
  console.log("Обновляю остатки Rosa Santana: товаров " + products.length + ", по каждому цвету отдельно.");
  const sourceStocks = await fetchSourceStocks(products, function (done, total) {
    if (done % 50 === 0 || done === total) {
      console.log("Проверено " + done + " из " + total + ", прошло " + Math.round((Date.now() - started) / 1000) + " с");
    }
  });

  const now = new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
  const built = buildStockSnapshot(products, sourceStocks, now);
  for (const warning of built.warnings) console.warn("ВНИМАНИЕ: " + warning);
  fs.writeFileSync(stockFile, renderStockFile(built.snapshot), "utf8");

  let colorCount = 0;
  let positiveCount = 0;
  for (const entries of Object.values(built.snapshot.items)) {
    for (const entry of entries) {
      colorCount++;
      if (entry.stock > 0) positiveCount++;
    }
  }
  console.log("Готово: " + products.length + " товаров, " + colorCount + " цветов, " +
    positiveCount + " цветов с остатком. Остатки и итоговые цены записаны в stock.js (" + now + ").");
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch(function (error) {
    console.error("Ошибка обновления остатков:", error && error.message ? error.message : error);
    process.exitCode = 1;
  });
}
