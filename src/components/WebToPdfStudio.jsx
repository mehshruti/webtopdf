"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AuthModal } from "./AuthModals";
import { exportBlocksToPdf, exportImagesToPdf } from "@/lib/exportPdf";

const GUEST_STORAGE_KEY = "vellum_guest_exports";
const ACCENT_COLORS = [
  "#c2553a",
  "#11221f",
  "#3d6e63",
  "#9a6d38",
  "#4c5b8c",
  "#8c3f59"
];

const NAV_ITEMS = [
  { id: "overview", label: "Overview" },
  { id: "studio", label: "Studio" },
  { id: "history", label: "History" },
  { id: "profile", label: "Profile" }
];

function VellumLogo({ size = 32 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="60" height="60" rx="16" fill="#11221f" />
      <rect x="15" y="13" width="28" height="36" rx="4" fill="#ffffff" fillOpacity="0.16" />
      <path d="M21 15h17l10 10v22a4 4 0 0 1-4 4H21a4 4 0 0 1-4-4V19a4 4 0 0 1 4-4Z" fill="#fbfaf8" />
      <path d="M38 15v8a2 2 0 0 0 2 2h8" fill="#e5dfd6" />
      <path d="M25.5 29.5L32 43l6.5-13.5" stroke="#11221f" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="44" cy="44" r="6" fill="#c2553a" />
    </svg>
  );
}

function getInitials(name) {
  if (!name) return "VL";
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || parts[0]?.[1] || "")).toUpperCase();
}

function formatDate(iso) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatShortDate(iso) {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function marginPx(margin) {
  if (margin === "narrow") return "24px 26px";
  if (margin === "wide") return "48px 52px";
  return "34px 38px";
}

export default function WebToPdfStudio() {
  const [view, setView] = useState("overview");

  // Auth state (database stays strictly behind the scenes)
  const [user, setUser] = useState(null);
  const [authModal, setAuthModal] = useState(null);

  // History state
  const [exportsList, setExportsList] = useState([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [modeFilter, setModeFilter] = useState("ALL");

  // Studio inputs
  const [studioMode, setStudioMode] = useState("url");
  const [urlInput, setUrlInput] = useState("https://en.wikipedia.org/wiki/Java_(programming_language)");
  const [fetchingUrl, setFetchingUrl] = useState(false);
  const [urlError, setUrlError] = useState("");
  const [webDoc, setWebDoc] = useState(null);
  const [includeWebImages, setIncludeWebImages] = useState(true);

  const [imagesTitle, setImagesTitle] = useState("Image Collection");
  const [images, setImages] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  // PDF preferences
  const [filename, setFilename] = useState("vellum-document");
  const [pageSize, setPageSize] = useState("a4");
  const [orientation, setOrientation] = useState("portrait");
  const [margin, setMargin] = useState("normal");
  const [theme, setTheme] = useState("modern");
  const [includeFooter, setIncludeFooter] = useState(true);

  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);

  // Profile form state
  const [profName, setProfName] = useState("");
  const [profRole, setProfRole] = useState("Developer");
  const [profBio, setProfBio] = useState("");
  const [profAccent, setProfAccent] = useState("#c2553a");
  const [defPageSize, setDefPageSize] = useState("a4");
  const [defOrientation, setDefOrientation] = useState("portrait");
  const [defMargin, setDefMargin] = useState("normal");
  const [defTheme, setDefTheme] = useState("modern");
  const [defFooter, setDefFooter] = useState(true);
  const [defImages, setDefImages] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);

  const [curPass, setCurPass] = useState("");
  const [newPass, setNewPass] = useState("");
  const [savingPass, setSavingPass] = useState(false);

  // Toast
  const [toast, setToast] = useState("");
  const toastTimer = useRef(null);

  const showToast = (msg) => {
    setToast(msg);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 2800);
  };

  const syncUserIntoForms = (u) => {
    if (!u) return;
    setProfName(u.name || "");
    setProfRole(u.role || "Developer");
    setProfBio(u.bio || "");
    setProfAccent(u.accent || "#c2553a");
    const d = u.defaults || {};
    setDefPageSize(d.pageSize || "a4");
    setDefOrientation(d.orientation || "portrait");
    setDefMargin(d.margin || "normal");
    setDefTheme(d.theme || "modern");
    setDefFooter(d.includeFooter ?? true);
    setDefImages(d.includeWebImages ?? true);

    setPageSize(d.pageSize || "a4");
    setOrientation(d.orientation || "portrait");
    setMargin(d.margin || "normal");
    setTheme(d.theme || "modern");
    setIncludeFooter(d.includeFooter ?? true);
    setIncludeWebImages(d.includeWebImages ?? true);
  };

  const loadGuestExports = () => {
    try {
      const raw = localStorage.getItem(GUEST_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      setExportsList(Array.isArray(parsed) ? parsed : []);
    } catch {
      setExportsList([]);
    }
  };

  const saveGuestExports = (list) => {
    try {
      localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(list.slice(0, 50)));
    } catch {
      // ignore storage quota errors
    }
  };

  const loadUserExports = async () => {
    try {
      const res = await fetch("/api/exports");
      const data = await res.json();
      setExportsList(Array.isArray(data.exports) ? data.exports : []);
    } catch {
      setExportsList([]);
    }
  };

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/auth/me");
        const data = await res.json();
        if (data.user) {
          setUser(data.user);
          syncUserIntoForms(data.user);
          await loadUserExports();
        } else {
          loadGuestExports();
        }
      } catch {
        loadGuestExports();
      }
    })();
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stats = useMemo(() => {
    const total = exportsList.length;
    const totalPages = exportsList.reduce((sum, e) => sum + (Number(e.pages) || 1), 0);
    const urlCount = exportsList.filter((e) => String(e.mode).toUpperCase().includes("URL")).length;
    const imgCount = exportsList.filter((e) => String(e.mode).toUpperCase().includes("IMG") || String(e.mode).toUpperCase().includes("IMAGE")).length;
    const a4Count = exportsList.filter((e) => String(e.pageSize).toLowerCase().includes("a4")).length;
    const letterCount = exportsList.filter((e) => String(e.pageSize).toLowerCase().includes("letter")).length;
    return { total, totalPages, urlCount, imgCount, a4Count, letterCount };
  }, [exportsList]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exportsList.filter((e) => {
      const modeUpper = String(e.mode || "").toUpperCase();
      if (modeFilter === "URL" && !modeUpper.includes("URL")) return false;
      if (modeFilter === "IMAGES" && !modeUpper.includes("IMG") && !modeUpper.includes("IMAGE")) return false;
      if (!q) return true;
      return (
        String(e.filename || "").toLowerCase().includes(q) ||
        String(e.sourceUrl || "").toLowerCase().includes(q) ||
        String(e.pageSize || "").toLowerCase().includes(q)
      );
    });
  }, [exportsList, searchQuery, modeFilter]);

  const handleAuthSuccess = async (loggedInUser, message) => {
    setUser(loggedInUser);
    syncUserIntoForms(loggedInUser);
    setAuthModal(null);
    await loadUserExports();
    showToast(message);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    loadGuestExports();
    showToast("Signed out.");
  };

  const handleFetchUrl = async (overrideUrl) => {
    const target = (typeof overrideUrl === "string" ? overrideUrl : urlInput).trim();
    if (!target) {
      setUrlError("Please enter a website URL.");
      return;
    }
    setUrlInput(target);
    setUrlError("");
    setFetchingUrl(true);
    try {
      const res = await fetch("/api/fetch-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target })
      });
      const data = await res.json();
      if (!res.ok) {
        setUrlError(data.error || "Could not load this webpage.");
        return;
      }
      setWebDoc(data);
      const cleanName = (data.title || data.hostname || "vellum-document")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 48);
      if (cleanName) setFilename(cleanName);
      showToast("Page ready for preview.");
    } catch {
      setUrlError("Network error while loading page.");
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleFilesSelected = (fileList) => {
    const valid = Array.from(fileList || []).filter((f) => /^image\/(png|jpe?g|webp)$/i.test(f.type));
    if (!valid.length) {
      showToast("Please choose PNG, JPG or WEBP images.");
      return;
    }
    valid.forEach((file) => {
      const reader = new FileReader();
      reader.onload = () => {
        setImages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: file.name,
            type: file.type,
            dataUrl: reader.result
          }
        ]);
      };
      reader.readAsDataURL(file);
    });
  };

  const moveImage = (idx, dir) => {
    setImages((prev) => {
      const next = [...prev];
      const swap = idx + dir;
      if (swap < 0 || swap >= next.length) return prev;
      [next[idx], next[swap]] = [next[swap], next[idx]];
      return next;
    });
  };

  const removeImage = (id) => {
    setImages((prev) => prev.filter((item) => item.id !== id));
  };

  const recordExport = async (entry) => {
    if (user) {
      try {
        const res = await fetch("/api/exports", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(entry)
        });
        if (res.ok) {
          const data = await res.json();
          setExportsList((prev) => [data.entry, ...prev]);
          return;
        }
      } catch {
        // silent fallback
      }
    }
    const localEntry = {
      id: `local-${Date.now()}`,
      ...entry,
      createdAt: new Date().toISOString()
    };
    const next = [localEntry, ...exportsList];
    setExportsList(next);
    saveGuestExports(next);
  };

  const handleDownloadPdf = async () => {
    if (studioMode === "url") {
      if (!webDoc || !webDoc.blocks?.length) {
        showToast("Load a webpage first.");
        return;
      }
      setExporting(true);
      setExportProgress(5);
      try {
        const res = await exportBlocksToPdf({
          title: webDoc.title,
          subtitle: webDoc.url,
          blocks: webDoc.blocks,
          filename,
          pageSize,
          orientation,
          margin,
          theme,
          includeFooter,
          includeImages: includeWebImages,
          sourceUrl: webDoc.url,
          onProgress: (pct) => setExportProgress(pct)
        });
        await recordExport({
          filename: res.filename,
          mode: "URL",
          pages: res.pages,
          pageSize: `${pageSize.toUpperCase()} • ${orientation}`,
          sourceUrl: webDoc.url
        });
        showToast(`Saved ${res.filename}`);
      } catch {
        showToast("Could not create PDF. Please try again.");
      } finally {
        setExporting(false);
        setExportProgress(0);
      }
    } else {
      if (!images.length) {
        showToast("Add at least one image first.");
        return;
      }
      setExporting(true);
      setExportProgress(40);
      try {
        const res = await exportImagesToPdf({
          images,
          title: imagesTitle,
          filename,
          pageSize,
          orientation,
          margin,
          includeFooter
        });
        await recordExport({
          filename: res.filename,
          mode: "Images",
          pages: res.pages,
          pageSize: `${pageSize.toUpperCase()} • ${orientation}`,
          sourceUrl: ""
        });
        showToast(`Saved ${res.filename}`);
      } catch {
        showToast("Could not create PDF.");
      } finally {
        setExporting(false);
        setExportProgress(0);
      }
    }
  };

  const handleDeleteExport = async (id) => {
    if (user && !String(id).startsWith("local-")) {
      try {
        await fetch(`/api/exports?id=${encodeURIComponent(id)}`, { method: "DELETE" });
        setExportsList((prev) => prev.filter((e) => e.id !== id));
        showToast("Removed from history.");
      } catch {
        showToast("Could not remove item.");
      }
    } else {
      const next = exportsList.filter((e) => e.id !== id);
      setExportsList(next);
      saveGuestExports(next);
      showToast("Removed from history.");
    }
  };

  const handleClearAllExports = async () => {
    if (!exportsList.length) return;
    if (user) {
      try {
        await fetch("/api/exports", { method: "DELETE" });
        setExportsList([]);
        showToast("History cleared.");
      } catch {
        showToast("Could not clear history.");
      }
    } else {
      setExportsList([]);
      saveGuestExports([]);
      showToast("History cleared.");
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: profName,
          role: profRole,
          bio: profBio,
          accent: profAccent,
          defaults: {
            pageSize: defPageSize,
            orientation: defOrientation,
            margin: defMargin,
            theme: defTheme,
            includeFooter: defFooter,
            includeWebImages: defImages
          }
        })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not save profile.");
        return;
      }
      setUser(data.user);
      syncUserIntoForms(data.user);
      showToast("Profile & defaults saved.");
    } catch {
      showToast("Network error while saving.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!curPass || newPass.length < 6) {
      showToast("Enter current password and a 6+ char new password.");
      return;
    }
    setSavingPass(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword: curPass, newPassword: newPass })
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error || "Could not update password.");
        return;
      }
      setCurPass("");
      setNewPass("");
      showToast("Password updated.");
    } catch {
      showToast("Network error.");
    } finally {
      setSavingPass(false);
    }
  };

  const visibleWebBlocks = useMemo(() => {
    if (!webDoc?.blocks) return [];
    return includeWebImages ? webDoc.blocks : webDoc.blocks.filter((b) => b.tag !== "img");
  }, [webDoc, includeWebImages]);

  const firstName = user?.name ? user.name.trim().split(/\s+/)[0] : null;
  const maxBar = Math.max(1, stats.total);

  return (
    <div className="v-shell">
      {/* Original Frosted Top-Ribbon Header (No bulky sidebar, zero DB info) */}
      <header className="v-header">
        <div className="v-header-inner">
          <button type="button" className="v-brand" onClick={() => setView("overview")}>
            <VellumLogo size={34} />
            <span className="brand-word">
              Vellum<span className="brand-dot">.</span>
            </span>
          </button>

          <nav className="v-nav" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                className={`v-nav-btn ${view === item.id ? "active" : ""}`}
                onClick={() => setView(item.id)}
              >
                <span>{item.label}</span>
                {item.id === "history" && exportsList.length > 0 && (
                  <span className="v-nav-count">{exportsList.length}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="v-actions">
            <button
              type="button"
              className="btn btn-seal btn-sm btn-pill"
              onClick={() => setView("studio")}
            >
              + New PDF
            </button>

            {user ? (
              <button
                type="button"
                className="v-avatar-btn"
                onClick={() => setView("profile")}
              >
                <span className="v-avatar-circle" style={{ background: user.accent || "#c2553a" }}>
                  {getInitials(user.name)}
                </span>
                <span>{firstName}</span>
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-ghost btn-sm btn-pill"
                onClick={() => setAuthModal("login")}
              >
                Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="v-main">
        {/* ===================== 1. OVERVIEW ===================== */}
        {view === "overview" && (
          <>
            <section className="hero-sheet">
              <div>
                <div className="hero-eyebrow">
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--seal)" }} />
                  Document Workshop
                </div>
                <h1 className="hero-title">
                  {firstName
                    ? `Welcome back, ${firstName}.`
                    : "Turn any webpage into a crisp, archival PDF."}
                </h1>
                <p className="hero-sub">
                  Vellum strips away clutter, ads, and broken links — leaving clean typography, balanced margins, and sharp images ready to download.
                </p>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-ink"
                    onClick={() => {
                      setStudioMode("url");
                      setView("studio");
                    }}
                  >
                    Convert a Webpage
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      setStudioMode("images");
                      setView("studio");
                    }}
                  >
                    Bundle Images
                  </button>
                </div>
              </div>

              <div className="hero-folio" aria-hidden="true">
                <div className="folio-sheet">
                  <div className="folio-line" style={{ width: "68%", background: "#11221f", height: 9, marginBottom: 14 }} />
                  <div className="folio-line" style={{ width: "92%" }} />
                  <div className="folio-line" style={{ width: "86%" }} />
                  <div className="folio-line" style={{ width: "94%" }} />
                  <div className="folio-line" style={{ width: "60%" }} />
                  <div className="folio-line" style={{ width: "78%", marginTop: 14, background: "#c7ddd8" }} />
                  <div className="folio-seal">V</div>
                </div>
              </div>
            </section>

            <section className="metric-grid">
              <div className="metric-card">
                <div className="metric-label">Total Documents</div>
                <div className="metric-val">{stats.total}</div>
                <div className="metric-foot">PDFs created in Vellum</div>
              </div>
              <div className="metric-card m-seal">
                <div className="metric-label">Total Pages</div>
                <div className="metric-val">{stats.totalPages}</div>
                <div className="metric-foot">Formatted &amp; paginated</div>
              </div>
              <div className="metric-card m-sage">
                <div className="metric-label">From Webpages</div>
                <div className="metric-val">{stats.urlCount}</div>
                <div className="metric-foot">Clean article exports</div>
              </div>
              <div className="metric-card m-ochre">
                <div className="metric-label">From Images</div>
                <div className="metric-val">{stats.imgCount}</div>
                <div className="metric-foot">Multi-image bundles</div>
              </div>
            </section>

            <section className="overview-mid">
              <div className="card">
                <div className="card-head">
                  <h3>Format Mix</h3>
                  <span className="tag tag-neutral">{stats.total} total</span>
                </div>
                <div className="card-pad">
                  <div className="mix-bars">
                    <div className="mix-row">
                      <span>Webpage PDFs</span>
                      <div className="mix-track">
                        <div className="mix-fill" style={{ width: `${Math.round((stats.urlCount / maxBar) * 100)}%`, background: "var(--seal)" }} />
                      </div>
                      <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{stats.urlCount}</span>
                    </div>
                    <div className="mix-row">
                      <span>Image Bundles</span>
                      <div className="mix-track">
                        <div className="mix-fill" style={{ width: `${Math.round((stats.imgCount / maxBar) * 100)}%`, background: "var(--sage)" }} />
                      </div>
                      <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{stats.imgCount}</span>
                    </div>
                    <div className="mix-row">
                      <span>A4 Layout</span>
                      <div className="mix-track">
                        <div className="mix-fill" style={{ width: `${Math.round((stats.a4Count / maxBar) * 100)}%`, background: "var(--ink)" }} />
                      </div>
                      <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{stats.a4Count}</span>
                    </div>
                    <div className="mix-row">
                      <span>Letter Layout</span>
                      <div className="mix-track">
                        <div className="mix-fill" style={{ width: `${Math.round((stats.letterCount / maxBar) * 100)}%`, background: "var(--ochre)" }} />
                      </div>
                      <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{stats.letterCount}</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="card">
                <div className="card-head">
                  <h3>Quick Start</h3>
                </div>
                <div className="card-pad">
                  <div className="launch-list">
                    <button
                      type="button"
                      className="launch-item"
                      onClick={() => {
                        setStudioMode("url");
                        setView("studio");
                      }}
                    >
                      <div>
                        <strong>Webpage to PDF</strong>
                        <span>Clean article &amp; sharp images</span>
                      </div>
                      <span>→</span>
                    </button>
                    <button
                      type="button"
                      className="launch-item"
                      onClick={() => {
                        setStudioMode("images");
                        setView("studio");
                      }}
                    >
                      <div>
                        <strong>Images to PDF</strong>
                        <span>Reorder photos into one PDF</span>
                      </div>
                      <span>→</span>
                    </button>
                    <button
                      type="button"
                      className="launch-item"
                      onClick={() => setView("profile")}
                    >
                      <div>
                        <strong>Personal Defaults</strong>
                        <span>Save preferred size &amp; style</span>
                      </div>
                      <span>→</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <section className="card">
              <div className="card-head">
                <h3>Recent Documents</h3>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setView("history")}>
                  View History →
                </button>
              </div>
              {exportsList.length === 0 ? (
                <div className="card-pad" style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-muted)" }}>
                  <p style={{ margin: "0 0 12px", fontWeight: 600 }}>Your archive is empty.</p>
                  <button type="button" className="btn btn-seal btn-sm" onClick={() => setView("studio")}>
                    Create Your First PDF
                  </button>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Filename</th>
                        <th>Source</th>
                        <th>Pages</th>
                        <th>Layout</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {exportsList.slice(0, 5).map((item) => (
                        <tr key={item.id}>
                          <td style={{ fontWeight: 700 }}>{item.filename}</td>
                          <td>
                            <span className={`tag ${String(item.mode).toUpperCase().includes("URL") ? "tag-seal" : "tag-sage"}`}>
                              {item.mode}
                            </span>
                          </td>
                          <td style={{ fontVariantNumeric: "tabular-nums" }}>{item.pages}</td>
                          <td style={{ color: "var(--ink-soft)" }}>{item.pageSize}</td>
                          <td style={{ color: "var(--ink-muted)", whiteSpace: "nowrap" }}>{formatDate(item.createdAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}

        {/* ===================== 2. STUDIO ===================== */}
        {view === "studio" && (
          <div className="studio-layout">
            {/* Left Control Panel */}
            <section className="card studio-controls">
              <div className="card-head">
                <div className="seg-tabs" role="tablist">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={studioMode === "url"}
                    className={`seg-tab ${studioMode === "url" ? "active" : ""}`}
                    onClick={() => setStudioMode("url")}
                  >
                    Webpage
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={studioMode === "images"}
                    className={`seg-tab ${studioMode === "images" ? "active" : ""}`}
                    onClick={() => setStudioMode("images")}
                  >
                    Images
                  </button>
                </div>
              </div>

              <div className="card-pad">
                {studioMode === "url" ? (
                  <>
                    <div className="field">
                      <label htmlFor="urlInput">Website URL</label>
                      <div className="url-row">
                        <input
                          id="urlInput"
                          className="input"
                          type="url"
                          placeholder="https://example.com/article"
                          value={urlInput}
                          onChange={(e) => setUrlInput(e.target.value)}
                          onKeyDown={(e) => e.key === "Enter" && handleFetchUrl()}
                        />
                        <button
                          type="button"
                          className="btn btn-seal"
                          onClick={() => handleFetchUrl()}
                          disabled={fetchingUrl}
                        >
                          {fetchingUrl ? "Loading..." : "Fetch"}
                        </button>
                      </div>
                    </div>

                    <div className="chip-row">
                      <span className="hint" style={{ fontWeight: 600 }}>Examples:</span>
                      <button
                        type="button"
                        className="chip"
                        onClick={() => handleFetchUrl("https://en.wikipedia.org/wiki/Java_(programming_language)")}
                      >
                        Java — Wikipedia
                      </button>
                      <button
                        type="button"
                        className="chip"
                        onClick={() => handleFetchUrl("https://example.com")}
                      >
                        example.com
                      </button>
                    </div>

                    <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.82rem", fontWeight: 600, marginBottom: 14, cursor: "pointer", color: "var(--ink-soft)" }}>
                      <input
                        type="checkbox"
                        checked={includeWebImages}
                        onChange={(e) => setIncludeWebImages(e.target.checked)}
                      />
                      Include images
                    </label>

                    {urlError && <div className="alert-err">{urlError}</div>}
                  </>
                ) : (
                  <>
                    <div className="field">
                      <label htmlFor="imgTitle">Document Title</label>
                      <input
                        id="imgTitle"
                        className="input"
                        type="text"
                        value={imagesTitle}
                        onChange={(e) => setImagesTitle(e.target.value)}
                        placeholder="Image Collection"
                      />
                    </div>

                    <div
                      className={`dropzone ${dragOver ? "dragover" : ""}`}
                      onClick={() => fileInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragOver(true);
                      }}
                      onDragLeave={() => setDragOver(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragOver(false);
                        handleFilesSelected(e.dataTransfer.files);
                      }}
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        multiple
                        hidden
                        onChange={(e) => handleFilesSelected(e.target.files)}
                      />
                      <div style={{ fontWeight: 700, fontSize: "0.92rem", color: "var(--ink)" }}>
                        Drop PNG, JPG or WEBP images
                      </div>
                      <div className="hint" style={{ marginTop: 4 }}>or click to select files</div>
                    </div>

                    {images.length > 0 && (
                      <div className="img-grid">
                        {images.map((img, i) => (
                          <div key={img.id} className="img-tile">
                            <img src={img.dataUrl} alt={img.name} />
                            <div className="img-tile-bar">
                              <span style={{ fontWeight: 700 }}>#{i + 1}</span>
                              <div style={{ display: "flex", gap: 3 }}>
                                <button type="button" className="mini-btn" onClick={() => moveImage(i, -1)} aria-label="Move left">←</button>
                                <button type="button" className="mini-btn" onClick={() => moveImage(i, 1)} aria-label="Move right">→</button>
                                <button type="button" className="mini-btn" onClick={() => removeImage(img.id)} aria-label="Remove image">×</button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                )}

                <div style={{ borderTop: "1px solid var(--line)", paddingTop: 14, marginTop: 4 }}>
                  <div className="field">
                    <label htmlFor="pdfFilename">Filename</label>
                    <input
                      id="pdfFilename"
                      className="input"
                      type="text"
                      value={filename}
                      onChange={(e) => setFilename(e.target.value)}
                      placeholder="vellum-document"
                    />
                  </div>

                  <div className="grid-2">
                    <div className="field">
                      <label htmlFor="pdfSize">Page Size</label>
                      <select id="pdfSize" className="select" value={pageSize} onChange={(e) => setPageSize(e.target.value)}>
                        <option value="a4">A4 (210 × 297 mm)</option>
                        <option value="letter">US Letter</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="pdfOrient">Orientation</label>
                      <select id="pdfOrient" className="select" value={orientation} onChange={(e) => setOrientation(e.target.value)}>
                        <option value="portrait">Portrait</option>
                        <option value="landscape">Landscape</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid-2">
                    <div className="field">
                      <label htmlFor="pdfMargin">Margins</label>
                      <select id="pdfMargin" className="select" value={margin} onChange={(e) => setMargin(e.target.value)}>
                        <option value="narrow">Narrow (10 mm)</option>
                        <option value="normal">Normal (16 mm)</option>
                        <option value="wide">Wide (24 mm)</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="pdfTheme">Typography</label>
                      <select id="pdfTheme" className="select" value={theme} onChange={(e) => setTheme(e.target.value)}>
                        <option value="modern">Modern Sans</option>
                        <option value="editorial">Editorial Serif</option>
                        <option value="minimal">Minimal Clean</option>
                      </select>
                    </div>
                  </div>

                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.82rem", fontWeight: 600, cursor: "pointer", color: "var(--ink-soft)" }}>
                    <input
                      type="checkbox"
                      checked={includeFooter}
                      onChange={(e) => setIncludeFooter(e.target.checked)}
                    />
                    Add page numbers &amp; footer
                  </label>
                </div>

                <div className="studio-cta">
                  <button
                    type="button"
                    className="btn btn-seal"
                    onClick={handleDownloadPdf}
                    disabled={exporting}
                  >
                    {exporting ? `Preparing... ${exportProgress}%` : "Download PDF"}
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
                    Print
                  </button>
                </div>
              </div>
            </section>

            {/* Right Document Preview Sheet (FIXED: natural height, zero spill!) */}
            <section className="card">
              <div className="card-head">
                <h3>Document Preview</h3>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className="tag tag-neutral">{pageSize.toUpperCase()} • {orientation}</span>
                  {(studioMode === "url" ? Boolean(webDoc) : images.length > 0) && (
                    <span className="tag tag-sage">Ready</span>
                  )}
                </div>
              </div>

              <div className="preview-stage">
                <article
                  className={`paper theme-${theme} ${orientation === "landscape" ? "landscape" : ""}`}
                  style={{ padding: marginPx(margin) }}
                >
                  {studioMode === "url" ? (
                    webDoc ? (
                      <>
                        <div className="paper-head">
                          <h2 className="paper-title">{webDoc.title}</h2>
                          <p className="paper-sub">{webDoc.url}</p>
                        </div>

                        {visibleWebBlocks.map((b, idx) => {
                          if (b.tag === "img") {
                            const refParam = webDoc.url ? `&ref=${encodeURIComponent(webDoc.url)}` : "";
                            return (
                              <figure key={idx} className="paper-img-wrap">
                                <img
                                  src={`/api/proxy-image?url=${encodeURIComponent(b.src)}${refParam}`}
                                  alt={b.alt || "Article image"}
                                  loading="lazy"
                                />
                                {b.alt && <figcaption className="paper-cap">{b.alt}</figcaption>}
                              </figure>
                            );
                          }
                          if (b.tag === "h1") return <h3 key={idx} className="paper-h1">{b.text}</h3>;
                          if (b.tag === "h2") return <h4 key={idx} className="paper-h2">{b.text}</h4>;
                          if (b.tag === "h3") return <h5 key={idx} className="paper-h3">{b.text}</h5>;
                          if (b.tag === "li") return <div key={idx} className="paper-li">• {b.text}</div>;
                          if (b.tag === "code") return <pre key={idx} className="paper-code">{b.text}</pre>;
                          if (b.tag === "blockquote") {
                            return (
                              <blockquote
                                key={idx}
                                className="paper-p"
                                style={{ borderLeft: "3px solid var(--seal)", paddingLeft: 12, fontStyle: "italic", color: "var(--ink-soft)" }}
                              >
                                {b.text}
                              </blockquote>
                            );
                          }
                          return <p key={idx} className="paper-p">{b.text}</p>;
                        })}

                        {includeFooter && (
                          <div className="paper-foot">
                            <span>Created with Vellum</span>
                            <span>{pageSize.toUpperCase()} Preview</span>
                          </div>
                        )}
                      </>
                    ) : (
                      <div className="paper-empty">
                        <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
                          <VellumLogo size={48} />
                        </div>
                        <div style={{ fontWeight: 700, fontSize: "1rem", color: "var(--ink)", marginBottom: 6 }}>
                          Paste a link to begin
                        </div>
                        <div>Enter a public URL on the left and click <strong>Fetch</strong> to preview a clean, readable PDF.</div>
                      </div>
                    )
                  ) : images.length > 0 ? (
                    <>
                      <div className="paper-head">
                        <h2 className="paper-title">{imagesTitle || "Image Collection"}</h2>
                        <p className="paper-sub">{images.length} page(s) • One image per page</p>
                      </div>
                      {images.map((img, i) => (
                        <figure key={img.id} className="paper-img-wrap">
                          <img src={img.dataUrl} alt={img.name} />
                          <figcaption className="paper-cap">
                            Page {i + 1} — {img.name}
                          </figcaption>
                        </figure>
                      ))}
                      {includeFooter && (
                        <div className="paper-foot">
                          <span>{imagesTitle || "Vellum"}</span>
                          <span>{images.length} page(s)</span>
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="paper-empty">
                      <div style={{ display: "flex", justifyContent: "center", marginBottom: 14 }}>
                        <VellumLogo size={48} />
                      </div>
                      <div style={{ fontWeight: 700, fontSize: "1rem", color: "var(--ink)", marginBottom: 6 }}>
                        No images added yet
                      </div>
                      <div>Drop PNG, JPG or WEBP files on the left to build your PDF.</div>
                    </div>
                  )}
                </article>
              </div>
            </section>
          </div>
        )}

        {/* ===================== 3. HISTORY ===================== */}
        {view === "history" && (
          <section className="card">
            <div className="card-head">
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", flex: 1 }}>
                <input
                  className="input"
                  style={{ maxWidth: 320, padding: "8px 12px" }}
                  type="search"
                  placeholder="Search filename or URL..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                <div className="seg-tabs">
                  {["ALL", "URL", "IMAGES"].map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`seg-tab ${modeFilter === f ? "active" : ""}`}
                      style={{ padding: "5px 12px", fontSize: "0.78rem" }}
                      onClick={() => setModeFilter(f)}
                    >
                      {f === "ALL" ? "All" : f === "URL" ? "Webpage" : "Images"}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="tag tag-neutral">{filteredHistory.length} items</span>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={exportsList.length === 0}
                  onClick={handleClearAllExports}
                >
                  Clear All
                </button>
              </div>
            </div>

            {filteredHistory.length === 0 ? (
              <div className="card-pad" style={{ textAlign: "center", padding: "56px 20px", color: "var(--ink-muted)" }}>
                <div style={{ fontWeight: 700, fontSize: "0.96rem", marginBottom: 6 }}>No documents found</div>
                <div style={{ fontSize: "0.84rem", marginBottom: 14 }}>
                  {exportsList.length === 0 ? "PDFs you create in Studio will be listed here." : "Try clearing your search or filter."}
                </div>
                <button type="button" className="btn btn-seal btn-sm" onClick={() => setView("studio")}>
                  Open Studio
                </button>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Filename</th>
                      <th>Source</th>
                      <th>Pages</th>
                      <th>Layout</th>
                      <th>Link</th>
                      <th>Date</th>
                      <th style={{ textAlign: "right" }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredHistory.map((item) => (
                      <tr key={item.id}>
                        <td style={{ fontWeight: 700 }}>{item.filename}</td>
                        <td>
                          <span className={`tag ${String(item.mode).toUpperCase().includes("URL") ? "tag-seal" : "tag-sage"}`}>
                            {item.mode}
                          </span>
                        </td>
                        <td style={{ fontVariantNumeric: "tabular-nums" }}>{item.pages}</td>
                        <td style={{ color: "var(--ink-soft)" }}>{item.pageSize}</td>
                        <td style={{ maxWidth: 240, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                          {item.sourceUrl ? (
                            <a
                              href={item.sourceUrl}
                              target="_blank"
                              rel="noreferrer"
                              style={{ color: "var(--seal)", fontWeight: 600 }}
                              title={item.sourceUrl}
                            >
                              {item.sourceUrl}
                            </a>
                          ) : (
                            <span style={{ color: "var(--ink-muted)" }}>—</span>
                          )}
                        </td>
                        <td style={{ color: "var(--ink-muted)", whiteSpace: "nowrap" }}>{formatDate(item.createdAt)}</td>
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={() => handleDeleteExport(item.id)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ===================== 4. PROFILE (Zero DB clutter) ===================== */}
        {view === "profile" && (
          <>
            {!user ? (
              <section className="card" style={{ maxWidth: 580, margin: "24px auto", textAlign: "center" }}>
                <div className="card-pad" style={{ padding: "44px 32px" }}>
                  <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
                    <VellumLogo size={52} />
                  </div>
                  <h2 style={{ margin: "0 0 8px", fontSize: "1.45rem", fontWeight: 800 }}>Sign in to Vellum</h2>
                  <p style={{ margin: "0 0 22px", color: "var(--ink-soft)", fontSize: "0.92rem" }}>
                    Save your personal PDF defaults, customize your profile, and keep your export history across sessions.
                  </p>
                  <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                    <button type="button" className="btn btn-seal" onClick={() => setAuthModal("register")}>
                      Create Account
                    </button>
                    <button type="button" className="btn btn-ghost" onClick={() => setAuthModal("login")}>
                      Sign In
                    </button>
                  </div>
                </div>
              </section>
            ) : (
              <>
                <section className="profile-banner">
                  <div className="pb-left">
                    <div className="pb-av" style={{ background: profAccent || user.accent || "#c2553a" }}>
                      {getInitials(user.name)}
                    </div>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                        <h2 style={{ margin: 0, fontSize: "1.5rem", fontWeight: 800 }}>{user.name}</h2>
                        <span className="tag" style={{ background: "rgba(255,255,255,0.14)", color: "#fff", border: "1px solid rgba(255,255,255,0.22)" }}>
                          {user.role || "Developer"}
                        </span>
                      </div>
                      <div style={{ color: "#d4dcd9", fontSize: "0.88rem", marginTop: 3 }}>{user.email}</div>
                      <div style={{ color: "#9eb0aa", fontSize: "0.78rem", marginTop: 4 }}>
                        Joined {formatShortDate(user.createdAt)} • {stats.total} document(s)
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn"
                    style={{ background: "rgba(255,255,255,0.1)", color: "#fff", border: "1px solid rgba(255,255,255,0.24)" }}
                    onClick={handleLogout}
                  >
                    Sign Out
                  </button>
                </section>

                <div className="profile-grid">
                  <div className="card">
                    <div className="card-head">
                      <h3>Profile &amp; PDF Defaults</h3>
                    </div>
                    <form className="card-pad" onSubmit={handleSaveProfile}>
                      <div className="grid-2">
                        <div className="field">
                          <label htmlFor="profName">Full Name</label>
                          <input id="profName" className="input" value={profName} onChange={(e) => setProfName(e.target.value)} required />
                        </div>
                        <div className="field">
                          <label htmlFor="profRole">Role</label>
                          <select id="profRole" className="select" value={profRole} onChange={(e) => setProfRole(e.target.value)}>
                            <option value="Developer">Developer</option>
                            <option value="Student">Student</option>
                            <option value="Designer">Designer</option>
                            <option value="Researcher">Researcher</option>
                            <option value="Freelancer">Freelancer</option>
                          </select>
                        </div>
                      </div>

                      <div className="field">
                        <label htmlFor="profBio">Bio</label>
                        <textarea
                          id="profBio"
                          className="input"
                          rows={2}
                          placeholder="Short note about you..."
                          value={profBio}
                          onChange={(e) => setProfBio(e.target.value)}
                          maxLength={220}
                        />
                      </div>

                      <div className="field">
                        <label>Avatar Color</label>
                        <div style={{ display: "flex", gap: 8 }}>
                          {ACCENT_COLORS.map((hex) => (
                            <button
                              key={hex}
                              type="button"
                              onClick={() => setProfAccent(hex)}
                              aria-label={`Select color ${hex}`}
                              style={{
                                width: 28,
                                height: 28,
                                borderRadius: "50%",
                                background: hex,
                                border: profAccent === hex ? "3px solid var(--ink)" : "2px solid var(--line)",
                                cursor: "pointer"
                              }}
                            />
                          ))}
                        </div>
                      </div>

                      <div style={{ borderTop: "1px solid var(--line)", marginTop: 14, paddingTop: 14 }}>
                        <div style={{ fontWeight: 700, fontSize: "0.86rem", marginBottom: 10 }}>Default Studio Settings</div>
                        <div className="grid-2">
                          <div className="field">
                            <label htmlFor="defPageSize">Page Size</label>
                            <select id="defPageSize" className="select" value={defPageSize} onChange={(e) => setDefPageSize(e.target.value)}>
                              <option value="a4">A4</option>
                              <option value="letter">US Letter</option>
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor="defOrient">Orientation</label>
                            <select id="defOrient" className="select" value={defOrientation} onChange={(e) => setDefOrientation(e.target.value)}>
                              <option value="portrait">Portrait</option>
                              <option value="landscape">Landscape</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid-2">
                          <div className="field">
                            <label htmlFor="defMargin">Margins</label>
                            <select id="defMargin" className="select" value={defMargin} onChange={(e) => setDefMargin(e.target.value)}>
                              <option value="narrow">Narrow</option>
                              <option value="normal">Normal</option>
                              <option value="wide">Wide</option>
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor="defTheme">Typography</label>
                            <select id="defTheme" className="select" value={defTheme} onChange={(e) => setDefTheme(e.target.value)}>
                              <option value="modern">Modern Sans</option>
                              <option value="editorial">Editorial Serif</option>
                              <option value="minimal">Minimal Clean</option>
                            </select>
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginBottom: 16 }}>
                          <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: "0.82rem", fontWeight: 600 }}>
                            <input type="checkbox" checked={defFooter} onChange={(e) => setDefFooter(e.target.checked)} />
                            Include page footer
                          </label>
                          <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: "0.82rem", fontWeight: 600 }}>
                            <input type="checkbox" checked={defImages} onChange={(e) => setDefImages(e.target.checked)} />
                            Include images by default
                          </label>
                        </div>
                      </div>

                      <button type="submit" className="btn btn-seal" disabled={savingProfile}>
                        {savingProfile ? "Saving..." : "Save Changes"}
                      </button>
                    </form>
                  </div>

                  <div className="card">
                    <div className="card-head">
                      <h3>Change Password</h3>
                    </div>
                    <form className="card-pad" onSubmit={handleChangePassword}>
                      <div className="field">
                        <label htmlFor="curPass">Current Password</label>
                        <input id="curPass" className="input" type="password" value={curPass} onChange={(e) => setCurPass(e.target.value)} required />
                      </div>
                      <div className="field">
                        <label htmlFor="newPass">New Password (min 6 chars)</label>
                        <input id="newPass" className="input" type="password" value={newPass} onChange={(e) => setNewPass(e.target.value)} required />
                      </div>
                      <button type="submit" className="btn btn-ink" disabled={savingPass}>
                        {savingPass ? "Updating..." : "Update Password"}
                      </button>
                    </form>
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </main>

      {authModal && (
        <AuthModal
          initialMode={authModal}
          onClose={() => setAuthModal(null)}
          onSuccess={handleAuthSuccess}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
