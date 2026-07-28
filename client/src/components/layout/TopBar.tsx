import { Link } from "../../router/Router";
import { PixelIcon } from "../ui/PixelIcon";
import { useLocaleText } from "../../hooks/useLocaleText";
import styles from "./TopBar.module.css";

interface TopBarProps {
  title?: string;
  onSettings?(): void;
}

export function TopBar({
  title = "Pixel Voice Chess",
  onSettings
}: TopBarProps): React.JSX.Element {
  const l = useLocaleText();
  return (
    <header className={styles.bar}>
      <Link to="/" className={styles.brand} aria-label={l("Pixel Voice Chess, menu", "Pixel Voice Chess, menu")}>
        <span className={styles.mark} aria-hidden="true">
          <span />
          <span />
          <span />
          <span />
        </span>
        <strong>{title}</strong>
      </Link>
      {onSettings && (
        <button
          className="pixel-button"
          data-variant="ghost"
          type="button"
          onClick={onSettings}
          aria-label={l("Impostazioni", "Settings")}
        >
          <PixelIcon name="settings" size={22} />
        </button>
      )}
    </header>
  );
}
