import { exportPeriod } from '@/lib/excel-export';
import { allowsBookRequest } from '@/lib/request-access';

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const notFound = () => new Response('Không tìm thấy kỳ để xuất Excel.', { status: 404, headers });
  if (!allowsBookRequest(request.headers) || request.headers.get('sec-fetch-site') === 'cross-site') {
    return notFound();
  }

  try {
    const { id } = await params;
    const fullReport = new URL(request.url).searchParams.get('mau') === 'bao-cao-tong';
    const result = await exportPeriod(id, fullReport);
    if (!result) return notFound();
    const filename = `${fullReport ? 'thu-chi' : 'manage-money'}-${result.month}.xlsx`;
    return new Response(result.file, {
      headers: {
        ...headers,
        'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    });
  } catch {
    return new Response('Chưa xuất được Excel. Hãy thử lại.', { status: 503, headers });
  }
}
