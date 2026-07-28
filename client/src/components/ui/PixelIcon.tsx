interface PixelIconProps {
  name:
    | "mic"
    | "bot"
    | "online"
    | "settings"
    | "back"
    | "copy"
    | "share"
    | "rotate"
    | "flag"
    | "draw"
    | "analysis"
    | "keyboard"
    | "sound";
  size?: number;
}

const paths: Record<PixelIconProps["name"], React.ReactNode> = {
  mic: (
    <>
      <rect x="9" y="3" width="6" height="13" />
      <rect x="7" y="6" width="2" height="9" />
      <rect x="15" y="6" width="2" height="9" />
      <rect x="9" y="16" width="6" height="2" />
      <rect x="11" y="18" width="2" height="3" />
      <rect x="8" y="21" width="8" height="2" />
    </>
  ),
  bot: (
    <>
      <rect x="5" y="7" width="14" height="12" />
      <rect x="8" y="4" width="8" height="3" />
      <rect x="11" y="1" width="2" height="3" />
      <rect x="2" y="10" width="3" height="6" />
      <rect x="19" y="10" width="3" height="6" />
      <rect x="8" y="11" width="3" height="3" fill="var(--bg)" />
      <rect x="14" y="11" width="3" height="3" fill="var(--bg)" />
      <rect x="8" y="17" width="9" height="2" fill="var(--bg)" />
      <rect x="7" y="19" width="3" height="3" />
      <rect x="14" y="19" width="3" height="3" />
    </>
  ),
  online: (
    <>
      <rect x="3" y="4" width="7" height="7" />
      <rect x="14" y="4" width="7" height="7" />
      <rect x="1" y="12" width="11" height="8" />
      <rect x="12" y="12" width="11" height="8" />
      <rect x="10" y="8" width="4" height="2" />
    </>
  ),
  settings: (
    <>
      <rect x="9" y="2" width="6" height="4" />
      <rect x="9" y="18" width="6" height="4" />
      <rect x="2" y="9" width="4" height="6" />
      <rect x="18" y="9" width="4" height="6" />
      <rect x="5" y="5" width="14" height="14" />
      <rect x="9" y="9" width="6" height="6" fill="var(--panel-raised)" />
    </>
  ),
  back: (
    <>
      <rect x="4" y="10" width="17" height="4" />
      <rect x="7" y="6" width="4" height="12" />
      <rect x="4" y="9" width="4" height="6" />
    </>
  ),
  copy: (
    <>
      <rect x="4" y="3" width="12" height="15" />
      <rect x="8" y="7" width="12" height="15" fill="var(--panel-raised)" />
      <rect x="10" y="9" width="8" height="11" />
    </>
  ),
  share: (
    <>
      <rect x="3" y="10" width="13" height="11" />
      <rect x="14" y="3" width="4" height="13" />
      <rect x="10" y="5" width="10" height="4" />
    </>
  ),
  rotate: (
    <>
      <rect x="4" y="5" width="13" height="3" />
      <rect x="16" y="5" width="3" height="7" />
      <rect x="17" y="9" width="4" height="4" />
      <rect x="7" y="16" width="13" height="3" />
      <rect x="5" y="12" width="3" height="7" />
      <rect x="3" y="11" width="4" height="4" />
    </>
  ),
  flag: (
    <>
      <rect x="5" y="2" width="3" height="21" />
      <rect x="8" y="3" width="12" height="9" />
      <rect x="3" y="21" width="8" height="2" />
    </>
  ),
  draw: (
    <>
      <rect x="3" y="5" width="8" height="14" />
      <rect x="13" y="5" width="8" height="14" />
      <rect x="9" y="8" width="6" height="3" />
      <rect x="9" y="14" width="6" height="3" />
    </>
  ),
  analysis: (
    <>
      <rect x="3" y="14" width="4" height="7" />
      <rect x="10" y="9" width="4" height="12" />
      <rect x="17" y="3" width="4" height="18" />
    </>
  ),
  keyboard: (
    <>
      <rect x="2" y="5" width="20" height="14" />
      <rect x="5" y="8" width="3" height="3" fill="var(--bg)" />
      <rect x="10" y="8" width="3" height="3" fill="var(--bg)" />
      <rect x="15" y="8" width="3" height="3" fill="var(--bg)" />
      <rect x="6" y="14" width="12" height="2" fill="var(--bg)" />
    </>
  ),
  sound: (
    <>
      <rect x="3" y="9" width="5" height="7" />
      <rect x="8" y="7" width="4" height="11" />
      <rect x="12" y="5" width="3" height="15" />
      <rect x="17" y="8" width="2" height="9" />
      <rect x="20" y="10" width="2" height="5" />
    </>
  )
};

export function PixelIcon({ name, size = 24 }: PixelIconProps): React.JSX.Element {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      shapeRendering="crispEdges"
    >
      {paths[name]}
    </svg>
  );
}
