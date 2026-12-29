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
  { id: "overview", label: "Home" },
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
  const [showLoader, setShowLoader] = useState(false);
  const [loaderLeaving, setLoaderLeaving] = useState(false);
  const [loaderText, setLoaderText] = useState("Getting things ready...");
  const loaderTimers = useRef([]);

  // Auth state
  const [user, setUser] = useState(null);
  const [authModal, setAuthModal] = useState(null);
  const [pendingAction, setPendingAction] = useState(null);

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

  const [imagesTitle, setImagesTitle] = useState("My Photos");
  const [images, setImages] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const fileInputRef = useRef(null);

  // PDF settings
  const [filename, setFilename] = useState("my-pdf");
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

  // Direct redirect to Sign Up / Sign In whenever logged-out user opens Studio / History / Profile
  const goToProtected = (targetView, targetStudioMode) => {
    if (!user) {
      setPendingAction({ view: targetView, mode: targetStudioMode || null });
      setAuthModal("register");
      return;
    }
    if (targetStudioMode) setStudioMode(targetStudioMode);
    setView(targetView);
  };

  // Require signup/signin before uploading photos or loading a link
  const requireAuth = (msg = "Please sign up or sign in first.") => {
    if (!user) {
      showToast(msg);
      setAuthModal("register");
      return false;
    }
    return true;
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

  const loadUserExports = async () => {
    try {
      const res = await fetch("/api/exports");
      const data = await res.json();
      setExportsList(Array.isArray(data.exports) ? data.exports : []);
    } catch {
      setExportsList([]);
    }
  };

  const triggerRedirectLoader = (nextView, nextMode, message = "Getting things ready...") => {
    loaderTimers.current.forEach((t) => clearTimeout(t));
    loaderTimers.current = [];
    setLoaderText(message);
    setLoaderLeaving(false);
    setShowLoader(true);
    const fadeT = setTimeout(() => setLoaderLeaving(true), 4600);
    const doneT = setTimeout(() => {
      setShowLoader(false);
      setLoaderLeaving(false);
    }, 5000);
    loaderTimers.current = [fadeT, doneT];
    if (nextMode) setStudioMode(nextMode);
    if (nextView) setView(nextView);
  };

  useEffect(() => {
    return () => {
      loaderTimers.current.forEach((t) => clearTimeout(t));
    };
  }, []);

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
          setExportsList([]);
          try {
            localStorage.removeItem(GUEST_STORAGE_KEY);
          } catch {
            // ignore
          }
        }
      } catch {
        setExportsList([]);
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
    const imgCount = exportsList.filter((e) => String(e.mode).toUpperCase().includes("IMG") || String(e.mode).toUpperCase().includes("IMAGE") || String(e.mode).toUpperCase().includes("PHOTO")).length;
    const a4Count = exportsList.filter((e) => String(e.pageSize).toLowerCase().includes("a4")).length;
    const letterCount = exportsList.filter((e) => String(e.pageSize).toLowerCase().includes("letter")).length;
    return { total, totalPages, urlCount, imgCount, a4Count, letterCount };
  }, [exportsList]);

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return exportsList.filter((e) => {
      const modeUpper = String(e.mode || "").toUpperCase();
      if (modeFilter === "URL" && !modeUpper.includes("URL")) return false;
      if (modeFilter === "IMAGES" && !modeUpper.includes("IMG") && !modeUpper.includes("IMAGE") && !modeUpper.includes("PHOTO")) return false;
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
    if (pendingAction) {
      const targetView = pendingAction.view;
      const targetMode = pendingAction.mode;
      setPendingAction(null);
      const label =
        targetView === "studio"
          ? "Opening PDF Studio..."
          : targetView === "history"
          ? "Loading your history..."
          : "Opening your profile...";
      triggerRedirectLoader(targetView, targetMode, label);
    } else {
      triggerRedirectLoader("overview", null, "Signing you in...");
    }
    showToast(message);
  };

  const handleLogout = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    setUser(null);
    setExportsList([]);
    setWebDoc(null);
    setImages([]);
    setView("overview");
    showToast("Signed out.");
  };

  const handleFetchUrl = async (overrideUrl) => {
    if (!requireAuth("Please sign up or sign in to use a website link.")) return;

    const target = (typeof overrideUrl === "string" ? overrideUrl : urlInput).trim();
    if (!target) {
      setUrlError("Please enter a website link.");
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
      if (res.status === 401) {
        setAuthModal("register");
        setUrlError(data.error || "Please sign up or sign in first.");
        return;
      }
      if (!res.ok) {
        setUrlError(data.error || "Could not load this website.");
        return;
      }
      setWebDoc(data);
      const cleanName = (data.title || data.hostname || "my-pdf")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
        .slice(0, 48);
      if (cleanName) setFilename(cleanName);
      showToast("Ready to download.");
    } catch {
      setUrlError("Something went wrong. Please try again.");
    } finally {
      setFetchingUrl(false);
    }
  };

  const handleFilesSelected = (fileList) => {
    if (!requireAuth("Please sign up or sign in to upload photos.")) return;

    const valid = Array.from(fileList || []).filter((f) => /^image\/(png|jpe?g|webp)$/i.test(f.type));
    if (!valid.length) {
      showToast("Please pick PNG, JPG, or WEBP photos.");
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
    if (!user) return;
    try {
      const res = await fetch("/api/exports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(entry)
      });
      if (res.ok) {
        const data = await res.json();
        setExportsList((prev) => [data.entry, ...prev]);
      }
    } catch {
      // ignore save error
    }
  };

  const handleDownloadPdf = async () => {
    if (!requireAuth("Please sign up or sign in to download a PDF.")) return;

    if (studioMode === "url") {
      if (!webDoc || !webDoc.blocks?.length) {
        showToast("Load a website link first.");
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
        showToast(`Downloaded ${res.filename}`);
      } catch {
        showToast("Could not make PDF. Please try again.");
      } finally {
        setExporting(false);
        setExportProgress(0);
      }
    } else {
      if (!images.length) {
        showToast("Add at least one photo first.");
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
          mode: "Photos",
          pages: res.pages,
          pageSize: `${pageSize.toUpperCase()} • ${orientation}`,
          sourceUrl: ""
        });
        showToast(`Downloaded ${res.filename}`);
      } catch {
        showToast("Could not make PDF.");
      } finally {
        setExporting(false);
        setExportProgress(0);
      }
    }
  };

  const handleDeleteExport = async (id) => {
    if (!user) return;
    try {
      await fetch(`/api/exports?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      setExportsList((prev) => prev.filter((e) => e.id !== id));
      showToast("Deleted.");
    } catch {
      showToast("Could not delete item.");
    }
  };

  const handleClearAllExports = async () => {
    if (!user || !exportsList.length) return;
    try {
      await fetch("/api/exports", { method: "DELETE" });
      setExportsList([]);
      showToast("History cleared.");
    } catch {
      showToast("Could not clear history.");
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
        showToast(data.error || "Could not save changes.");
        return;
      }
      setUser(data.user);
      syncUserIntoForms(data.user);
      showToast("Settings saved.");
    } catch {
      showToast("Something went wrong.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!curPass || newPass.length < 6) {
      showToast("Use at least 6 characters for new password.");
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
        showToast(data.error || "Could not change password.");
        return;
      }
      setCurPass("");
      setNewPass("");
      showToast("Password changed.");
    } catch {
      showToast("Something went wrong.");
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
    <>
      {showLoader && (
        <div
          className={`v-loader ${loaderLeaving ? "leaving" : ""}`}
          role="status"
          aria-live="polite"
          aria-label="Loading Vellum"
        >
          <div className="v-loader-inner">
            <div className="v-loader-logo">
              <VellumLogo size={64} />
            </div>
            <div className="brand-word" style={{ fontSize: "1.9rem", marginTop: 14 }}>
              Vellum<span className="brand-dot">.</span>
            </div>
            <div className="v-loader-sub">{loaderText}</div>
            <div className="v-loader-bar">
              <div className="v-loader-fill" />
            </div>
          </div>
        </div>
      )}
      <div className="v-shell">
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
                onClick={() => (item.id === "overview" ? setView("overview") : goToProtected(item.id))}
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
              onClick={() => goToProtected("studio")}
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
        {/* ===================== 1. HOME (OVERVIEW) ===================== */}
        {view === "overview" && (
          <>
            <section className="hero-sheet">
              <div>
                <div className="hero-eyebrow">
                  <span style={{ width: 6, height: 6, borderRadius: "50%", background: "var(--seal)" }} />
                  Simple PDF Maker
                </div>
                <h1 className="hero-title">
                  {firstName
                    ? `Hi ${firstName}, ready to make a PDF?`
                    : "Turn any website or photo into a clean PDF."}
                </h1>
                <p className="hero-sub">
                  Paste a website link or add your photos to make a neat, easy-to-read PDF in seconds.
                  {!user && " Sign up first to upload photos or add links."}
                </p>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="btn btn-ink"
                    onClick={() => goToProtected("studio", "url")}
                  >
                    Website to PDF
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => goToProtected("studio", "images")}
                  >
                    Photos to PDF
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
                <div className="metric-label">Total PDFs</div>
                <div className="metric-val">{stats.total}</div>
                <div className="metric-foot">PDFs made so far</div>
              </div>
              <div className="metric-card m-seal">
                <div className="metric-label">Total Pages</div>
                <div className="metric-val">{stats.totalPages}</div>
                <div className="metric-foot">Pages saved</div>
              </div>
              <div className="metric-card m-sage">
                <div className="metric-label">From Links</div>
                <div className="metric-val">{stats.urlCount}</div>
                <div className="metric-foot">Website PDFs</div>
              </div>
              <div className="metric-card m-ochre">
                <div className="metric-label">From Photos</div>
                <div className="metric-val">{stats.imgCount}</div>
                <div className="metric-foot">Photo PDFs</div>
              </div>
            </section>

            <section className="overview-mid">
              <div className="card">
                <div className="card-head">
                  <h3>PDF Summary</h3>
                  <span className="tag tag-neutral">{stats.total} total</span>
                </div>
                <div className="card-pad">
                  <div className="mix-bars">
                    <div className="mix-row">
                      <span>Website PDFs</span>
                      <div className="mix-track">
                        <div className="mix-fill" style={{ width: `${Math.round((stats.urlCount / maxBar) * 100)}%`, background: "var(--seal)" }} />
                      </div>
                      <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{stats.urlCount}</span>
                    </div>
                    <div className="mix-row">
                      <span>Photo PDFs</span>
                      <div className="mix-track">
                        <div className="mix-fill" style={{ width: `${Math.round((stats.imgCount / maxBar) * 100)}%`, background: "var(--sage)" }} />
                      </div>
                      <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{stats.imgCount}</span>
                    </div>
                    <div className="mix-row">
                      <span>A4 Size</span>
                      <div className="mix-track">
                        <div className="mix-fill" style={{ width: `${Math.round((stats.a4Count / maxBar) * 100)}%`, background: "var(--ink)" }} />
                      </div>
                      <span style={{ textAlign: "right", fontVariantNumeric: "tabular-nums" }}>{stats.a4Count}</span>
                    </div>
                    <div className="mix-row">
                      <span>Letter Size</span>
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
                  <h3>Quick Actions</h3>
                </div>
                <div className="card-pad">
                  <div className="launch-list">
                    <button
                      type="button"
                      className="launch-item"
                      onClick={() => goToProtected("studio", "url")}
                    >
                      <div>
                        <strong>Website to PDF</strong>
                        <span>Turn any link into a PDF</span>
                      </div>
                      <span>→</span>
                    </button>
                    <button
                      type="button"
                      className="launch-item"
                      onClick={() => goToProtected("studio", "images")}
                    >
                      <div>
                        <strong>Photos to PDF</strong>
                        <span>Put your photos in one PDF</span>
                      </div>
                      <span>→</span>
                    </button>
                    <button
                      type="button"
                      className="launch-item"
                      onClick={() => goToProtected("profile")}
                    >
                      <div>
                        <strong>My Profile</strong>
                        <span>Save your PDF settings</span>
                      </div>
                      <span>→</span>
                    </button>
                  </div>
                </div>
              </div>
            </section>

            <section className="card">
              <div className="card-head">
                <h3>Recent PDFs</h3>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => goToProtected("history")}>
                  See All →
                </button>
              </div>
              {exportsList.length === 0 ? (
                <div className="card-pad" style={{ textAlign: "center", padding: "40px 20px", color: "var(--ink-muted)" }}>
                  <p style={{ margin: "0 0 12px", fontWeight: 600 }}>No PDFs yet.</p>
                  <button
                    type="button"
                    className="btn btn-seal btn-sm"
                    onClick={() => {
                      if (!user) setAuthModal("register");
                      else setView("studio");
                    }}
                  >
                    {user ? "Make Your First PDF" : "Sign Up to Start"}
                  </button>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Type</th>
                        <th>Pages</th>
                        <th>Size</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {exportsList.slice(0, 5).map((item) => (
                        <tr key={item.id}>
                          <td style={{ fontWeight: 700 }}>{item.filename}</td>
                          <td>
                            <span className={`tag ${String(item.mode).toUpperCase().includes("URL") ? "tag-seal" : "tag-sage"}`}>
                              {String(item.mode).toUpperCase().includes("URL") ? "Website" : "Photos"}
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
        {view === "studio" && user && (
          <div className="studio-layout">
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
                    Website
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={studioMode === "images"}
                    className={`seg-tab ${studioMode === "images" ? "active" : ""}`}
                    onClick={() => setStudioMode("images")}
                  >
                    Photos
                  </button>
                </div>
              </div>

              <div className="card-pad">
                {studioMode === "url" ? (
                  <>
                    <div className="field">
                      <label htmlFor="urlInput">Website Link</label>
                      <div className="url-row">
                        <input
                          id="urlInput"
                          className="input"
                          type="url"
                          placeholder="https://example.com"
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
                          {fetchingUrl ? "Loading..." : "Load"}
                        </button>
                      </div>
                    </div>

                    <div className="chip-row">
                      <span className="hint" style={{ fontWeight: 600 }}>Try:</span>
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
                      Keep website photos
                    </label>

                    {urlError && <div className="alert-err">{urlError}</div>}
                  </>
                ) : (
                  <>
                    <div className="field">
                      <label htmlFor="imgTitle">PDF Title</label>
                      <input
                        id="imgTitle"
                        className="input"
                        type="text"
                        value={imagesTitle}
                        onChange={(e) => setImagesTitle(e.target.value)}
                        placeholder="My Photos"
                      />
                    </div>

                    <div
                      className={`dropzone ${dragOver ? "dragover" : ""}`}
                      onClick={() => {
                        if (!requireAuth("Please sign up or sign in to upload photos.")) return;
                        fileInputRef.current?.click();
                      }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (user) setDragOver(true);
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
                        disabled={!user}
                        onChange={(e) => handleFilesSelected(e.target.files)}
                      />
                      <div style={{ fontWeight: 700, fontSize: "0.92rem", color: "var(--ink)" }}>
                        {user ? "Add PNG, JPG, or WEBP photos" : "Sign up to upload photos"}
                      </div>
                      <div className="hint" style={{ marginTop: 4 }}>
                        {user ? "Drop photos here or click to pick files" : "Click to create a free account first"}
                      </div>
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
                                <button type="button" className="mini-btn" onClick={() => removeImage(img.id)} aria-label="Remove photo">×</button>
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
                    <label htmlFor="pdfFilename">File Name</label>
                    <input
                      id="pdfFilename"
                      className="input"
                      type="text"
                      value={filename}
                      onChange={(e) => setFilename(e.target.value)}
                      placeholder="my-pdf"
                    />
                  </div>

                  <div className="grid-2">
                    <div className="field">
                      <label htmlFor="pdfSize">Page Size</label>
                      <select id="pdfSize" className="select" value={pageSize} onChange={(e) => setPageSize(e.target.value)}>
                        <option value="a4">A4</option>
                        <option value="letter">Letter</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="pdfOrient">Layout</label>
                      <select id="pdfOrient" className="select" value={orientation} onChange={(e) => setOrientation(e.target.value)}>
                        <option value="portrait">Portrait</option>
                        <option value="landscape">Landscape</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid-2">
                    <div className="field">
                      <label htmlFor="pdfMargin">Spacing</label>
                      <select id="pdfMargin" className="select" value={margin} onChange={(e) => setMargin(e.target.value)}>
                        <option value="narrow">Small</option>
                        <option value="normal">Normal</option>
                        <option value="wide">Wide</option>
                      </select>
                    </div>
                    <div className="field">
                      <label htmlFor="pdfTheme">Text Style</label>
                      <select id="pdfTheme" className="select" value={theme} onChange={(e) => setTheme(e.target.value)}>
                        <option value="modern">Clean</option>
                        <option value="editorial">Classic</option>
                        <option value="minimal">Simple</option>
                      </select>
                    </div>
                  </div>

                  <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.82rem", fontWeight: 600, cursor: "pointer", color: "var(--ink-soft)" }}>
                    <input
                      type="checkbox"
                      checked={includeFooter}
                      onChange={(e) => setIncludeFooter(e.target.checked)}
                    />
                    Add page numbers
                  </label>
                </div>

                <div className="studio-cta">
                  <button
                    type="button"
                    className="btn btn-seal"
                    onClick={handleDownloadPdf}
                    disabled={exporting}
                  >
                    {exporting ? `Making PDF... ${exportProgress}%` : "Download PDF"}
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      if (!requireAuth("Please sign up or sign in to print a PDF.")) return;
                      window.print();
                    }}
                  >
                    Print
                  </button>
                </div>
              </div>
            </section>

            {/* Right Live Preview */}
            <section className="card">
              <div className="card-head">
                <h3>PDF Preview</h3>
                <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <span className="tag tag-neutral">{pageSize.toUpperCase()} • {orientation}</span>
                  {user && (studioMode === "url" ? Boolean(webDoc) : images.length > 0) && (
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
                                  alt={b.alt || "Website photo"}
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
                          {user ? "Paste a link to start" : "Sign up to make a PDF"}
                        </div>
                        <div>
                          {user
                            ? "Add a website link on the left and click Load to see your PDF here."
                            : "Create a free account first, then paste any link to see your PDF preview."}
                        </div>
                      </div>
                    )
                  ) : images.length > 0 ? (
                    <>
                      <div className="paper-head">
                        <h2 className="paper-title">{imagesTitle || "My Photos"}</h2>
                        <p className="paper-sub">{images.length} page(s) • One photo per page</p>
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
                        {user ? "No photos added yet" : "Sign up to upload photos"}
                      </div>
                      <div>
                        {user
                          ? "Add PNG, JPG, or WEBP photos on the left to build your PDF."
                          : "Create a free account first to upload photos and download a PDF."}
                      </div>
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
                  placeholder="Search PDF name or link..."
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
                      {f === "ALL" ? "All" : f === "URL" ? "Website" : "Photos"}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <span className="tag tag-neutral">{filteredHistory.length} PDFs</span>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={!user || exportsList.length === 0}
                  onClick={handleClearAllExports}
                >
                  Clear All
                </button>
              </div>
            </div>

            {!user ? (
              <div className="card-pad" style={{ textAlign: "center", padding: "56px 20px", color: "var(--ink-muted)" }}>
                <div style={{ fontWeight: 700, fontSize: "0.96rem", color: "var(--ink)", marginBottom: 6 }}>
                  Sign up to save your PDF history
                </div>
                <div style={{ fontSize: "0.84rem", marginBottom: 14 }}>
                  All PDFs you make will show up here after you sign in.
                </div>
                <button type="button" className="btn btn-seal btn-sm" onClick={() => setAuthModal("register")}>
                  Sign Up
                </button>
              </div>
            ) : filteredHistory.length === 0 ? (
              <div className="card-pad" style={{ textAlign: "center", padding: "56px 20px", color: "var(--ink-muted)" }}>
                <div style={{ fontWeight: 700, fontSize: "0.96rem", marginBottom: 6 }}>No PDFs found</div>
                <div style={{ fontSize: "0.84rem", marginBottom: 14 }}>
                  {exportsList.length === 0 ? "PDFs you make in Studio will appear here." : "Try another search word."}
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
                      <th>Name</th>
                      <th>Type</th>
                      <th>Pages</th>
                      <th>Size</th>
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
                            {String(item.mode).toUpperCase().includes("URL") ? "Website" : "Photos"}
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

        {/* ===================== 4. PROFILE ===================== */}
        {view === "profile" && (
          <>
            {!user ? (
              <section className="card" style={{ maxWidth: 540, margin: "24px auto", textAlign: "center" }}>
                <div className="card-pad" style={{ padding: "44px 32px" }}>
                  <div style={{ display: "flex", justifyContent: "center", marginBottom: 16 }}>
                    <VellumLogo size={52} />
                  </div>
                  <h2 style={{ margin: "0 0 8px", fontSize: "1.45rem", fontWeight: 800 }}>Sign in to Vellum</h2>
                  <p style={{ margin: "0 0 22px", color: "var(--ink-soft)", fontSize: "0.92rem" }}>
                    Create a free account to add links, upload photos, save your PDF settings, and view your history.
                  </p>
                  <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
                    <button type="button" className="btn btn-seal" onClick={() => setAuthModal("register")}>
                      Sign Up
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
                        Joined {formatShortDate(user.createdAt)} • {stats.total} PDF(s)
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
                      <h3>My Info &amp; PDF Settings</h3>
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
                        <label htmlFor="profBio">About You</label>
                        <textarea
                          id="profBio"
                          className="input"
                          rows={2}
                          placeholder="Write a short note..."
                          value={profBio}
                          onChange={(e) => setProfBio(e.target.value)}
                          maxLength={220}
                        />
                      </div>

                      <div className="field">
                        <label>Profile Color</label>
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
                        <div style={{ fontWeight: 700, fontSize: "0.86rem", marginBottom: 10 }}>Default PDF Settings</div>
                        <div className="grid-2">
                          <div className="field">
                            <label htmlFor="defPageSize">Page Size</label>
                            <select id="defPageSize" className="select" value={defPageSize} onChange={(e) => setDefPageSize(e.target.value)}>
                              <option value="a4">A4</option>
                              <option value="letter">Letter</option>
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor="defOrient">Layout</label>
                            <select id="defOrient" className="select" value={defOrientation} onChange={(e) => setDefOrientation(e.target.value)}>
                              <option value="portrait">Portrait</option>
                              <option value="landscape">Landscape</option>
                            </select>
                          </div>
                        </div>

                        <div className="grid-2">
                          <div className="field">
                            <label htmlFor="defMargin">Spacing</label>
                            <select id="defMargin" className="select" value={defMargin} onChange={(e) => setDefMargin(e.target.value)}>
                              <option value="narrow">Small</option>
                              <option value="normal">Normal</option>
                              <option value="wide">Wide</option>
                            </select>
                          </div>
                          <div className="field">
                            <label htmlFor="defTheme">Text Style</label>
                            <select id="defTheme" className="select" value={defTheme} onChange={(e) => setDefTheme(e.target.value)}>
                              <option value="modern">Clean</option>
                              <option value="editorial">Classic</option>
                              <option value="minimal">Simple</option>
                            </select>
                          </div>
                        </div>

                        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginBottom: 16 }}>
                          <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: "0.82rem", fontWeight: 600 }}>
                            <input type="checkbox" checked={defFooter} onChange={(e) => setDefFooter(e.target.checked)} />
                            Add page numbers
                          </label>
                          <label style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: "0.82rem", fontWeight: 600 }}>
                            <input type="checkbox" checked={defImages} onChange={(e) => setDefImages(e.target.checked)} />
                            Keep website photos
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
          onClose={() => {
            setAuthModal(null);
            setPendingAction(null);
          }}
          onSuccess={handleAuthSuccess}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
      </div>
    </>
  );
}
