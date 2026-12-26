export async function crmFetch(input: string, init?: RequestInit) {
  const response = await fetch(input,init);
  if (response.status === 401) {
    const next = location.pathname + location.search;
    location.replace("/login?expired=1&next=" + encodeURIComponent(next));
  }
  return response;
}
