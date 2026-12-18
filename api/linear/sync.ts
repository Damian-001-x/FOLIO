// Vercel Serverless Function: Sync editorial Kanban tasks to Linear GraphQL API
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  const apiKey = process.env.LINEAR_API_KEY;
  if (!apiKey) return res.status(503).json({ error: 'LINEAR_API_KEY is not configured.' });

  const { teamId, title, description, priority = 3 } = req.body || {};
  if (!teamId || !title) return res.status(400).json({ error: 'teamId and title are required.' });

  const query = `mutation IssueCreate($input: IssueCreateInput!) {
    issueCreate(input: $input) { success issue { id identifier url title } }
  }`;

  try {
    const r = await fetch('https://api.linear.app/graphql', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: apiKey },
      body: JSON.stringify({ query, variables: { input: { teamId, title, description, priority } } }),
    });
    const data = await r.json();
    return res.status(r.status).json(data);
  } catch (err: any) {
    return res.status(500).json({ error: err?.message || 'Linear sync failed' });
  }
}
