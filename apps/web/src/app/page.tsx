// Check the API on every page load, not once at build time.
export const dynamic = 'force-dynamic';

async function getApiStatus(): Promise<string> {
  const port = process.env.API_PORT ?? '4000';
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, { cache: 'no-store' });
    const body = (await res.json()) as { status: string; llmProvider: string };
    return `${body.status} (model provider: ${body.llmProvider})`;
  } catch {
    return 'unreachable';
  }
}

export default async function HomePage() {
  return (
    <main>
      <h1>Onboarding Case Reviewer</h1>
      <p>API status: {await getApiStatus()}</p>
    </main>
  );
}
