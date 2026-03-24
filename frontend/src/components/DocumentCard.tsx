import { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './DocumentCard.module.css';
import type { DocumentSummary } from '../types';

interface DocumentCardProps {
  doc: DocumentSummary;
  onDelete: (id: string) => void;
  onRename: (id: string, title: string) => void;
}

function formatDate(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (diffDays === 0) return 'Today';
  if (diffDays === 1) return 'Yesterday';
  if (diffDays < 7) return `${diffDays} days ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function DocumentCard({ doc, onDelete, onRename }: DocumentCardProps) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameValue, setRenameValue] = useState(doc.title);
  const menuRef = useRef<HTMLDivElement>(null);
  const renameRef = useRef<HTMLInputElement>(null);

  // Close menu on outside click
  useEffect(() => {
    if (!menuOpen) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [menuOpen]);

  useEffect(() => {
    if (renaming) renameRef.current?.select();
  }, [renaming]);

  const handleOpen = () => navigate(`/document/${doc.id}`);

  const handleMenuToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(v => !v);
  };

  const handleRename = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    setRenaming(true);
  };

  const handleRenameSubmit = () => {
    const trimmed = renameValue.trim();
    if (trimmed && trimmed !== doc.title) {
      onRename(doc.id, trimmed);
    }
    setRenaming(false);
  };

  const handleRenameKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleRenameSubmit();
    if (e.key === 'Escape') {
      setRenameValue(doc.title);
      setRenaming(false);
    }
  };

  const handleDelete = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen(false);
    if (window.confirm(`Delete "${doc.title}"? This cannot be undone.`)) {
      onDelete(doc.id);
    }
  };

  return (
    <div className={styles.card} onClick={handleOpen} role="button" tabIndex={0}
      onKeyDown={e => e.key === 'Enter' && handleOpen()}
    >
      {/* Thumbnail preview */}
      <div className={styles.thumbnail}>
        <div className={styles.thumbnailLines}>
          <div className={styles.line} style={{ width: '70%' }} />
          <div className={styles.line} style={{ width: '90%' }} />
          <div className={styles.line} style={{ width: '55%' }} />
          <div className={styles.line} style={{ width: '80%' }} />
          <div className={styles.line} style={{ width: '65%' }} />
          <div className={styles.line} style={{ width: '75%' }} />
        </div>
        <div className={styles.docIcon}>
          <svg width="24" height="28" viewBox="0 0 24 28" fill="none">
            <path d="M3 0h12l6 6v22H3V0z" fill="#c8d8f7" />
            <path d="M15 0l6 6h-6V0z" fill="#a0b8ef" />
            <rect x="6" y="10" width="12" height="1.5" rx="0.75" fill="#7ba3e0" />
            <rect x="6" y="13" width="10" height="1.5" rx="0.75" fill="#7ba3e0" />
            <rect x="6" y="16" width="11" height="1.5" rx="0.75" fill="#7ba3e0" />
          </svg>
        </div>
      </div>

      {/* Card footer */}
      <div className={styles.footer}>
        <div className={styles.footerLeft}>
          {renaming ? (
            <input
              ref={renameRef}
              className={styles.renameInput}
              value={renameValue}
              onChange={e => setRenameValue(e.target.value)}
              onBlur={handleRenameSubmit}
              onKeyDown={handleRenameKey}
              onClick={e => e.stopPropagation()}
            />
          ) : (
            <span className={styles.title}>{doc.title}</span>
          )}
          <span className={styles.date}>
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <rect x="3" y="4" width="18" height="18" rx="2" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
            {formatDate(doc.updated_at)}
          </span>
        </div>

        <div className={styles.menuWrapper} ref={menuRef}>
          <button
            className={styles.menuBtn}
            onClick={handleMenuToggle}
            aria-label="Document options"
            type="button"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor">
              <circle cx="12" cy="5" r="2" />
              <circle cx="12" cy="12" r="2" />
              <circle cx="12" cy="19" r="2" />
            </svg>
          </button>

          {menuOpen && (
            <div className={styles.menu}>
              <button className={styles.menuItem} onClick={handleRename}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                </svg>
                Rename
              </button>
              <button className={`${styles.menuItem} ${styles.menuItemDanger}`} onClick={handleDelete}>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                  <path d="M10 11v6M14 11v6" />
                </svg>
                Delete
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
