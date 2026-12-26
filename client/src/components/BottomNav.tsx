import { NavLink } from "react-router";
import styles from "./BottomNav.module.css";

// The tabs of the bottom navigation. A tab is highlighted when its URL is active.
const tabs = [
  { to: "/library", label: "Library" },
  { to: "/plans", label: "Plans" },
  { to: "/history", label: "History" },
  { to: "/coach", label: "Coach" },
];

function BottomNav() {
  return (
    <nav className={styles.nav}>
      {tabs.map((tab) => (
        <NavLink
          key={tab.to}
          to={tab.to}
          className={({ isActive }) =>
            isActive ? `${styles.tab} ${styles.active}` : styles.tab
          }
        >
          {tab.label}
        </NavLink>
      ))}
    </nav>
  );
}

export default BottomNav;
