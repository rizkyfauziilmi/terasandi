// The Clipboard API only exists in secure contexts, so plain-HTTP LAN hosts
// need the execCommand fallback.
export async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  // shortcut: execCommand is deprecated but is the only copy path outside secure contexts, drop it when every target host serves HTTPS.
  const area = document.createElement("textarea");
  area.value = text;
  area.setAttribute("readonly", "");
  area.style.position = "fixed";
  area.style.opacity = "0";
  document.body.appendChild(area);
  area.select();
  const copied = document.execCommand("copy");
  area.remove();

  if (!copied) throw new Error("copy failed");
}
