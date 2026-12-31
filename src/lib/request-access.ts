export function allowsBookRequest(headers: Pick<Headers, 'get'>, write = false) {
  const host = headers.get('host');
  if (!host) return false;

  const httpsOrigin = 'https://' + host;
  const onVercel = process.env.VERCEL === '1';
  if (onVercel) {
    // The configured production domain is the only Vercel origin that serves the book.
    if (process.env.VERCEL_ENV !== 'production' || process.env.MANAGE_MONEY_ORIGIN !== httpsOrigin)
      return false;
  } else if (!/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(host)) {
    return false;
  }

  const origin = headers.get('origin');
  if (headers.get('sec-fetch-site') === 'cross-site') {
    return onVercel && !write && !origin && headers.get('sec-fetch-dest') === 'document';
  }
  if (!origin) return !write;
  return origin === httpsOrigin || (!onVercel && origin === 'http://' + host);
}
