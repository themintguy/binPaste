import { useEffect, useState, type FormEvent } from "react";
import { ApiError, createPaste, getPaste, type PasteResponse } from "./api";
import "./App.css";

function getPasteIdFromPath(pathname: string): string | null {
  const match = pathname.match(/^\/p\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
}

function CreatePasteView({
  onNavigate,
}: {
  onNavigate: (path: string) => void;
}) {
  const [content, setContent] = useState("");
  const [ttlSeconds, setTtlSeconds] = useState("");
  const [maxViews, setMaxViews] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdId, setCreatedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatedId(null);
    setCopied(false);

    if (!content.trim()) {
      setError("Please enter some text content.");
      return;
    }

    const payload: {
      content: string;
      ttl_seconds?: number;
      max_views?: number;
    } = { content };

    if (ttlSeconds.trim() !== "") {
      const parsedTtl = Number(ttlSeconds);
      if (!Number.isInteger(parsedTtl) || parsedTtl < 1) {
        setError("Expiration time must be a whole number >= 1 second.");
        return;
      }
      payload.ttl_seconds = parsedTtl;
    }

    if (maxViews.trim() !== "") {
      const parsedViews = Number(maxViews);
      if (!Number.isInteger(parsedViews) || parsedViews < 1) {
        setError("Max views must be a whole number >= 1.");
        return;
      }
      payload.max_views = parsedViews;
    }

    setSubmitting(true);
    try {
      const res = await createPaste(payload);
      setCreatedId(res.id);
      setContent("");
      setTtlSeconds("");
      setMaxViews("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create paste");
    } finally {
      setSubmitting(false);
    }
  }

  const shareUrl = createdId ? `${window.location.origin}/p/${createdId}` : "";

  async function handleCopyLink() {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <form className="card" onSubmit={handleSubmit}>
      <label className="field">
        <span className="label">Paste Content</span>
        <textarea
          className="textarea"
          rows={12}
          placeholder="Paste your text or code here..."
          value={content}
          onChange={(e) => setContent(e.target.value)}
        />
      </label>

      <div className="options-row">
        <label className="field">
          <span className="label">Expire after (seconds, optional)</span>
          <input
            className="input"
            type="number"
            min={1}
            step={1}
            placeholder="e.g. 3600"
            value={ttlSeconds}
            onChange={(e) => setTtlSeconds(e.target.value)}
          />
        </label>

        <label className="field">
          <span className="label">Max views (optional)</span>
          <input
            className="input"
            type="number"
            min={1}
            step={1}
            placeholder="e.g. 5"
            value={maxViews}
            onChange={(e) => setMaxViews(e.target.value)}
          />
        </label>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="actions">
        <button className="btn primary" type="submit" disabled={submitting}>
          {submitting ? "Creating..." : "Create Paste"}
        </button>
      </div>

      {createdId && (
        <div className="alert success">
          <div className="success-title">Paste created! Shareable link:</div>
          <div className="share-row">
            <input
              className="input share-input"
              type="text"
              readOnly
              value={shareUrl}
              onClick={(e) => e.currentTarget.select()}
            />
            <button
              className="btn secondary"
              type="button"
              onClick={handleCopyLink}
            >
              {copied ? "Copied!" : "Copy"}
            </button>
            <button
              className="btn primary"
              type="button"
              onClick={() => onNavigate(`/p/${createdId}`)}
            >
              Open
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function ViewPasteView({
  pasteId,
  onNavigate,
}: {
  pasteId: string;
  onNavigate: (path: string) => void;
}) {
  const [paste, setPaste] = useState<PasteResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;

    getPaste(pasteId)
      .then((data) => {
        if (!cancelled) setPaste(data);
      })
      .catch((err) => {
        if (!cancelled) {
          if (err instanceof ApiError && err.status === 404) {
            setError("Paste not found or expired.");
          } else {
            setError(
              err instanceof Error ? err.message : "Failed to load paste."
            );
          }
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [pasteId]);

  async function handleCopyContent() {
    if (!paste) return;
    await navigator.clipboard.writeText(paste.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="card">
      {loading && <p className="muted">Loading paste...</p>}

      {!loading && error && (
        <div className="empty-state">
          <h2>Unavailable</h2>
          <p className="muted">{error}</p>
          <button
            className="btn primary"
            type="button"
            onClick={() => onNavigate("/")}
          >
            Create New Paste
          </button>
        </div>
      )}

      {!loading && paste && (
        <>
          <div className="paste-header">
            <div className="meta">
              <span className="badge">ID: {paste.id}</span>
              {paste.remaining_views !== null && (
                <span className="badge">
                  Remaining views: {paste.remaining_views}
                </span>
              )}
              {paste.expires_at && (
                <span className="badge">
                  Expires: {new Date(paste.expires_at).toLocaleString()}
                </span>
              )}
            </div>
            <div className="paste-actions">
              <button
                className="btn secondary"
                type="button"
                onClick={handleCopyContent}
              >
                {copied ? "Copied!" : "Copy Text"}
              </button>
              <button
                className="btn primary"
                type="button"
                onClick={() => onNavigate("/")}
              >
                New Paste
              </button>
            </div>
          </div>

          <pre className="paste-content">{paste.content}</pre>
        </>
      )}
    </div>
  );
}

export function App() {
  const [pathname, setPathname] = useState(window.location.pathname);

  useEffect(() => {
    const onPopState = () => setPathname(window.location.pathname);
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  function navigate(path: string) {
    if (path !== window.location.pathname) {
      window.history.pushState({}, "", path);
      setPathname(path);
    }
  }

  const pasteId = getPasteIdFromPath(pathname);

  return (
    <div className="container">
      <header className="header">
        <button
          className="brand"
          type="button"
          onClick={() => navigate("/")}
        >
          binPaste
        </button>
        <p className="subtitle">Quickly store and share text snippets</p>
      </header>

      <main className="main">
        {pasteId ? (
          <ViewPasteView
            key={pasteId}
            pasteId={pasteId}
            onNavigate={navigate}
          />
        ) : (
          <CreatePasteView onNavigate={navigate} />
        )}
      </main>
    </div>
  );
}

export default App;
