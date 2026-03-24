import { useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import styles from './WelcomePage.module.css';

export default function WelcomePage() {
  const { user, isLoading } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (!isLoading && user) navigate('/library', { replace: true });
  }, [user, isLoading, navigate]);

  return (
    <div className={styles.page}>
      {/* Background decoration */}
      <div className={styles.bgBlob1} />
      <div className={styles.bgBlob2} />

      {/* Nav */}
      <nav className={styles.nav}>
        <span className={styles.logo}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="3" width="8" height="10" rx="1.5" fill="#4f46e5" />
            <rect x="13" y="3" width="8" height="6" rx="1.5" fill="#818cf8" />
            <rect x="13" y="11" width="8" height="9" rx="1.5" fill="#6366f1" />
            <rect x="3" y="15" width="8" height="6" rx="1.5" fill="#818cf8" />
          </svg>
          CoEdit
        </span>
        <div className={styles.navLinks}>
          <Link to="/login" className={styles.navLink}>Sign in</Link>
          <Link to="/signup" className={styles.navCta}>Get started</Link>
        </div>
      </nav>

      {/* Hero */}
      <main className={styles.hero}>
        <div className={styles.badge}>✦ Real-time collaboration</div>

        <h1 className={styles.heading}>
          Write together,<br />
          <span className={styles.headingAccent}>seamlessly</span>
        </h1>

        <p className={styles.sub}>
          CoEdit brings your team's ideas to life. Edit documents simultaneously
          with conflict-free synchronisation powered by Operational Transformation.
        </p>

        <div className={styles.ctas}>
          <Link to="/signup" className={styles.ctaPrimary}>
            Start for free
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
              <path d="M5 12h14M12 5l7 7-7 7" />
            </svg>
          </Link>
          <Link to="/login" className={styles.ctaSecondary}>
            Sign in
          </Link>
        </div>

        {/* Feature pills */}
        <div className={styles.features}>
          {[
            { icon: '⚡', text: 'Real-time sync' },
            { icon: '🔒', text: 'Secure access' },
            { icon: '👥', text: 'Team sharing' },
            { icon: '📄', text: 'Document library' },
          ].map(f => (
            <div key={f.text} className={styles.featurePill}>
              <span>{f.icon}</span>
              {f.text}
            </div>
          ))}
        </div>
      </main>

      {/* Editor preview mockup */}
      <div className={styles.preview}>
        <div className={styles.previewBar}>
          <div className={styles.previewDots}>
            <span /><span /><span />
          </div>
          <span className={styles.previewTitle}>Meeting Notes · 3 people editing</span>
        </div>
        <div className={styles.previewBody}>
          <div className={styles.previewLine} style={{ width: '60%', height: 20 }} />
          <div className={styles.previewLine} style={{ width: '85%' }} />
          <div className={styles.previewLine} style={{ width: '70%' }} />
          <div className={styles.previewLine} style={{ width: '45%' }} />
          <div className={styles.previewCursor}>
            <span className={styles.cursor} />
            <span className={styles.cursorLabel}>Alice</span>
          </div>
          <div className={styles.previewLine} style={{ width: '78%' }} />
          <div className={styles.previewLine} style={{ width: '55%' }} />
        </div>
      </div>
    </div>
  );
}
