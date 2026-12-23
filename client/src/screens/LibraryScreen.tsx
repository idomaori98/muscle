import styles from "../components/Screen.module.css";

function LibraryScreen() {
  return (
    <main className={styles.screen}>
      <h1>Exercise library</h1>
      <p className={styles.muted}>Coming next: the list, search and filters.</p>
    </main>
  );
}

export default LibraryScreen;
