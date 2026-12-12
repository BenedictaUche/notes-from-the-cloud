import { useState } from "react";
import { Authenticator } from "@aws-amplify/ui-react";
import { fetchAuthSession } from "aws-amplify/auth";

const API = import.meta.env.VITE_API_URL as string;

type FileItem = { key: string; name: string };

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

export default function App() {
  const [files, setFiles] = useState<FileItem[]>([]);
  const [status, setStatus] = useState("");

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      setStatus("Requesting upload link...");
      const { key, url } = await callApi({ action: "upload", filename: file.name });

      setStatus("Uploading...");
      const put = await fetch(url, { method: "PUT", body: file });
      if (!put.ok) throw new Error("Upload to storage failed");

      setFiles((prev) => [...prev, { key, name: file.name }]);
      setStatus(`Uploaded ${file.name}`);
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
    <Authenticator>
      {({ signOut, user }: {
        signOut?: () => void;
        user?: { signInDetails?: { loginId?: string } };
      }) => (
        <main style={{ maxWidth: 640, margin: "2rem auto", padding: "0 1rem" }}>
          <header style={{ display: "flex", justifyContent: "space-between" }}>
            <h1>File vault</h1>
            <button onClick={signOut}>Sign out</button>
          </header>
          <p>Signed in as {user?.signInDetails?.loginId}</p>

          <input type="file" onChange={handleUpload} />
          <p>{status}</p>

          <h2>Files from this session</h2>
          {files.length === 0 && <p>Nothing uploaded yet.</p>}
          <ul>
            {files.map((f) => (
              <li key={f.key}>
                {f.name} <button onClick={() => handleDownload(f.key)}>Download</button>
              </li>
            ))}
          </ul>
        </main>
      )}
    </Authenticator>
  );
}
