import type { Attachment, AttachmentKind, StudyItem } from "./types";

export interface UploadProgress {
  loaded: number;
  total: number;
  percent: number;
}

export interface StagedUploadResult {
  stagedId: string;
  original_name: string;
  mime_type: string;
  kind: AttachmentKind;
  size_bytes: number;
}

export function startStagedFileUpload(
  file: File,
  onProgress?: (progress: UploadProgress) => void
): { promise: Promise<StagedUploadResult>; abort: () => void } {
  const xhr = new XMLHttpRequest();

  const promise = new Promise<StagedUploadResult>((resolve, reject) => {
    const url = `/api/uploads/staged?filename=${encodeURIComponent(file.name)}`;
    xhr.open("POST", url, true);
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        const percent = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        onProgress({ loaded: evt.loaded, total: evt.total, percent });
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300 && data.staged) {
          resolve(data.staged as StagedUploadResult);
        } else {
          reject(new Error(data.error || `Error HTTP ${xhr.status} al subir ${file.name}`));
        }
      } catch {
        reject(new Error(`Respuesta inválida del servidor (HTTP ${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(new Error(`Error de red al subir "${file.name}".`));
    };

    xhr.onabort = () => {
      reject(new Error("ABORTED"));
    };

    xhr.send(file);
  });

  return {
    promise,
    abort: () => xhr.abort(),
  };
}

export function uploadFileWithProgress(
  itemId: number,
  file: File,
  onProgress?: (progress: UploadProgress) => void
): Promise<{ attachment: Attachment; item: StudyItem }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const url = `/api/items/${itemId}/upload?filename=${encodeURIComponent(file.name)}`;

    xhr.open("POST", url, true);
    xhr.setRequestHeader("X-File-Name", encodeURIComponent(file.name));
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        const percent = Math.min(100, Math.round((evt.loaded / evt.total) * 100));
        onProgress({ loaded: evt.loaded, total: evt.total, percent });
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || "{}");
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(data);
        } else {
          reject(new Error(data.error || `Error HTTP ${xhr.status} al subir ${file.name}`));
        }
      } catch {
        reject(new Error(`Respuesta inválida del servidor (HTTP ${xhr.status})`));
      }
    };

    xhr.onerror = () => {
      reject(
        new Error(
          `Error de red al subir "${file.name}". Verificá la conexión con el servidor.`
        )
      );
    };

    xhr.onabort = () => {
      reject(new Error(`Subida cancelada para "${file.name}".`));
    };

    xhr.send(file);
  });
}
