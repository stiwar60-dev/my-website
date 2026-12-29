"use client";

import { useEffect, useState, FormEvent } from "react";

type Comment = {
  id: string;
  author: string;
  body: string;
  created_at: string;
};

type PoemResponsesProps = {
  slug: string;
  accent?: string;
};

export default function PoemResponses({
  slug,
  accent = "#a78bfa",
}: PoemResponsesProps) {
  const [likes, setLikes] = useState<number | null>(null);
  const [hasLiked, setHasLiked] = useState(false);
  const [liking, setLiking] = useState(false);

  const [comments, setComments] = useState<Comment[]>([]);
  const [loadingComments, setLoadingComments] = useState(true);
  const [author, setAuthor] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const storageKey = `polarnexus-liked:${slug}`;

  useEffect(() => {
    if (typeof window !== "undefined") {
      setHasLiked(window.localStorage.getItem(storageKey) === "1");
    }

    fetch(`/api/poetry/${encodeURIComponent(slug)}/likes`)
      .then((res) => res.json())
      .then((data) => {
        if (typeof data.count === "number") setLikes(data.count);
      })
      .catch(() => setLikes(0));

    fetch(`/api/poetry/${encodeURIComponent(slug)}/comments`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.comments)) setComments(data.comments);
      })
      .catch(() => {})
      .finally(() => setLoadingComments(false));
  }, [slug, storageKey]);

  async function handleLike() {
    if (hasLiked || liking) return;
    setLiking(true);
    setHasLiked(true);
    setLikes((prev) => (prev ?? 0) + 1);

    try {
      const res = await fetch(`/api/poetry/${encodeURIComponent(slug)}/likes`, {
        method: "POST",
      });
      const data = await res.json();
      if (res.ok && typeof data.count === "number") {
        setLikes(data.count);
        window.localStorage.setItem(storageKey, "1");
      } else {
        setHasLiked(false);
        setLikes((prev) => Math.max(0, (prev ?? 1) - 1));
      }
    } catch {
      setHasLiked(false);
      setLikes((prev) => Math.max(0, (prev ?? 1) - 1));
    } finally {
      setLiking(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedAuthor = author.trim();
    const trimmedBody = body.trim();
    if (!trimmedAuthor || !trimmedBody || submitting) return;

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/poetry/${encodeURIComponent(slug)}/comments`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ author: trimmedAuthor, body: trimmedBody }),
        }
      );
      const data = await res.json();

      if (!res.ok) {
        setError(data.error || "Could not post your note.");
        return;
      }

      if (data.comment) {
        setComments((prev) => [data.comment, ...prev]);
        setBody("");
      }
    } catch {
      setError("Something went wrong. Try again in a sec.");
    } finally {
      setSubmitting(false);
    }
  }

  function formatDate(iso: string) {
    return new Date(iso).toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }

  return (
    <section
      style={{
        position: "relative",
        zIndex: 20,
        maxWidth: "640px",
        margin: "4rem auto 2rem",
        padding: "2rem 1.25rem 0",
        borderTop: "1px solid rgba(255, 255, 255, 0.25)",
        fontFamily: "inherit",
        color: "#f5f5f5",
        boxSizing: "border-box",
      }}
    >
      {/* Like row */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "1rem",
          marginBottom: "1.75rem",
        }}
      >
        <span style={{ fontSize: "0.95rem", color: "rgba(255,255,255,0.85)" }}>
          Leave a mark if this resonated
        </span>

        <button
          type="button"
          onClick={handleLike}
          disabled={hasLiked || liking}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "0.5rem",
            padding: "0.5rem 1.1rem",
            borderRadius: "999px",
            border: `1px solid ${hasLiked ? accent : "rgba(255,255,255,0.4)"}`,
            background: hasLiked ? `${accent}33` : "rgba(255,255,255,0.08)",
            color: hasLiked ? accent : "#ffffff",
            fontSize: "0.95rem",
            cursor: hasLiked ? "default" : "pointer",
            transition: "all 0.2s ease",
          }}
        >
          <span aria-hidden="true">{hasLiked ? "♥" : "♡"}</span>
          <span>{likes === null ? "…" : likes}</span>
        </button>
      </div>

      {/* Comment form */}
      <form
        onSubmit={handleSubmit}
        style={{
          display: "flex",
          flexDirection: "column",
          gap: "0.85rem",
          marginBottom: "2.5rem",
        }}
      >
        <input
          type="text"
          placeholder="Your name"
          maxLength={60}
          value={author}
          onChange={(e) => setAuthor(e.target.value)}
          required
          style={{
            display: "block",
            width: "100%",
            boxSizing: "border-box",
            padding: "0.75rem 0.95rem",
            borderRadius: "8px",
            border: "1px solid rgba(255, 255, 255, 0.3)",
            background: "rgba(0, 0, 0, 0.35)",
            color: "#ffffff",
            fontSize: "0.95rem",
            fontFamily: "inherit",
            outline: "none",
          }}
        />

        <textarea
          placeholder="Leave a note..."
          rows={3}
          maxLength={1000}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
          style={{
            display: "block",
            width: "100%",
            boxSizing: "border-box",
            padding: "0.75rem 0.95rem",
            borderRadius: "8px",
            border: "1px solid rgba(255, 255, 255, 0.3)",
            background: "rgba(0, 0, 0, 0.35)",
            color: "#ffffff",
            fontSize: "0.95rem",
            fontFamily: "inherit",
            resize: "vertical",
            outline: "none",
          }}
        />

        {error && (
          <p style={{ fontSize: "0.85rem", color: "#f87171", margin: 0 }}>
            {error}
          </p>
        )}

        <div style={{ display: "flex", justifyContent: "flex-end" }}>
          <button
            type="submit"
            disabled={submitting || !author.trim() || !body.trim()}
            style={{
              padding: "0.6rem 1.35rem",
              borderRadius: "8px",
              border: `1px solid ${accent}`,
              background: `${accent}40`,
              color: "#ffffff",
              fontSize: "0.92rem",
              fontFamily: "inherit",
              cursor: submitting ? "wait" : "pointer",
              opacity: submitting || !author.trim() || !body.trim() ? 0.65 : 1,
              transition: "opacity 0.2s ease",
            }}
          >
            {submitting ? "Posting…" : "Post note"}
          </button>
        </div>
      </form>

      {/* Comments list */}
      <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        {loadingComments ? (
          <p style={{ fontSize: "0.9rem", color: "rgba(255,255,255,0.65)" }}>
            Loading notes…
          </p>
        ) : comments.length === 0 ? (
          <p style={{ fontSize: "0.9rem", color: "rgba(255,255,255,0.65)" }}>
            No notes yet. Be the first to leave a frequency behind.
          </p>
        ) : (
          comments.map((c) => (
            <article
              key={c.id}
              style={{
                padding: "0.95rem 1.05rem",
                borderRadius: "10px",
                border: "1px solid rgba(255, 255, 255, 0.22)",
                background: "rgba(0, 0, 0, 0.3)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  gap: "0.5rem",
                  marginBottom: "0.4rem",
                }}
              >
                <strong style={{ fontSize: "0.92rem", color: accent }}>
                  {c.author}
                </strong>
                <span
                  style={{ fontSize: "0.78rem", color: "rgba(255,255,255,0.6)" }}
                >
                  {formatDate(c.created_at)}
                </span>
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: "0.95rem",
                  lineHeight: 1.55,
                  whiteSpace: "pre-wrap",
                  color: "rgba(255,255,255,0.92)",
                }}
              >
                {c.body}
              </p>
            </article>
          ))
        )}
      </div>
    </section>
  );
}