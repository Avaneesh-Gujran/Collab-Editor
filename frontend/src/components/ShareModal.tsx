import { useState, useEffect, useRef } from 'react';
import styles from './ShareModal.module.css';
import { policiesApi } from '../lib/api';
import type { Policy, Permission } from '../types';

interface ShareModalProps {
  documentId: string;
  isOpen: boolean;
  onClose: () => void;
}

const PERMISSION_LABELS: Record<Permission, string> = {
  owner: 'Owner',
  co_owner: 'Can edit',
  viewer: 'Can view',
};

export function ShareModal({ documentId, isOpen, onClose }: ShareModalProps) {
  const [policies, setPolicies] = useState<Policy[]>([]);
  const [email, setEmail] = useState('');
  const [permission, setPermission] = useState<'co_owner' | 'viewer'>('viewer');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setSuccessMsg(null);
    loadPolicies();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, documentId]);

  // Close on Escape
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [onClose]);

  const loadPolicies = async () => {
    try {
      const data = await policiesApi.listForDocument(documentId);
      setPolicies(data.policies);
    } catch (err) {
      console.error('Failed to load policies', err);
    }
  };

  const handleShare = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;

    setIsLoading(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await policiesApi.grant({ documentId, userEmail: email.trim(), permission });
      setEmail('');
      setSuccessMsg(`Invited ${email.trim()} as ${PERMISSION_LABELS[permission]}`);
      await loadPolicies();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to share document');
    } finally {
      setIsLoading(false);
    }
  };

  const handleChangePermission = async (policyId: string, newPerm: Permission) => {
    if (newPerm === 'owner') return;
    try {
      await policiesApi.update(policyId, newPerm as 'co_owner' | 'viewer');
      await loadPolicies();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update permission');
    }
  };

  const handleRevoke = async (policyId: string, userName: string) => {
    if (!window.confirm(`Remove ${userName}'s access?`)) return;
    try {
      await policiesApi.revoke(policyId);
      await loadPolicies();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke access');
    }
  };

  if (!isOpen) return null;

  return (
    <div
      className={styles.overlay}
      ref={overlayRef}
      onClick={e => {
        if (e.target === overlayRef.current) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className={styles.modal}>
        {/* Header */}
        <div className={styles.header}>
          <h2 id="share-modal-title" className={styles.title}>Share document</h2>
          <button className={styles.closeBtn} onClick={onClose} type="button" aria-label="Close">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Invite form */}
        <form className={styles.inviteForm} onSubmit={handleShare}>
          <div className={styles.inputRow}>
            <input
              className={styles.emailInput}
              type="email"
              placeholder="Enter email address"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
            <select
              className={styles.permSelect}
              value={permission}
              onChange={e => setPermission(e.target.value as 'co_owner' | 'viewer')}
            >
              <option value="viewer">Can view</option>
              <option value="co_owner">Can edit</option>
            </select>
          </div>
          <button
            className={styles.inviteBtn}
            type="submit"
            disabled={isLoading || !email.trim()}
          >
            {isLoading ? 'Inviting…' : 'Invite'}
          </button>
        </form>

        {/* Feedback messages */}
        {error && (
          <p className={styles.error}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4M12 16h.01" />
            </svg>
            {error}
          </p>
        )}
        {successMsg && (
          <p className={styles.success}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <polyline points="20 6 9 17 4 12" />
            </svg>
            {successMsg}
          </p>
        )}

        {/* Current collaborators */}
        <div className={styles.section}>
          <h3 className={styles.sectionTitle}>People with access</h3>
          <ul className={styles.peopleList}>
            {policies.map(policy => (
              <li key={policy.id} className={styles.personRow}>
                <div className={styles.personInfo}>
                  <div className={styles.personAvatar}>
                    {(policy.user_name ?? policy.user_email ?? '?')[0].toUpperCase()}
                  </div>
                  <div className={styles.personDetails}>
                    <span className={styles.personName}>
                      {policy.user_name ?? policy.user_email}
                    </span>
                    <span className={styles.personEmail}>{policy.user_email}</span>
                  </div>
                </div>

                <div className={styles.personActions}>
                  {policy.permission === 'owner' ? (
                    <span className={styles.ownerTag}>Owner</span>
                  ) : (
                    <>
                      <select
                        className={styles.permSelectInline}
                        value={policy.permission}
                        onChange={e => handleChangePermission(policy.id, e.target.value as Permission)}
                      >
                        <option value="viewer">Can view</option>
                        <option value="co_owner">Can edit</option>
                      </select>
                      <button
                        className={styles.revokeBtn}
                        onClick={() => handleRevoke(policy.id, policy.user_name ?? policy.user_email ?? 'user')}
                        type="button"
                        aria-label="Remove access"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                          <path d="M18 6 6 18M6 6l12 12" />
                        </svg>
                      </button>
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
