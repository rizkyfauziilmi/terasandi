"use client";

import { useDropzone } from "react-dropzone";

type UseFileDropOptions = { enabled?: boolean };

export function useFileDrop(
  onDrop: (files: File[]) => void,
  { enabled = true }: UseFileDropOptions = {},
) {
  const { getRootProps, isDragActive } = useDropzone({
    onDrop: (acceptedFiles) => {
      if (acceptedFiles.length > 0) {
        onDrop(acceptedFiles);
      }
    },
    disabled: !enabled,
    multiple: true,
    noClick: true,
    noKeyboard: true,
    noPaste: true,
  });
  const {
    ref,
    onDragEnter,
    onDragOver,
    onDragLeave,
    onDrop: handleDrop,
  } = getRootProps();

  return {
    isDragging: isDragActive,
    handlers: {
      ref,
      onDragEnter,
      onDragOver,
      onDragLeave,
      onDrop: handleDrop,
    },
  };
}
