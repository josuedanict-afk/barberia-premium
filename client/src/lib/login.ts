export async function readLoginResponse(response: Response) {
  const json = response.headers.get("content-type")?.includes("application/json");
  const data: unknown = json ? await response.json().catch(() => null) : null;
  if (!response.ok || !data || typeof data !== "object") {
    if (data && typeof data === "object" && "error" in data && typeof data.error === "string") {
      throw new Error(data.error);
    }
    throw new Error(`El servicio de acceso no está disponible (HTTP ${response.status}). Inténtalo de nuevo más tarde.`);
  }
  return data;
}

export async function signIn(email: string, password: string) {
  const response = await fetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const data = await readLoginResponse(response);
  if (!("token" in data) || typeof data.token !== "string" || !data.token) {
    throw new Error("El servidor no devolvió una sesión válida.");
  }
  return data.token;
}
