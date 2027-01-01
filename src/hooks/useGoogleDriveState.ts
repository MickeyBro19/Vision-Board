import { useCallback, useEffect, useRef, useState } from "react";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive.appdata";
const FOLDER_NAME = "Daydream";
const FILE_NAME = "daydream-boards.json";
const LEGACY_FILE_NAME = "daydream-data-v1.json";
const LEGACY_KEY = "daydream-journeys-v1";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";

type Journey = { id: string; name: string; createdAt: string; boards: unknown[] };
type GoogleTokenResponse = { access_token?: string; expires_in?: number; error?: string; error_description?: string };
type GoogleTokenClient = { requestAccessToken: (options?: { prompt?: string }) => void };
type DriveFile = { id: string; name: string; mimeType?: string; modifiedTime?: string };
type GoogleIdentity = {
  accounts: {
    oauth2: {
      initTokenClient: (options: {
        client_id: string;
        scope: string;
        callback: (response: GoogleTokenResponse) => void;
        error_callback?: (error: { type?: string; message?: string }) => void;
      }) => GoogleTokenClient;
      revoke: (token: string, callback?: () => void) => void;
    };
  };
};
declare global { interface Window { google?: GoogleIdentity } }

const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

export function useGoogleDriveState<T extends Journey[]>() {
  const [value, setValue] = useState<T>([] as unknown as T);
  const [status, setStatus] = useState<"signed-out" | "loading" | "ready" | "saving" | "error" | "needs-reauth">("signed-out");
  const [error, setError] = useState("");
  const [configured] = useState(Boolean(clientId?.trim()));
  const tokenRef = useRef<string | null>(null);
  const expiresAtRef = useRef(0);
  const folderIdRef = useRef<string | null>(null);
  const fileIdRef = useRef<string | null>(null);
  const lastSavedRef = useRef<string | null>(null);
  const loadedRef = useRef(false);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());

  const api = useCallback(async (path: string, init: RequestInit = {}) => {
    const token = tokenRef.current;
    if (!token || Date.now() >= expiresAtRef.current - 30_000) {
      tokenRef.current = null;
      setStatus("needs-reauth");
      throw new Error("Your Google session expired. Sign in again to continue saving.");
    }
    const response = await fetch(path, {
      ...init,
      headers: { Authorization: `Bearer ${token}`, ...(init.headers || {}) },
    });
    if (response.status === 401) {
      tokenRef.current = null;
      setStatus("needs-reauth");
      throw new Error("Google authorisation expired. Sign in again to continue.");
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`Google Drive request failed (${response.status}). ${detail.slice(0, 180)}`);
    }
    return response;
  }, []);

  const ensureFolder = useCallback(async () => {
    const query = encodeURIComponent(`name='${FOLDER_NAME}' and mimeType='application/vnd.google-apps.folder' and trashed=false`);
    const response = await api(`${API}/files?q=${query}&spaces=drive&pageSize=100&fields=files(id,name,modifiedTime)`);
    const result = await response.json() as { files?: DriveFile[] };
    const existing = result.files?.[0];
    if (existing?.id) {
      folderIdRef.current = existing.id;
      return existing.id;
    }
    const createdResponse = await api(`${API}/files?fields=id,name`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: FOLDER_NAME, mimeType: "application/vnd.google-apps.folder" }),
    });
    const created = await createdResponse.json() as DriveFile;
    if (!created.id) throw new Error("Google Drive did not return the Daydream folder ID.");
    folderIdRef.current = created.id;
    return created.id;
  }, [api]);

  const save = useCallback(async (data: T) => {
    const folderId = folderIdRef.current;
    if (!folderId) throw new Error("The Daydream Drive folder is not ready. Reconnect to Google Drive.");
    const body = JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), journeys: data });
    if (!fileIdRef.current) {
      const boundary = "daydream_" + crypto.randomUUID().replace(/-/g, "");
      const metadata = { name: FILE_NAME, parents: [folderId], mimeType: "application/json" };
      const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n--${boundary}--`;
      const response = await api(`${UPLOAD_API}/files?uploadType=multipart&fields=id`, {
        method: "POST",
        headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
        body: multipart,
      });
      const created = await response.json() as { id?: string };
      if (!created.id) throw new Error("Google Drive did not return the Daydream data file ID.");
      fileIdRef.current = created.id;
      return;
    }
    await api(`${UPLOAD_API}/files/${encodeURIComponent(fileIdRef.current)}?uploadType=media`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body,
    });
  }, [api]);

  const readJourneyFile = useCallback(async (file: DriveFile) => {
    const response = await api(`${API}/files/${encodeURIComponent(file.id)}?alt=media`);
    const payload = await response.json() as { version?: number; journeys?: T };
    if (payload.version !== 1 || !Array.isArray(payload.journeys)) {
      throw new Error("The Daydream data file is invalid or uses an unsupported version. The file was left untouched.");
    }
    fileIdRef.current = file.id;
    setValue(payload.journeys);
    lastSavedRef.current = JSON.stringify(payload.journeys);
  }, [api]);

  const loadFromDrive = useCallback(async () => {
    setStatus("loading");
    const folderId = await ensureFolder();
    const fileQuery = encodeURIComponent(`'${folderId}' in parents and name='${FILE_NAME}' and trashed=false`);
    const fileResponse = await api(`${API}/files?q=${fileQuery}&spaces=drive&pageSize=100&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)`);
    const fileResult = await fileResponse.json() as { files?: DriveFile[] };
    const existingFile = fileResult.files?.[0];

    if (existingFile) {
      await readJourneyFile(existingFile);
    } else {
      // Migrate data from the earlier hidden app-data implementation when present.
      const legacyQuery = encodeURIComponent(`name='${LEGACY_FILE_NAME}' and trashed=false`);
      const legacyResponse = await api(`${API}/files?q=${legacyQuery}&spaces=appDataFolder&pageSize=1&fields=files(id,name)`);
      const legacyResult = await legacyResponse.json() as { files?: DriveFile[] };
      const legacyFile = legacyResult.files?.[0];
      let initial: T = [] as unknown as T;
      if (legacyFile) {
        const content = await api(`${API}/files/${encodeURIComponent(legacyFile.id)}?alt=media`);
        const payload = await content.json() as { version?: number; journeys?: T };
        if (payload.version === 1 && Array.isArray(payload.journeys)) initial = payload.journeys;
      } else {
        try {
          const raw = localStorage.getItem(LEGACY_KEY);
          if (raw) {
            const parsed: unknown = JSON.parse(raw);
            if (Array.isArray(parsed)) initial = parsed as T;
          }
        } catch { /* Leave invalid legacy browser data untouched for manual recovery. */ }
      }
      setValue(initial);
      fileIdRef.current = null;
      await save(initial);
      lastSavedRef.current = JSON.stringify(initial);
    }

    loadedRef.current = true;
    setStatus("ready");
    setError("");
  }, [api, ensureFolder, readJourneyFile, save]);

  const signIn = useCallback(async () => {
    if (!clientId?.trim()) {
      setError("Google sign-in is not configured yet. Add VITE_GOOGLE_CLIENT_ID to the deployment environment.");
      setStatus("error");
      return;
    }
    if (!window.google?.accounts?.oauth2) {
      setError("Google Identity Services has not loaded. Check your connection and reload Daydream.");
      setStatus("error");
      return;
    }
    setStatus("loading");
    setError("");
    try {
      await new Promise<void>((resolve, reject) => {
        window.google!.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: DRIVE_SCOPE,
          callback: (response) => {
            if (response.error || !response.access_token) {
              reject(new Error(response.error_description || response.error || "Google sign-in was not completed."));
              return;
            }
            tokenRef.current = response.access_token;
            expiresAtRef.current = Date.now() + (response.expires_in ?? 3600) * 1000;
            resolve();
          },
          error_callback: (oauthError) => reject(new Error(oauthError.message || "Google sign-in popup failed. Allow popups and try again.")),
        }).requestAccessToken({ prompt: "select_account" });
      });
      await loadFromDrive();
    } catch (cause) {
      tokenRef.current = null;
      setStatus("error");
      setError(cause instanceof Error ? cause.message : "Unable to connect to Google Drive.");
    }
  }, [loadFromDrive]);

  const signOut = useCallback(async () => {
    const token = tokenRef.current;
    if (loadedRef.current && token) {
      try {
        await writeQueueRef.current.catch(() => undefined);
        if (JSON.stringify(value) !== lastSavedRef.current) await save(value);
      } catch (cause) {
        setStatus("error");
        setError(cause instanceof Error ? `Sign-out paused because the latest changes could not be saved: ${cause.message}` : "Sign-out paused because changes could not be saved.");
        return;
      }
    }
    tokenRef.current = null;
    expiresAtRef.current = 0;
    folderIdRef.current = null;
    fileIdRef.current = null;
    lastSavedRef.current = null;
    loadedRef.current = false;
    setValue([] as unknown as T);
    setStatus("signed-out");
    setError("");
    if (token && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(token, () => undefined);
  }, [save, value]);

  useEffect(() => {
    if (!loadedRef.current || status !== "ready") return;
    const snapshot = value;
    const serialized = JSON.stringify(snapshot);
    if (serialized === lastSavedRef.current) return;
    const timer = window.setTimeout(() => {
      setStatus("saving");
      writeQueueRef.current = writeQueueRef.current
        .catch(() => undefined)
        .then(() => save(snapshot))
        .then(() => { lastSavedRef.current = serialized; if (loadedRef.current) setStatus("ready"); setError(""); })
        .catch((cause: unknown) => {
          if (loadedRef.current) setStatus(tokenRef.current ? "error" : "needs-reauth");
          setError(cause instanceof Error ? cause.message : "Could not save to Google Drive.");
        });
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [value, status, save]);

  useEffect(() => {
    const clearOnClose = () => {
      tokenRef.current = null;
      expiresAtRef.current = 0;
    };
    window.addEventListener("pagehide", clearOnClose);
    return () => window.removeEventListener("pagehide", clearOnClose);
  }, []);

  return { value, setValue, status, error, configured, signIn, signOut, signedIn: loadedRef.current };
}
