import styles from './page.module.css';

export default function Home() {
  return (
    <main className={styles.page}>
      <h1 className={styles.title}>Last Light</h1>
      <p className={styles.tagline}>
        Somewhere on Earth, the sun is setting right now. Watch it live.
      </p>
    </main>
  );
}
