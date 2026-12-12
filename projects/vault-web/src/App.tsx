import { useCallback, useEffect, useState } from "react";
import { Authenticator } from "@aws-amplify/ui-react";
import { fetchAuthSession } from "aws-amplify/auth";

const API = import.meta.env.VITE_API_URL as string;

type FileItem = { key: string; name: string; size: number; uploadedAt: string };

async function callApi(body: object) {
  const session = await fetchAuthSession();
  const token = session.tokens?.idToken?.toString();

  const res = await fetch(`${API}/presign`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? data.message ?? "Request failed");
  return data;
}

function Vault({ email, signOut }: { email?: string; signOut?: () => void }) {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [status, setStatus] = useState("");

  const loadFiles = useCallback(async () => {
    try {
      const data = await callApi({ action: "list" });
      const sorted = [...data.files].sort((a: FileItem, b: FileItem) =>
        b.uploadedAt.localeCompare(a.uploadedAt)
      );
      setFiles(sorted);
    } catch (err) {
      setStatus((err as Error).message);
    }
  }, []);

  useEffect(() => {
    loadFiles();
  }, [loadFiles]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setStatus("Requesting upload link...");
      const { url } = await callApi({ action: "upload", filename: file.name });

      setStatus("Uploading...");
      const put = await fetch(url, { method: "PUT", body: file });
      if (!put.ok) throw new Error("Upload to storage failed");

      setStatus(`Uploaded ${file.name}`);
      setTimeout(loadFiles, 2500); // the record is written by an S3 event, a moment later
    } catch (err) {
      setStatus((err as Error).message);
    }
    e.target.value = "";
  }

  async function handleDownload(key: string) {
    try {
      const { url } = await callApi({ action: "download", key });
      window.open(url, "_blank");
    } catch (err) {
      setStatus((err as Error).message);
    }
  }

  return (
    <main style={{ maxWidth: 640, margin: "2rem auto", padding: "0 1rem" }}>
      <header style={{ display: "flex", justifyContent: "space-between" }}>
        <h1>File vault</h1>
        <button onClick={signOut}>Sign out</button>
      </header>
      <p>Signed in as {email}</p>

      <input type="file" onChange={handleUpload} />
      <button onClick={loadFiles} style={{ marginLeft: 8 }}>Refresh</button>
      <p>{status}</p>

      <h2>Your files</h2>
      {files.length === 0 && <p>Nothing uploaded yet.</p>}
      <ul>
        {files.map((f) => (
          <li key={f.key}>
            {f.name} ({(f.size / 1024).toFixed(1)} KB, {new Date(f.uploadedAt).toLocaleString()}){" "}
            <button onClick={() => handleDownload(f.key)}>Download</button>
          </li>
        ))}
      </ul>
    </main>
  );
}

export default function App() {
  return (
    <Authenticator>
      {({ signOut, user }) => (
        <Vault email={user?.signInDetails?.loginId} signOut={signOut} />
      )}
    </Authenticator>
  );
}
