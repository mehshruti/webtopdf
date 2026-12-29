import * as cheerio from "cheerio";
import { getAuthUserFromRequest } from "@/lib/authStore";
import { NextResponse } from "next/server";
import { isPrivateHost, safePublicUrl } from "@/lib/urlGuard";

const STOP_HEADINGS = new Set([
  "see also",
  "references",
  "external links",
  "further reading",
  "notes",
  "bibliography",
  "sources",
  "footnotes",
  "works cited"
]);

function cleanText(raw) {
  return String(raw || "")
    .replace(/\u00a0/g, " ")
    .replace(/\[\s*(edit|\d+|citation needed|note \d+)\s*\]/gi, "")
    .replace(/\s+/g, " ")
    .trim();
}

function pickBestFromSrcset(srcset) {
  if (!srcset) return "";
  const candidates = srcset
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const parts = entry.split(/\s+/);
      const url = parts[0];
      const desc = parts[1] || "";
      let score = 1;
      if (desc.endsWith("w")) score = Number(desc.slice(0, -1)) || 1;
      else if (desc.endsWith("x")) score = (Number(desc.slice(0, -1)) || 1) * 500;
      return { url, score };
    })
    .filter((c) => c.url);
  if (!candidates.length) return "";
  candidates.sort((a, b) => b.score - a.score);
  return candidates[0].url;
}

function resolveImageUrl(rawSrc, baseUrl) {
  if (!rawSrc) return null;
  const cleaned = rawSrc.trim();
  if (
    cleaned.startsWith("data:") ||
    cleaned.startsWith("blob:") ||
    cleaned.startsWith("javascript:")
  ) {
    return null;
  }
  try {
    const abs = new URL(cleaned, baseUrl);
    if (!["http:", "https:"].includes(abs.protocol)) return null;
    if (isPrivateHost(abs.hostname)) return null;
    if (/\.(svg|ico)(\?|$)/i.test(abs.pathname)) return null;

    // Upgrade tiny Wikimedia raster thumbnails to crisp 960px when safe
    if (
      (abs.hostname.endsWith("wikimedia.org") || abs.hostname.endsWith("wikipedia.org")) &&
      abs.pathname.includes("/thumb/")
    ) {
      abs.pathname = abs.pathname.replace(/\/(\d{2,3})px-/, (full, sizeStr) => {
        const sz = Number(sizeStr);
        return sz < 800 ? "/960px-" : full;
      });
    }
    return abs.href;
  } catch {
    return null;
  }
}

function extractCleanDocument(html, baseUrl) {
  const $ = cheerio.load(html);
  const hostname = new URL(baseUrl).hostname;
  const isWikipedia = hostname.endsWith("wikipedia.org");

  const rawTitle =
    $("h1#firstHeading").first().text() ||
    $("meta[property='og:title']").attr("content") ||
    $("title").first().text() ||
    hostname;
  const title = cleanText(rawTitle).replace(/\s*[-–|]\s*Wikipedia$/i, "");
  const description = cleanText($("meta[name='description']").attr("content") || "");
  const ogImage =
    $("meta[property='og:image']").attr("content") ||
    $("meta[name='twitter:image']").attr("content") ||
    "";

  // Pick main readable root
  let $root = isWikipedia
    ? $("#mw-content-text .mw-parser-output").first()
    : $("article").first();

  if (!$root.length || ($root.text().trim().length < 180 && $("main").length)) {
    $root = $("main").first();
  }
  if (!$root.length || $root.text().trim().length < 120) {
    $root = $("body").first();
  }

  // Strip chrome, navigation, link-dumps, references, footnotes & clutter
  $root
    .find(
      [
        "script",
        "style",
        "noscript",
        "svg",
        "iframe",
        "nav",
        "footer",
        "header",
        "form",
        "button",
        "aside",
        "sup.reference",
        ".mw-editsection",
        ".navbox",
        ".vertical-navbox",
        ".sidebar",
        ".reflist",
        ".references",
        ".mw-references-wrap",
        ".catlinks",
        ".hatnote",
        ".metadata",
        ".noprint",
        ".shortdescription",
        ".portal",
        ".sistersitebox",
        ".mbox-small",
        ".ambox",
        ".toc",
        "#toc",
        ".mw-jump-link",
        ".mw-indicators",
        ".vector-page-toolbar",
        "[role='navigation']"
      ].join(",")
    )
    .remove();

  // Drop Wikipedia infobox tables from flow (keep clean lead image if helpful separately)
  let heroLeadImg = null;
  if (isWikipedia) {
    const $infoboxImg = $root.find(".infobox img").first();
    if ($infoboxImg.length) {
      const w = Number($infoboxImg.attr("width")) || 0;
      const h = Number($infoboxImg.attr("height")) || 0;
      const rawSrc =
        pickBestFromSrcset($infoboxImg.attr("srcset")) || $infoboxImg.attr("src");
      const resolved = resolveImageUrl(rawSrc, baseUrl);
      if (resolved && (w >= 110 || h >= 80 || (!w && !h))) {
        heroLeadImg = {
          tag: "img",
          src: resolved,
          alt: cleanText($infoboxImg.attr("alt") || title),
          naturalHintW: w || 0,
          naturalHintH: h || 0
        };
      }
    }
    $root.find(".infobox, table.wikitable.mw-collapsible, table.nowraplinks").remove();
  }

  const blocks = [];
  const seenImages = new Set();
  const seenText = new Set();
  let textCount = 0;
  let imageCount = 0;
  let stopped = false;

  const pushImg = ($img, captionText = "") => {
    if (imageCount >= 24) return;
    const w = Number($img.attr("width")) || 0;
    const h = Number($img.attr("height")) || 0;
    if ((w && w < 85) || (h && h < 70)) return;
    const cls = ($img.attr("class") || "").toLowerCase();
    if (cls.includes("noviewer") && w < 100) return;

    const rawSrc =
      pickBestFromSrcset($img.attr("srcset") || $img.attr("data-srcset")) ||
      $img.attr("data-original") ||
      $img.attr("data-src") ||
      $img.attr("src");
    const resolved = resolveImageUrl(rawSrc, baseUrl);
    if (!resolved || seenImages.has(resolved)) return;
    seenImages.add(resolved);
    const alt = cleanText(captionText || $img.attr("alt") || "");
    blocks.push({ tag: "img", src: resolved, alt, naturalHintW: w || 0, naturalHintH: h || 0 });
    imageCount++;
  };

  const walk = ($node) => {
    if (stopped || textCount >= 320) return;

    $node.children().each((_, child) => {
      if (stopped || textCount >= 320) return;
      const $el = $(child);
      const tag = (child.tagName || "").toLowerCase();
      if (!tag) return;

      // Skip Wikipedia footer sections completely (See also, References, External links...)
      if (["h2", "h3"].includes(tag)) {
        const headingTxt = cleanText($el.text());
        const normalized = headingTxt.toLowerCase();
        if (isWikipedia && STOP_HEADINGS.has(normalized)) {
          stopped = true;
          return;
        }
        if (headingTxt.length >= 2 && headingTxt.length <= 180) {
          blocks.push({ tag, text: headingTxt });
          textCount++;
        }
        return;
      }

      if (tag === "div" && $el.hasClass("mw-heading")) {
        const $h = $el.find("h1,h2,h3,h4").first();
        if ($h.length) {
          const hTag = ($h[0].tagName || "h2").toLowerCase();
          const hTxt = cleanText($h.text());
          if (isWikipedia && STOP_HEADINGS.has(hTxt.toLowerCase())) {
            stopped = true;
            return;
          }
          if (hTxt.length >= 2) {
            blocks.push({ tag: hTag === "h4" ? "h3" : hTag, text: hTxt });
            textCount++;
          }
        }
        return;
      }

      if (tag === "h1" || tag === "h4") {
        const txt = cleanText($el.text());
        if (txt.length >= 2 && txt.toLowerCase() !== title.toLowerCase()) {
          blocks.push({ tag: tag === "h4" ? "h3" : "h1", text: txt });
          textCount++;
        }
        return;
      }

      if (tag === "figure") {
        const $img = $el.find("img").first();
        const cap = cleanText($el.find("figcaption").text());
        if ($img.length) pushImg($img, cap);
        return;
      }

      if (tag === "img") {
        pushImg($el);
        return;
      }

      if (tag === "p") {
        // Also capture standalone inline images inside paragraph
        const $imgs = $el.find("img");
        if ($imgs.length && cleanText($el.text()).length < 40) {
          $imgs.each((__, im) => pushImg($(im)));
          return;
        }
        const txt = cleanText($el.text());
        if (txt.length >= 16 && !seenText.has(txt)) {
          seenText.add(txt);
          blocks.push({ tag: "p", text: txt.slice(0, 2200) });
          textCount++;
        }
        return;
      }

      if (tag === "blockquote") {
        const txt = cleanText($el.text());
        if (txt.length >= 10) {
          blocks.push({ tag: "blockquote", text: txt.slice(0, 1200) });
          textCount++;
        }
        return;
      }

      if (tag === "pre") {
        const codeTxt = $el.text().trim();
        if (codeTxt.length >= 4) {
          blocks.push({ tag: "code", text: codeTxt.slice(0, 2200) });
          textCount++;
        }
        return;
      }

      if (tag === "ul" || tag === "ol") {
        let liCount = 0;
        $el.children("li").each((__, li) => {
          if (liCount >= 20 || textCount >= 320) return;
          const liTxt = cleanText($(li).text());
          if (liTxt.length >= 3) {
            blocks.push({ tag: "li", text: liTxt.slice(0, 800) });
            textCount++;
            liCount++;
          }
        });
        return;
      }

      // Skip raw layout tables
      if (tag === "table") return;

      // Recurse into semantic containers (div, section, article, main)
      if (["div", "section", "article", "main", "span"].includes(tag)) {
        walk($el);
      }
    });
  };

  walk($root);

  // Add Wikipedia lead image nicely near the top (after first paragraph when possible)
  if (heroLeadImg && !seenImages.has(heroLeadImg.src)) {
    const firstParaIdx = blocks.findIndex((b) => b.tag === "p");
    const insertAt = firstParaIdx >= 0 ? firstParaIdx + 1 : 0;
    blocks.splice(insertAt, 0, heroLeadImg);
    seenImages.add(heroLeadImg.src);
    imageCount++;
  } else if (imageCount === 0 && ogImage) {
    const resolvedOg = resolveImageUrl(ogImage, baseUrl);
    if (resolvedOg) {
      blocks.unshift({ tag: "img", src: resolvedOg, alt: title, naturalHintW: 0, naturalHintH: 0 });
      imageCount++;
    }
  }

  return { title, description, blocks, textCount, imageCount };
}

export async function POST(req) {
  const user = await getAuthUserFromRequest(req);
  if (!user) {
    return NextResponse.json(
      { error: "Please sign up or sign in first to load a website." },
      { status: 401 }
    );
  }
  try {
    const { url } = await req.json();
    const parsed = safePublicUrl(url);
    if (!parsed) {
      return NextResponse.json(
        { error: "Please enter a valid public website URL." },
        { status: 400 }
      );
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    let res;
    try {
      res = await fetch(parsed.href, {
        signal: controller.signal,
        headers: {
          "User-Agent": "Vellum/1.0 (educational project)",
          Accept: "text/html,application/xhtml+xml,*/*;q=0.8"
        },
        redirect: "follow"
      });
    } finally {
      clearTimeout(timer);
    }

    if (!res.ok) {
      return NextResponse.json(
        { error: `Could not load this website (HTTP ${res.status}). Try another URL or Images to PDF.` },
        { status: 502 }
      );
    }

    const contentType = res.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("text/plain")) {
      return NextResponse.json({ error: "That link does not point to a webpage." }, { status: 415 });
    }

    const finalUrl = res.url || parsed.href;
    const html = await res.text();
    const { title, description, blocks, textCount, imageCount } = extractCleanDocument(html, finalUrl);

    return NextResponse.json({
      url: finalUrl,
      hostname: new URL(finalUrl).hostname,
      title,
      description,
      fetchedAt: new Date().toISOString(),
      textCount,
      imageCount,
      blocks
    });
  } catch (err) {
    const isAbort = err && err.name === "AbortError";
    return NextResponse.json(
      {
        error: isAbort
          ? "The website took too long to respond. Please try again."
          : "Unable to reach that website right now. Please check the URL."
      },
      { status: 500 }
    );
  }
}
