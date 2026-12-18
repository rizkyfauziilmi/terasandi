export type DeviceKind = "desktop" | "mobile" | "tablet";

export type ParsedUserAgent = {
  browser: string;
  os: string;
  device: DeviceKind;
  label: string;
};

function detectDevice(userAgent: string): DeviceKind {
  if (/iPad|Tablet/i.test(userAgent)) {
    return "tablet";
  }

  if (/Android/i.test(userAgent) && !/Mobile/i.test(userAgent)) {
    return "tablet";
  }

  if (/Mobi|iPhone|iPod/i.test(userAgent)) {
    return "mobile";
  }

  return "desktop";
}

function detectBrowser(userAgent: string): string {
  if (/\bEdg(?:A|iOS)?\//i.test(userAgent)) {
    return "Edge";
  }

  if (/\bOPR\//i.test(userAgent)) {
    return "Opera";
  }

  if (/\bVivaldi\//i.test(userAgent)) {
    return "Vivaldi";
  }

  if (/\bDuckDuckGo\//i.test(userAgent)) {
    return "DuckDuckGo";
  }

  if (/\bChromium\//i.test(userAgent)) {
    return "Chromium";
  }

  if (/\b(?:Chrome|CriOS)\//i.test(userAgent)) {
    return "Chrome";
  }

  if (/\b(?:Firefox|FxiOS)\//i.test(userAgent)) {
    return "Firefox";
  }

  if (/\bSafari\//i.test(userAgent) && /\bVersion\//i.test(userAgent)) {
    return "Safari";
  }

  if (/\bcurl\//i.test(userAgent)) {
    return "curl";
  }

  return "Unknown browser";
}

function detectOs(userAgent: string): string {
  if (/Windows NT/i.test(userAgent)) {
    return "Windows";
  }

  if (/Android/i.test(userAgent)) {
    return "Android";
  }

  if (/iPhone|iPad|iPod/i.test(userAgent)) {
    return "iOS";
  }

  if (/Mac OS X|Macintosh/i.test(userAgent)) {
    return "macOS";
  }

  if (/CrOS/i.test(userAgent)) {
    return "ChromeOS";
  }

  if (/Ubuntu/i.test(userAgent)) {
    return "Ubuntu";
  }

  if (/Linux/i.test(userAgent)) {
    return "Linux";
  }

  return "Unknown OS";
}

export function parseUserAgent(
  userAgent: string | null | undefined,
): ParsedUserAgent {
  const value = userAgent?.trim();

  if (!value) {
    return {
      browser: "Unknown browser",
      os: "Unknown OS",
      device: "desktop",
      label: "Unknown device",
    };
  }

  const browser = detectBrowser(value);
  const os = detectOs(value);
  const device = detectDevice(value);

  return {
    browser,
    os,
    device,
    label: `${browser} on ${os}`,
  };
}
