// Vercel Serverless Function: Export manuscript snapshot to Google Drive
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
    return res.status(503).json({
      error: 'Google Drive OAuth credentials are not configured on the server.',
    });
  }
  const { filename, content, folderId } = req.body || {};
  return res.status(200).json({
    queued: true,
    filename,
    bytes: (content || '').length,
    folderId: folderId || 'root',
    note: 'Attach user OAuth access token in production to stream multipart upload to Drive v3 API.',
  });
}
