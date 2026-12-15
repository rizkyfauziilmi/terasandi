import { fileKindFromMime, FILE_ICONS } from "@/lib/files/record";

export function FileTypeIcon({
  className,
  mimeType,
}: {
  className?: string;
  mimeType: string;
}) {
  const Icon = FILE_ICONS[fileKindFromMime(mimeType)];

  return <Icon aria-hidden="true" className={className} />;
}
