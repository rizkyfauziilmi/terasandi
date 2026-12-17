// Browser bytes go straight to storage with the presigned POST form, never
// through the app server.
export function postToStorage(
  url: string,
  fields: Record<string, string>,
  file: File,
  onProgress?: (progress: number) => void,
) {
  return new Promise<string | undefined>((resolve) => {
    const body = new FormData();
    for (const [key, value] of Object.entries(fields)) {
      body.append(key, value);
    }
    // The file part must come last for the POST policy to match.
    body.append("file", file);

    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (!event.lengthComputable) return;
        onProgress(Math.round((event.loaded / event.total) * 100));
      };
    }
    xhr.onload = () =>
      resolve(
        xhr.status >= 200 && xhr.status < 300
          ? undefined
          : `Could not upload ${file.name}.`,
      );
    xhr.onerror = () => resolve(`Could not upload ${file.name}.`);
    xhr.send(body);
  });
}
