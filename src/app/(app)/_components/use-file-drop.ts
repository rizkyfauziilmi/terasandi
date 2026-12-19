"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";

import {
  readUploadEntriesFromDataTransfer,
  type UploadEntry,
} from "@/lib/files/upload-entries";

type UseFileDropOptions = { enabled?: boolean };

function hasFiles(event: DragEvent<HTMLElement>) {
  return Array.from(event.dataTransfer.types).includes("Files");
}

export function useFileDrop(
  onDrop: (entries: UploadEntry[]) => void,
  { enabled = true }: UseFileDropOptions = {},
) {
  const [isDragging, setIsDragging] = useState(false);
  const depthRef = useRef(0);
  const onDropRef = useRef(onDrop);

  useEffect(() => {
    onDropRef.current = onDrop;
  }, [onDrop]);

  function reset() {
    depthRef.current = 0;
    setIsDragging(false);
  }

  return {
    isDragging: enabled && isDragging,
    reset,
    handlers: {
      onDragEnter: (event: DragEvent<HTMLElement>) => {
        if (!enabled || !hasFiles(event)) return;

        event.preventDefault();
        depthRef.current += 1;
        setIsDragging(true);
      },
      onDragOver: (event: DragEvent<HTMLElement>) => {
        if (!enabled || !hasFiles(event)) return;

        event.preventDefault();
        event.dataTransfer.dropEffect = "copy";
      },
      onDragLeave: (event: DragEvent<HTMLElement>) => {
        if (!enabled || !hasFiles(event)) return;

        depthRef.current = Math.max(0, depthRef.current - 1);

        if (depthRef.current === 0) setIsDragging(false);
      },
      onDrop: (event: DragEvent<HTMLElement>) => {
        if (!enabled || !hasFiles(event)) return;

        event.preventDefault();
        reset();
        void readUploadEntriesFromDataTransfer(event.dataTransfer).then(
          (entries) => {
            if (entries.length > 0) onDropRef.current(entries);
          },
        );
      },
    },
  };
}
