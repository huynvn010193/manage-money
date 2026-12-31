import { appRelease } from '@/lib/app-release';

export const dynamic = 'force-dynamic';

export function GET() {
  return Response.json({ release: appRelease }, { headers: { 'Cache-Control': 'no-store' } });
}
