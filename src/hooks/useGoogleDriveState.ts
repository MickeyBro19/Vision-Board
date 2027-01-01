import { useCallback, useEffect, useRef, useState } from "react";

const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.appdata";
const FILE_NAME = "daydream-data-v1.json";
const LEGACY_KEY = "daydream-journeys-v1";
const API = "https://www.googleapis.com/drive/v3";
const UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";

type Journey = { id: string; name: string; createdAt: string; boards: unknown[] };
type GoogleTokenResponse = { access_token?: string; expires_in?: number; error?: string; error_description?: string };
type GoogleTokenClient = { requestAccessToken: (options?: { prompt?: string }) => void };
type DriveFile = { id: string; name: string };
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
  const [configured, setConfigured] = useState(Boolean(clientId?.trim()));
  const tokenRef = useRef<string | null>(null);
  const expiresAtRef = useRef(0);
  const fileIdRef = useRef<string | null>(null);
  const lastSavedRef = useRef<string | null>(null);
  const loadedRef = useRef(false);
  const writeQueueRef = useRef<Promise<void>>(Promise.resolve());
  const tokenClientRef = useRef<GoogleTokenClient | null>(null);
  const pendingLoginRef = useRef<((token: string) => void) | null>(null);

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
      throw new Error("Google authorization expired. Sign in again to continue.");
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(`Google Drive request failed (${response.status}). ${detail.slice(0, 180)}`);
    }
    return response;
  }, []);

  const save = useCallback(async (data: T) => {
    const body = JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), journeys: data });
    if (!fileIdRef.current) {
      const boundary = "daydream_" + crypto.randomUUID().replace(/-/g, "");
      const metadata = { name: FILE_NAME, parents: ["appDataFolder"], mimeType: "application/json" };
      const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${body}\r\n--${boundary}--`;
      const response = await api(`${UPLOAD_API}/files?uploadType=multipart&fields=id`, {
        method: "POST",
        headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
        body: multipart,
      });
      const created = await response.json() as { id?: string };
      if (!created.id) throw new Error("Google Drive did not return a file ID.");
      fileIdRef.current = created.id;
      return;
    }
    await api(`${UPLOAD_API}/files/${encodeURIComponent(fileIdRef.current)}?uploadType=media`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body,
    });
  }, [api]);

  const loadFromDrive = useCallback(async () => {
    setStatus("loading");
    const listResponse = await api(`${API}/files?spaces=appDataFolder&q=${encodeURIComponent(`name='${FILE_NAME}' and trashed=false`)}&pageSize=1&fields=files(id,name)`);
    const listed = await listResponse.json() as { files?: DriveFile[] };
    const file = listed.files?.[0];
    if (file?.id) {
      fileIdRef.current = file.id;
      const contentResponse = await api(`${API}/files/${encodeURIComponent(file.id)}?alt=media`);
      const payload = await contentResponse.json() as { version?: number; journeys?: T };
      if (payload.version !== 1 || !Array.isArray(payload.journeys)) throw new Error("The Daydream data file has an unsupported or invalid format. Your Drive data was not overwritten.");
      setValue(payload.journeys);
      lastSavedRef.current = JSON.stringify(payload.journeys);
    } else {
      fileIdRef.current = null;
      let legacy: T = [] as unknown as T;
      try {
        const raw = localStorage.getItem(LEGACY_KEY);
        if (raw) {
          const parsed: unknown = JSON.parse(raw);
          if (Array.isArray(parsed)) legacy = parsed as T;
        }
      } catch { /* Invalid legacy browser data is left untouched for manual recovery. */ }
      setValue(legacy);
      if (legacy.length) await save(legacy);
      lastSavedRef.current = legacy.length ? JSON.stringify(legacy) : null;
    }
    loadedRef.current = true;
    setStatus("ready");
    setError("");
  }, [api, save]);

  const signIn = useCallback(async () => {
    if (!clientId?.trim()) {
      setConfigured(false);
      setError("Google sign-in is not configured yet. Add VITE_GOOGLE_CLIENT_ID to the deployment environment.");
      setStatus("error");
      return;
    }
    if (!window.google?.accounts?.oauth2) {
      setError("Google Identity Services has not loaded. Check your connection and reload Daydream.");
      setStatus("error");
      return;
    }
    try {
      const token = await new Promise<string>((resolve, reject) => {
        pendingLoginRef.current = resolve;
        tokenClientRef.current = window.google!.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope: DRIVE_SCOPE,
          callback: (response) => {
            pendingLoginRef.current = null;
            if (response.error || !response.access_token) {
              reject(new Error(response.error_description || response.error || "Google sign-in was not completed."));
              return;
            }
            tokenRef.current = response.access_token;
            expiresAtRef.current = Date.now() + (response.expires_in ?? 3600) * 1000;
            resolve(response.access_token);
          },
          error_callback: (oauthError) => {
            pendingLoginRef.current = null;
            reject(new Error(oauthError.message || "Google sign-in popup failed. Allow popups and try again."));
          },
        });
        tokenClientRef.current.requestAccessToken({ prompt: "select_account" });
      });
      if (!token) return;
      if (!loadedRef.current) await loadFromDrive();
      else { setStatus("ready"); setError(""); }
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
    fileIdRef.current = null;
    lastSavedRef.current = null;
    loadedRef.current = false;
    setValue([] as unknown as T);
    setStatus("signed-out");
    setError("");
    if (token && window.google?.accounts?.oauth2) {
      window.google.accounts.oauth2.revoke(token, () => undefined);
    }
  }, [save, value]);

  useEffect(() => {
    if (!loadedRef.current || status !== "ready") return;
    const snapshot = value;
    const timer = window.setTimeout(() => {
      setStatus("saving");
      writeQueueRef.current = writeQueueRef.current
        .catch(() => undefined)
        .then(() => save(snapshot))
        .then(() => { if (loadedRef.current) setStatus("ready"); setError(""); })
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
