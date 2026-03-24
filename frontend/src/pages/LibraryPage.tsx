import { useState, useMemo } from 'react';
import { useAuth } from '../context/AuthContext';
import { useDocuments } from '../hooks/useDocuments';
import { SearchBar } from '../components/SearchBar';
import { DocumentCard } from '../components/DocumentCard';
import { LoadingSpinner } from '../components/LoadingSpinner';
import styles from './LibraryPage.module.css';

export default function LibraryPage() {
  const { user, logout } = useAuth();
  const { documents, isLoading, error, createDocument, deleteDocument, renameDocument } =
    useDocuments();

  const [search, setSearch] = useState('');
  const [isCreating, setIsCreating] = useState(false);

  const filtered = useMemo(() => {
    if (!search.trim()) return documents;
    const q = search.toLowerCase();
    return documents.filter(d => d.title.toLowerCase().includes(q));
  }, [documents, search]);

  const handleCreate = async () => {
    if (!user) return;
    setIsCreating(true);
    try {
      await createDocument('Untitled document', user.id);
    } catch (err) {
      console.error('Failed to create document', err);
    } finally {
      setIsCreating(false);
    }
  };

  const initials = (name: string) =>
    name.split(' ').slice(0, 2).map(w => w[0]?.toUpperCase() ?? '').join('');

  return (
    <div className={styles.page}>
      {/* ── Top nav ── */}
      <header className={styles.topbar}>
        <div className={styles.topbarLeft}>
          <span className={styles.logo}>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="3" width="8" height="10" rx="1.5" fill="#4f46e5" />
              <rect x="13" y="3" width="8" height="6" rx="1.5" fill="#818cf8" />
              <rect x="13" y="11" width="8" height="9" rx="1.5" fill="#6366f1" />
              <rect x="3" y="15" width="8" height="6" rx="1.5" fill="#818cf8" />
            </svg>
            CoEdit
          </span>
        </div>

        <div className={styles.topbarCenter}>
          <SearchBar value={search} onChange={setSearch} />
        </div>

        <div className={styles.topbarRight}>
          <span className={styles.userGreeting}>Hi, {user?.name?.split(' ')[0]}</span>
          <div className={styles.userAvatar} title={user?.name}>
            {initials(user?.name ?? 'U')}
          </div>
          <button className={styles.logoutBtn} onClick={logout} type="button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            Sign out
          </button>
        </div>
      </header>

      {/* ── Main content ── */}
      <main className={styles.main}>
        {/* Start new section (like Google Docs) */}
        <section className={styles.startSection}>
          <h2 className={styles.sectionHeading}>Start a new document</h2>
          <div className={styles.newDocRow}>
            <button
              className={styles.newDocCard}
              onClick={handleCreate}
              disabled={isCreating}
              type="button"
            >
              <div className={styles.newDocThumb}>
                {isCreating ? (
                  <LoadingSpinner size={28} />
                ) : (
                  <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                    <path d="M12 5v14M5 12h14" strokeLinecap="round" />
                  </svg>
                )}
              </div>
              <span className={styles.newDocLabel}>
                {isCreating ? 'Creating…' : 'Blank document'}
              </span>
            </button>
          </div>
        </section>

        {/* Recent documents section */}
        <section className={styles.docsSection}>
          <div className={styles.docsSectionHeader}>
            <h2 className={styles.sectionHeading}>
              {search ? `Results for "${search}"` : 'Recent documents'}
            </h2>
            <span className={styles.docCount}>
              {filtered.length} {filtered.length === 1 ? 'document' : 'documents'}
            </span>
          </div>

          {isLoading ? (
            <div className={styles.loadingState}>
              <LoadingSpinner size={40} />
              <p>Loading your documents…</p>
            </div>
          ) : error ? (
            <div className={styles.errorState}>
              <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4M12 16h.01" />
              </svg>
              <p>{error}</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className={styles.emptyState}>
              <svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
              </svg>
              <p>{search ? 'No documents match your search' : 'No documents yet. Create your first one!'}</p>
            </div>
          ) : (
            <div className={styles.grid}>
              {filtered.map(doc => (
                <DocumentCard
                  key={doc.id}
                  doc={doc}
                  onDelete={deleteDocument}
                  onRename={renameDocument}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
