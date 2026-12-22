let token = "";
export function signIn(value: string) {
  token = value;
}
export async function request<T>(
  route: string,
  data?: unknown,
  progress?: (line: string[]) => void,
): Promise<T | undefined> {
  const res = await fetch("/api/" + route, {
    method: data ? "POST" : "GET",
    headers: {
      "X-Pulse": "console",
      "Content-Type": "application/json",
      ...(token ? { Authorization: "Bearer " + token } : {}),
    },
    body: data ? JSON.stringify(data) : undefined,
    signal: AbortSignal.timeout(15000),
  });
  if (res.status === 204) return;
  if (progress && res.ok && res.body) {
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      const events = (buffer + value).split("\n");
      buffer = events.pop() || "";
      for (const event of events) {
        const data = JSON.parse(event);
        if (data.line) progress(data.line);
        if (data.result) return data.result;
      }
    }
    throw new Error("Investigation interrupted. Try again.");
  }
  const result = await res.json();
  if (!res.ok)
    throw new Error(
      res.status === 401
        ? "Sign in"
        : typeof result.detail === "string"
          ? result.detail
          : "Check your inputs and try again.",
    );
  return result;
}
