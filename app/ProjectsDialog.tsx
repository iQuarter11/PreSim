"use client";
import { useEffect, useState } from "react";
import { listLocalProjects, removeLocalProject } from "../lib/local-projects";
export default function ProjectsDialog({
  accountReady,
  onOpen,
  onSaveAccount,
  onOpenAccount,
  onClose,
}: {
  accountReady: boolean;
  onOpen: (id: string) => void;
  onSaveAccount: () => void;
  onOpenAccount: () => void;
  onClose: () => void;
}) {
  const [saved, setSaved] = useState(() => listLocalProjects(localStorage));
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <div className="modal-backdrop">
      <section
        className="action-modal"
        role="dialog"
        aria-modal="true"
        aria-label="Saved projects"
      >
        <h2>Saved projects</h2>
        <div className="eyebrow">ON THIS DEVICE</div>
        {saved.length ? (
          <ul className="saved-projects">
            {saved.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.name || "Untitled process"}</strong>
                  <span className="muted">
                    {item.blocks} blocks ·{" "}
                    {new Date(item.savedAt).toLocaleString()}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={`Open ${item.name}`}
                  onClick={() => onOpen(item.id)}
                >
                  Open
                </button>
                <button
                  type="button"
                  aria-label={`Delete ${item.name}`}
                  onClick={() => {
                    if (!confirm(`Delete “${item.name}” from this device?`))
                      return;
                    removeLocalProject(localStorage, item.id);
                    setSaved(listLocalProjects(localStorage));
                  }}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted">
            Nothing saved yet. Choose Save to keep the current project in this
            browser.
          </p>
        )}
        <div className="eyebrow">GOOGLE ACCOUNT</div>
        <p className="muted">
          {accountReady
            ? "Keeps one current project per account."
            : "Account saving needs Google sign-in setup on the server."}
        </p>
        <button type="button" disabled={!accountReady} onClick={onSaveAccount}>
          Save to account
        </button>
        <button type="button" disabled={!accountReady} onClick={onOpenAccount}>
          Open from account
        </button>
        <div className="action-footer">
          <button type="button" autoFocus onClick={onClose}>
            Close
          </button>
        </div>
      </section>
    </div>
  );
}
