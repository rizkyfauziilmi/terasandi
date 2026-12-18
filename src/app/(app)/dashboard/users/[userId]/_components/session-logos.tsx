import type { ComponentType, SVGProps } from "react";
import {
  Android,
  AppleLight,
  Chrome,
  Chromium,
  DuckDuckGo,
  Edge,
  Firefox,
  Linux,
  Opera,
  Safari,
  Ubuntu,
  Vivaldi,
  Windows,
} from "@ridemountainpig/svgl-react";
import {
  GlobeIcon,
  MonitorIcon,
  SmartphoneIcon,
  TabletIcon,
} from "lucide-react";
import { cn } from "cn";

import { parseUserAgent } from "@/lib/user/user-agent";

type LogoComponent = ComponentType<SVGProps<SVGSVGElement>>;

function AppleLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <AppleLight
      {...props}
      className={cn("[&_path]:fill-foreground", props.className)}
    />
  );
}

const BROWSER_LOGOS: Record<string, LogoComponent> = {
  Chrome,
  Chromium,
  Firefox,
  Safari,
  Edge,
  Opera,
  Vivaldi,
  DuckDuckGo,
};

const OS_LOGOS: Record<string, LogoComponent> = {
  Windows,
  macOS: AppleLogo,
  iOS: AppleLogo,
  Linux,
  Ubuntu,
  Android,
  ChromeOS: Chromium,
};

const DEVICE_ICONS: Record<
  ReturnType<typeof parseUserAgent>["device"],
  LogoComponent
> = {
  desktop: MonitorIcon,
  mobile: SmartphoneIcon,
  tablet: TabletIcon,
};

export function SessionLogos({
  browser,
  os,
  device,
}: {
  browser: string;
  os: string;
  device: ReturnType<typeof parseUserAgent>["device"];
}) {
  const BrowserLogo = BROWSER_LOGOS[browser];
  const OsLogo = OS_LOGOS[os];
  const DeviceIcon = DEVICE_ICONS[device];

  return (
    <>
      {BrowserLogo ? (
        <BrowserLogo className="size-6" aria-hidden />
      ) : (
        <DeviceIcon className="size-5 text-muted-foreground" aria-hidden />
      )}
      {OsLogo ? (
        <span className="absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center rounded-full bg-card ring-1 ring-border">
          <OsLogo className="size-3" aria-hidden />
        </span>
      ) : (
        <span className="absolute -right-1.5 -bottom-1.5 flex size-5 items-center justify-center rounded-full bg-card text-muted-foreground ring-1 ring-border">
          <GlobeIcon className="size-3" aria-hidden />
        </span>
      )}
    </>
  );
}
