import { useLocaleText } from "../../hooks/useLocaleText";
import styles from "./PlayerStrip.module.css";

interface PlayerStripProps {
  name: string;
  color: "white" | "black";
  active: boolean;
  connected?: boolean;
  clock?: string | null;
  bot?: boolean;
}

export function PlayerStrip({
  name,
  color,
  active,
  connected = true,
  clock = null,
  bot = false
}: PlayerStripProps): React.JSX.Element {
  const l = useLocaleText();
  return (
    <div className={styles.strip} data-active={active}>
      <span className={styles.avatar} data-color={color} aria-hidden="true">
        {bot ? "SF" : name.slice(0, 2).toUpperCase()}
      </span>
      <div>
        <strong>{name}</strong>
        <span>
          <i
            className="status-dot"
            data-state={connected ? "online" : "warning"}
          />
          {connected
            ? bot
              ? l("Motore locale", "Local engine")
              : l("Connesso", "Connected")
            : l("Disconnesso", "Disconnected")}
        </span>
      </div>
      {clock !== null && <time>{clock}</time>}
    </div>
  );
}
