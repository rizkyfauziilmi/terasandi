"use client";

import { useRef, useState } from "react";

function hasDraggedFiles(event: React.DragEvent<HTMLElement>) {
  return Array.from(event.dataTransfer.types).includes("Files");
}

// Counts nested enter/leave events so the drag state does not flicker while
// the pointer moves over child elements.
export function useFileDrop(
  onDrop: (files: File[]) => void,
  { enabled = true }: { enabled?: boolean } = {},
) {
  const [isDragging, setIsDragging] = useState(false);
  const depth = useRef(0);

  return {
    isDragging,
    handlers: {
      onDragEnter(event: React.DragEvent<HTMLElement>) {
        if (!enabled || !hasDraggedFiles(event)) return;
        event.preventDefault();
        depth.current += 1;
        setIsDragging(true);
      },
      onDragOver(event: React.DragEvent<HTMLElement>) {
        if (!enabled || !hasDraggedFiles(event)) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      },
      onDragLeave() {
        if (!enabled) return;
        depth.current = Math.max(0, depth.current - 1);
        if (depth.current === 0) setIsDragging(false);
      },
      onDrop(event: React.DragEvent<HTMLElement>) {
        if (!enabled) return;
        event.preventDefault();
        depth.current = 0;
        setIsDragging(false);
        const files = Array.from(event.dataTransfer.files);
        if (files.length > 0) onDrop(files);
      },
    },
  };
}
