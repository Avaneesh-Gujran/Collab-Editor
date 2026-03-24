import { useState, useRef, useEffect, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useCollabEditor } from '../hooks/useCollabEditor';
import { documentsApi } from '../lib/api';
import { Toolbar } from '../components/Toolbar';
import { ShareModal } from '../components/ShareModal';
import { LoadingSpinner } from '../components/LoadingSpinner';
import styles from './DocumentPage.module.css';

export default function DocumentPage() {
  const { id: docId } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, token } = useAuth();

  const [title, setTitle] = useState('Untitled document');
  const [shareOpen, setShareOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [docReady, setDocReady] = useState(false);

  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Collab WebSocket ──
  const { content, connected, collaborators, sendEdit, error: collabError } = useCollabEditor({
    docId: docId ?? '',
    token,
    onReady: (initialContent) => {
      // The welcome message gave us the initial content from the server
      setDocReady(true);
      if (textareaRef.current) {
        textareaRef.current.value = initialContent;
      }
    },
  });

  // Load document title separately (workspace-service)
  useEffect(() => {
    if (!docId) { navigate('/library'); return; }
    documentsApi.get(docId)
      .then(doc => setTitle(doc.title))
      .catch(() => navigate('/library'));
  }, [docId, navigate]);

  // Keep textarea value in sync when server broadcasts ops to us
  useEffect(() => {
    if (textareaRef.current && document.activeElement !== textareaRef.current) {
      // Only update if the textarea isn't focused (we trust local state when editing)
      const el = textareaRef.current;
      const selStart = el.selectionStart;
      const selEnd = el.selectionEnd;
      el.value = content;
      // Restore cursor
      try {
        el.setSelectionRange(
          Math.min(selStart, content.length),
          Math.min(selEnd, content.length)
        );
      } catch {
        // ignore
      }
    }
  }, [content]);

  // ── Auto-save title ──
  const handleTitleChange = useCallback((newTitle: string) => {
    setTitle(newTitle);
    if (!docId) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      try {
        setIsSaving(true);
        await documentsApi.update(docId, { title: newTitle });
      } catch (err) {
        console.error('Failed to save title', err);
      } finally {
        setIsSaving(false);
      }
    }, 800);
  }, [docId]);

  // ── Editor input ──
  const handleInput = useCallback(() => {
    if (!textareaRef.current) return;
    const newValue = textareaRef.current.value;
    sendEdit(newValue);

    // Also persist content to workspace-service (debounced)
    if (!docId) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(async () => {
      try {
        setIsSaving(true);
        await documentsApi.update(docId, { content: newValue });
      } catch {
        // silent
      } finally {
        setIsSaving(false);
      }
    }, 1500);
  }, [sendEdit, docId]);

  // Cleanup timer on unmount
  useEffect(() => () => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
  }, []);

  if (!docReady && !collabError) {
    return (
      <div className={styles.fullscreenLoading}>
        <LoadingSpinner size={44} />
        <p>Connecting to document…</p>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <Toolbar
        title={title}
        onTitleChange={handleTitleChange}
        connected={connected}
        collaborators={collaborators}
        onShareClick={() => setShareOpen(true)}
        isSaving={isSaving}
        currentUserId={user?.id}
      />

      {collabError && (
        <div className={styles.errorBanner}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
            <line x1="12" y1="9" x2="12" y2="13" /><line x1="12" y1="17" x2="12.01" y2="17" />
          </svg>
          {collabError} — edits will still be saved locally.
        </div>
      )}

      {/* Paper editor */}
      <div className={styles.editorWrapper}>
        <div className={styles.paper}>
          <textarea
            ref={textareaRef}
            className={styles.editor}
            onInput={handleInput}
            placeholder="Start writing…"
            spellCheck
            defaultValue={content}
            aria-label="Document editor"
          />
        </div>
      </div>

      {/* Word count footer */}
      <footer className={styles.footer}>
        <span className={styles.wordCount}>
          {content.trim() ? content.trim().split(/\s+/).length : 0} words
        </span>
        <span className={styles.charCount}>
          {content.length} characters
        </span>
      </footer>

      {docId && (
        <ShareModal
          documentId={docId}
          isOpen={shareOpen}
          onClose={() => setShareOpen(false)}
        />
      )}
    </div>
  );
}
