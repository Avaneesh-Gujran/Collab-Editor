import styles from './LoadingSpinner.module.css';

interface LoadingSpinnerProps {
  size?: number;
  fullPage?: boolean;
}

export function LoadingSpinner({ size = 36, fullPage = false }: LoadingSpinnerProps) {
  const spinner = (
    <svg
      className={styles.spinner}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
    >
      <circle
        className={styles.track}
        cx="12" cy="12" r="10"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path
        className={styles.arc}
        d="M12 2a10 10 0 0 1 10 10"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );

  if (fullPage) {
    return <div className={styles.page}>{spinner}</div>;
  }

  return spinner;
}
