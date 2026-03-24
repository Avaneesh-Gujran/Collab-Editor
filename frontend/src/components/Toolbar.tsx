import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import styles from './Toolbar.module.css';
import type { Collaborator } from '../types';

interface ToolbarProps {
  title: string;
  onTitleChange: (title: string) => void;
  connected: boolean;
  collaborators: Collaborator[];
  onShareClick: () => void;
  onSave?: () => void;
  isSaving?: boolean;
  currentUserId?: string;
}

const AVATAR_COLORS = [
  '#4f46e5', '#0ea5e9', '#22c55e', '#f59e0b',
  '#ef4444', '#8b5cf6', '#ec4899', '#14b8a6',
];

function avatarColor(userId: string): string {
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

function initials(name: string): string {
  return name
    .split(' ')
    .slice(0, 2)
    .map(w => w[0]?.toUpperCase() ?? '')
    .join('');
}

export function Toolbar({
  title,
  onTitleChange,
  connected,
  collaborators,
  onShareClick,
  onSave,
  isSaving = false,
  currentUserId,
}: ToolbarProps) {
  const navigate = useNavigate();
  const [editingTitle, setEditingTitle] = useState(false);
  const [localTitle, setLocalTitle] = useState(title);

  const handleTitleSubmit = () => {
    setEditingTitle(false);
    const trimmed = localTitle.trim() || 'Untitled document';
    setLocalTitle(trimmed);
    if (trimmed !== title) onTitleChange(trimmed);
  };

  const handleTitleKey = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleTitleSubmit();
    if (e.key === 'Escape') {
      setLocalTitle(title);
      setEditingTitle(false);
    }
  };

  // Keep local title in sync with prop
  if (!editingTitle && localTitle !== title) {
    setLocalTitle(title);
  }

  const others = collaborators.filter(c => c.userId !== currentUserId);

  return (
    <header className={styles.toolbar}>
      {/* Left: back button + doc icon + title */}
      <div className={styles.left}>
        <button
          className={styles.backBtn}
          onClick={() => navigate('/library')}
          aria-label="Back to library"
          type="button"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <path d="M19 12H5M12 5l-7 7 7 7" />
          </svg>
        </button>

        <div className={styles.docIcon}>
          <svg width="20" height="24" viewBox="0 0 20 24" fill="none">
            <path d="M2 0h10l5 5v19H2V0z" fill="#4f8ef7" />
            <path d="M12 0l5 5h-5V0z" fill="#2563eb" />
            <rect x="4" y="9" width="12" height="1.5" rx="0.75" fill="white" opacity="0.7" />
            <rect x="4" y="12" width="10" height="1.5" rx="0.75" fill="white" opacity="0.7" />
            <rect x="4" y="15" width="11" height="1.5" rx="0.75" fill="white" opacity="0.7" />
          </svg>
        </div>

        <div className={styles.titleWrapper}>
          {editingTitle ? (
            <input
              className={styles.titleInput}
              value={localTitle}
              onChange={e => setLocalTitle(e.target.value)}
              onBlur={handleTitleSubmit}
              onKeyDown={handleTitleKey}
              autoFocus
            />
          ) : (
            <button
              className={styles.titleBtn}
              onClick={() => setEditingTitle(true)}
              type="button"
            >
              {localTitle || 'Untitled document'}
            </button>
          )}
          <span className={styles.saveStatus}>
            {isSaving ? (
              <>
                <span className={styles.savingDot} />
                Saving…
              </>
            ) : (
              <>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                  <polyline points="20 6 9 17 4 12" />
                </svg>
                Saved
              </>
            )}
          </span>
        </div>
      </div>

      {/* Right: connection badge + collaborator avatars + share button */}
      <div className={styles.right}>
        <span className={`${styles.connBadge} ${connected ? styles.connBadgeOnline : styles.connBadgeOffline}`}>
          <span className={styles.connDot} />
          {connected ? 'Live' : 'Offline'}
        </span>

        {others.length > 0 && (
          <div className={styles.avatars}>
            {others.slice(0, 4).map(c => (
              <div
                key={c.userId}
                className={styles.avatar}
                style={{ background: avatarColor(c.userId) }}
                title={c.userName}
              >
                {initials(c.userName)}
              </div>
            ))}
            {others.length > 4 && (
              <div className={styles.avatar} style={{ background: '#94a3b8' }}>
                +{others.length - 4}
              </div>
            )}
          </div>
        )}

        {onSave && (
          <button className={styles.saveBtn} onClick={onSave} disabled={isSaving} type="button">
            Save
          </button>
        )}

        <button className={styles.shareBtn} onClick={onShareClick} type="button">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <path d="m8.59 13.51 6.83 3.98M15.41 6.51l-6.82 3.98" />
          </svg>
          Share
        </button>
      </div>
    </header>
  );
}
