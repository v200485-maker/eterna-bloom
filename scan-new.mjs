// Поиск новых SKU в разделах Rosa Santana, соответствующих фильтрам каталога.
// Скрипт только составляет отчёт new-skus.md. products.js он не изменяет:
// новые товары добавляются вручную после проверки.
//
// Запуск: node scan-new.mjs

import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { parseLocalStock, getFinalPrice } from "./update-stock.mjs";

const folder = path.dirname(fileURLToPath(import.meta.url));
const productsFile = path.join(folder, "products.js");
const reportFile = path.join(folder, "new-skus.md");
const BASE = "https://volgograd.rosasantana.com";

const CATEGORIES = [
  {
    name: "Букеты",
    path: "/catalog/iskusstvennye-tsvety/cvety/bukety/"
  },
  {
    name: "Ёлки",
    path: "/catalog/novyy-god/elki-novogodnie/"
  },
  {
    name: "Деревья",
    path: "/catalog/iskusstvennye-tsvety/derevya_i_kusty/derevya/"
  },
  {
    name: "Кашпо",
    path: "/catalog/iskusstvennye-tsvety/kompozitsii/zelen_v_kashpo_i_yashchikakh/"
  }
];

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function loadKnownSkus() {
  const source = fs.readFileSync(productsFile, "utf8");
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(source + "\nthis.result = products.map(function (p) { return p.sku; });", sandbox);
  return new Set(sandbox.result);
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

function absoluteUrl(href) {
  return new URL(href, BASE + "/").href;
}

async function fetchHtml(url) {
  let lastError = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetch(url, {
        headers: {
          "User-Agent": "EternaBloom-catalog-scanner/1.0 (GitHub Actions)",
          "Accept": "text/html"
        },
        signal: AbortSignal.timeout(45000)
      });
      if (!response.ok) throw new Error("HTTP " + response.status);
      return await response.text();
    } catch (error) {
      lastError = error;
      if (attempt < 3) await sleep(1500 * attempt);
    }
  }
  throw new Error("Не удалось загрузить " + url + ": " + (lastError ? lastError.message : "ошибка"));
}

function parseListingPage(html, categoryName) {
  const cards = [];
  const articles = html.matchAll(/<article\b[^>]*class="[^"]*\bproduct-card\b[^"]*"[^>]*>([\s\S]*?)<\/article>/gi);

  for (const articleMatch of articles) {
    const card = articleMatch[1];
    const anchor = card.match(/<a\b[^>]*class="[^"]*\bpcard-name\b[^"]*"[^>]*>([\s\S]*?)<\/a>/i);
    if (!anchor) continue;

    const tag = anchor[0].slice(0, anchor[0].indexOf(">"));
    const hrefMatch = tag.match(/\bhref="([^"]+)"/i);
    if (!hrefMatch) continue;

    const fullText = textOnly(anchor[1]);
    const spanMatch = anchor[1].match(/<span[^>]*>([\s\S]*?)<\/span>/i);
    const sku = spanMatch ? textOnly(spanMatch[1]) : (fullText.match(/^(\S+)/) || [])[1];
    if (!sku) continue;
    let name = fullText;
    if (name.startsWith(sku)) name = name.slice(sku.length).trim();

    const priceMatch = card.match(/data-base-price="([\d.]+)"/i);
    const basePrice = priceMatch ? Number(priceMatch[1]) : NaN;
    if (!Number.isFinite(basePrice)) continue;

    const localBlock = card.match(/<li\b[^>]*class="[^"]*\bh_stock\b[^"]*"[^>]*>([\s\S]*?)<\/li>/i);
    const localText = localBlock ? textOnly(localBlock[1]) : "";
    const localMatch = localText.match(/(\d+)\s*шт/i);
    const localStock = localMatch ? Number(localMatch[1]) : 0;
    if (localStock <= 0) continue;

    const imageStyle = card.match(/product-item-image-slide\s+item\s+active[^>]*style="background-image:\s*url\(['"]?([^'")]+)/i)
      || card.match(/style="background-image:\s*url\(['"]?([^'")]+)/i);
    let image = imageStyle ? imageStyle[1] : "";
    if (image.startsWith("/")) image = BASE + image;

    cards.push({
      sku: sku.trim(),
      name: name.trim(),
      basePrice: basePrice,
      price: getFinalPrice(Math.round(basePrice * 2 * 100) / 100),
      category: categoryName,
      url: absoluteUrl(hrefMatch[1]),
      photo: image,
      stock: localStock,
      stockFrom: "карточка списка"
    });
  }

  return cards;
}

function categoryPageUrl(categoryPath, page) {
  const suffix = "?use_pit=0&per_page=100" + (page > 1 ? "&PAGEN_1=" + page : "");
  return BASE + categoryPath + suffix;
}

async function scanCategory(category) {
  const firstHtml = await fetchHtml(categoryPageUrl(category.path, 1));
  const pageNumbers = Array.from(firstHtml.matchAll(/PAGEN_1=(\d+)/g), function (m) { return Number(m[1]); });
  const maxPage = Math.max(1, ...pageNumbers);
  let found = parseListingPage(firstHtml, category.name);

  for (let page = 2; page <= maxPage; page++) {
    await sleep(250);
    const html = await fetchHtml(categoryPageUrl(category.path, page));
    found = found.concat(parseListingPage(html, category.name));
  }

  console.log(category.name + ": страниц " + maxPage + ", товаров в наличии в списке " + found.length);
  return found;
}

function formatPrice(value) {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 2 }).format(value) + " ₽";
}

function escapeCell(value) {
  return String(value).replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

async function main() {
  const known = loadKnownSkus();
  const allFound = new Map();
  let hadScanErrors = false;

  for (const category of CATEGORIES) {
    try {
      const items = await scanCategory(category);
      for (const item of items) {
        if (!known.has(item.sku) && !allFound.has(item.sku)) allFound.set(item.sku, item);
      }
    } catch (error) {
      hadScanErrors = true;
      console.warn("Ошибка сканирования категории «" + category.name + "»: " + error.message);
    }
  }

  const newItems = Array.from(allFound.values());
  const order = new Map(CATEGORIES.map(function (category, index) { return [category.name, index]; }));
  newItems.sort(function (a, b) {
    return order.get(a.category) - order.get(b.category) || a.sku.localeCompare(b.sku, "ru");
  });

  // Для новых SKU уточняем суммарный остаток Волгограда по всем цветам в карточке товара.
  for (const item of newItems) {
    try {
      const html = await fetchHtml(item.url);
      item.stock = parseLocalStock(html);
      item.stockFrom = "карточка товара";
      await sleep(200);
    } catch (error) {
      console.warn(item.sku + ": остаток взят из списка, карточку открыть не удалось — " + error.message);
    }
  }

  const lines = [
    "# Новые SKU Rosa Santana",
    "",
    "Это **только отчёт** автоматического сканера. Он не добавляет товары в `products.js`.",
    "Новые позиции нужно проверить и добавить вручную по правилам из [CATALOG-RULES.md](CATALOG-RULES.md).",
    ""
  ];

  if (newItems.length === 0) {
    lines.push("Новых SKU в наличии в Волгограде не найдено. Все товары из разделов Rosa Santana уже есть в `products.js`.", "");
    console.log("Новых SKU нет.");
  } else {
    lines.push("Найдено новых SKU в наличии: **" + newItems.length + "**.", "");
    let currentCategory = "";
    for (const item of newItems) {
      if (item.category !== currentCategory) {
        currentCategory = item.category;
        lines.push("## " + currentCategory, "");
        lines.push("| Название на Rosa Santana | Артикул | Цена Rosa Santana × 2 | Категория | Ссылка на товар | Фото | Остаток в Волгограде, шт |");
        lines.push("|---|---|---:|---|---|---|---:|");
      }
      const photo = item.photo ? "[фото](<" + item.photo + ">)" : "нет фото";
      lines.push("| " + escapeCell(item.name) + " | " + escapeCell(item.sku) + " | " + formatPrice(item.price) +
        " | " + escapeCell(item.category) + " | [карточка](<" + item.url + ">) | " + photo + " | " + item.stock + " |");
    }
    lines.push("");
    console.log("Новых SKU найдено: " + newItems.length + ". Отчёт записан в new-skus.md.");
  }

  fs.writeFileSync(reportFile, lines.join("\n") + "\n", "utf8");
  if (hadScanErrors) process.exitCode = 1;
}

main().catch(function (error) {
  console.error("Ошибка сканера:", error.message);
  process.exitCode = 1;
});
