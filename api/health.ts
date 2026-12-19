export default function handler(_req: any, res: any) {
  res.status(200).json({
    status: 'ok',
    service: 'FOLIO Publishing & Narrative Intelligence Suite',
    timestamp: new Date().toISOString(),
    routes: ['/api/ai/generate', '/api/ai/character-studio', '/api/ai/outsource', '/api/admin/manage', '/api/linear/sync', '/api/drive/export'],
  });
}
