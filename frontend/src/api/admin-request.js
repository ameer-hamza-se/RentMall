export async function adminRequest(action, user, fields = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (user) headers.Authorization = 'Bearer ' + (await user.getIdToken());
  const response = await fetch('/admin', {
    method: 'POST',
    headers,
    body: JSON.stringify({ action, ...fields }),
    signal: AbortSignal.timeout(10000),
  });
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(Error(result.error || 'Admin service unavailable.'), { status: response.status });
  return result;
}
