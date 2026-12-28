import { jsPDF } from "jspdf";

function safeFilename(name) {
  const cleaned = (name || "vellum-document")
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]+/g, "-")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
  return cleaned.toLowerCase().endsWith(".pdf") ? cleaned : `${cleaned || "vellum-document"}.pdf`;
}

function getMarginMm(margin) {
  if (margin === "narrow") return 10;
  if (margin === "wide") return 24;
  return 16;
}

async function fetchImageAsHighResDataUrl(url, referer) {
  try {
    const refPart = referer ? `&ref=${encodeURIComponent(referer)}` : "";
    const proxySrc = `/api/proxy-image?url=${encodeURIComponent(url)}${refPart}`;
    const res = await fetch(proxySrc);
    if (!res.ok) return null;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    try {
      const img = await new Promise((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = objUrl;
      });
      const nw = img.naturalWidth || 1;
      const nh = img.naturalHeight || 1;
      const maxDim = 2000;
      const scale = Math.min(1, maxDim / Math.max(nw, nh));
      const w = Math.max(1, Math.round(nw * scale));
      const h = Math.max(1, Math.round(nh * scale));
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      return { dataUrl: canvas.toDataURL("image/jpeg", 0.94), width: w, height: h };
    } finally {
      URL.revokeObjectURL(objUrl);
    }
  } catch {
    return null;
  }
}

export async function exportBlocksToPdf({
  title,
  subtitle,
  blocks,
  filename,
  pageSize = "a4",
  orientation = "portrait",
  margin = "normal",
  theme = "modern",
  includeFooter = true,
  includeImages = true,
  sourceUrl = "",
  onProgress
}) {
  const doc = new jsPDF({
    orientation,
    unit: "mm",
    format: pageSize,
    compress: true
  });

  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const m = getMarginMm(margin);
  const contentW = pw - m * 2;
  const bottomLimit = ph - m - (includeFooter ? 10 : 0);
  const fontName = theme === "editorial" ? "times" : "helvetica";

  let y = m;

  doc.setFont(fontName, "bold");
  doc.setFontSize(20);
  doc.setTextColor(17, 34, 31);
  const titleLines = doc.splitTextToSize(title || "Untitled Document", contentW);
  doc.text(titleLines, m, y + 6);
  y += titleLines.length * 8 + 3;

  if (subtitle) {
    doc.setFont(fontName, "normal");
    doc.setFontSize(9);
    doc.setTextColor(100, 110, 108);
    const subLines = doc.splitTextToSize(subtitle, contentW);
    doc.text(subLines, m, y + 1);
    y += subLines.length * 4.2 + 3;
  }

  if (theme === "modern") {
    doc.setDrawColor(194, 85, 58); // Vellum terracotta seal line
    doc.setLineWidth(0.9);
  } else if (theme === "editorial") {
    doc.setDrawColor(17, 34, 31);
    doc.setLineWidth(0.6);
  } else {
    doc.setDrawColor(214, 211, 205);
    doc.setLineWidth(0.35);
  }
  doc.line(m, y, pw - m, y);
  y += 8;

  const ensureSpace = (needed) => {
    if (y + needed > bottomLimit) {
      doc.addPage();
      y = m + 2;
    }
  };

  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    if (onProgress && i % 6 === 0) {
      onProgress(Math.round(((i + 1) / blocks.length) * 100));
    }

    if (block.tag === "img") {
      if (!includeImages || !block.src) continue;
      const loaded = await fetchImageAsHighResDataUrl(block.src, sourceUrl);
      if (!loaded) continue;

      // Respect natural aspect ratio & keep narrow/small logos sharp (never stretch blurry!)
      const maxImgW = Math.min(contentW * 0.88, loaded.width * 0.26);
      const maxImgH = Math.min(115, (ph - m * 2) * 0.48);
      const ratio = Math.min(maxImgW / loaded.width, maxImgH / loaded.height);
      const drawW = Math.max(22, loaded.width * ratio);
      const drawH = loaded.height * ratio;

      ensureSpace(drawH + (block.alt ? 9 : 6));
      const x = m + (contentW - drawW) / 2;
      doc.addImage(loaded.dataUrl, "JPEG", x, y, drawW, drawH, undefined, "FAST");
      y += drawH + 3.5;

      if (block.alt) {
        doc.setFont(fontName, "italic");
        doc.setFontSize(8);
        doc.setTextColor(100, 110, 108);
        const capLines = doc.splitTextToSize(block.alt.slice(0, 140), contentW);
        doc.text(capLines, pw / 2, y + 1, { align: "center" });
        y += capLines.length * 3.8 + 4;
      } else {
        y += 3;
      }
      continue;
    }

    if (block.tag === "code") {
      doc.setFont("courier", "normal");
      doc.setFontSize(8);
      doc.setTextColor(17, 34, 31);
      const ls = doc.splitTextToSize(block.text, contentW - 8);
      const boxH = ls.length * 3.8 + 5;
      ensureSpace(Math.min(boxH, 40));
      doc.setFillColor(244, 242, 238);
      doc.rect(m, y - 3, contentW, Math.min(boxH, bottomLimit - y + 3), "F");
      for (const line of ls) {
        ensureSpace(4.2);
        doc.text(line, m + 3.5, y);
        y += 3.8;
      }
      y += 3.5;
    } else if (block.tag === "h1") {
      ensureSpace(12);
      y += 3.5;
      doc.setFont(fontName, "bold");
      doc.setFontSize(14);
      doc.setTextColor(17, 34, 31);
      const ls = doc.splitTextToSize(block.text, contentW);
      doc.text(ls, m, y);
      y += ls.length * 6.2 + 2;
    } else if (block.tag === "h2") {
      ensureSpace(10);
      y += 3;
      doc.setFont(fontName, "bold");
      doc.setFontSize(12);
      if (theme === "modern") doc.setTextColor(194, 85, 58);
      else doc.setTextColor(17, 34, 31);
      const ls = doc.splitTextToSize(block.text, contentW);
      doc.text(ls, m, y);
      y += ls.length * 5.6 + 1.8;
    } else if (block.tag === "h3") {
      ensureSpace(9);
      y += 1.5;
      doc.setFont(fontName, "bold");
      doc.setFontSize(10.5);
      doc.setTextColor(42, 61, 57);
      const ls = doc.splitTextToSize(block.text, contentW);
      doc.text(ls, m, y);
      y += ls.length * 5 + 1.2;
    } else if (block.tag === "li") {
      doc.setFont(fontName, "normal");
      doc.setFontSize(9.8);
      doc.setTextColor(31, 41, 39);
      const ls = doc.splitTextToSize(block.text, contentW - 6);
      ensureSpace(ls.length * 4.6 + 1);
      doc.text("•", m + 1.5, y);
      doc.text(ls, m + 5.5, y);
      y += ls.length * 4.6 + 1.4;
    } else if (block.tag === "blockquote") {
      doc.setFont(fontName, "italic");
      doc.setFontSize(9.8);
      doc.setTextColor(71, 82, 80);
      const ls = doc.splitTextToSize(block.text, contentW - 7);
      ensureSpace(ls.length * 4.6 + 3);
      doc.setDrawColor(194, 85, 58);
      doc.setLineWidth(0.7);
      doc.line(m + 1, y - 3, m + 1, y + ls.length * 4.3 - 1);
      doc.text(ls, m + 5, y);
      y += ls.length * 4.6 + 2.6;
    } else {
      doc.setFont(fontName, "normal");
      doc.setFontSize(9.8);
      doc.setTextColor(31, 41, 39);
      const ls = doc.splitTextToSize(block.text, contentW);
      for (let li = 0; li < ls.length; li++) {
        ensureSpace(4.8);
        doc.text(ls[li], m, y);
        y += 4.6;
      }
      y += 2.4;
    }
  }

  if (includeFooter) {
    const totalPages = doc.internal.getNumberOfPages();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setDrawColor(228, 225, 219);
      doc.setLineWidth(0.25);
      doc.line(m, ph - m - 5, pw - m, ph - m - 5);
      doc.setFont(fontName, "normal");
      doc.setFontSize(8);
      doc.setTextColor(138, 145, 143);
      doc.text("Created with Vellum", m, ph - m - 1);
      doc.text(`Page ${i} of ${totalPages}`, pw - m, ph - m - 1, { align: "right" });
    }
  }

  const finalName = safeFilename(filename || title);
  doc.save(finalName);
  return { filename: finalName, pages: doc.internal.getNumberOfPages() };
}

function loadImageDimensions(dataUrl) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = reject;
    img.src = dataUrl;
  });
}

export async function exportImagesToPdf({
  images,
  title,
  filename,
  pageSize = "a4",
  orientation = "portrait",
  margin = "normal",
  includeFooter = true
}) {
  const doc = new jsPDF({
    orientation,
    unit: "mm",
    format: pageSize
  });

  const pw = doc.internal.pageSize.getWidth();
  const ph = doc.internal.pageSize.getHeight();
  const m = getMarginMm(margin);
  const availW = pw - m * 2;
  const availH = ph - m * 2 - (includeFooter ? 10 : 0);

  for (let i = 0; i < images.length; i++) {
    if (i > 0) doc.addPage();
    const item = images[i];
    const dims = await loadImageDimensions(item.dataUrl);
    const ratio = Math.min(availW / dims.width, availH / dims.height);
    const drawW = dims.width * ratio;
    const drawH = dims.height * ratio;
    const x = m + (availW - drawW) / 2;
    const y = m + (availH - drawH) / 2;
    const imgType = item.type && item.type.includes("png") ? "PNG" : "JPEG";
    doc.addImage(item.dataUrl, imgType, x, y, drawW, drawH, undefined, "FAST");

    if (includeFooter) {
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(138, 145, 143);
      doc.text(title || item.name, m, ph - m - 1);
      doc.text(`Page ${i + 1} of ${images.length}`, pw - m, ph - m - 1, { align: "right" });
    }
  }

  const finalName = safeFilename(filename || title || "vellum-images");
  doc.save(finalName);
  return { filename: finalName, pages: images.length };
}
