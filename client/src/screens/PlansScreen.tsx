import styles from "../components/Screen.module.css";

function PlansScreen() {
  return (
    <main className={styles.screen}>
      <h1>My plans</h1>
      <p className={styles.muted}>Your training plans will appear here.</p>
    </main>
  );
}

export default PlansScreen;
