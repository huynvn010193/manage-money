export function localRequest(headers: Pick<Headers, 'get'>, write = false) {
  const host = headers.get('host');
  if (!host || !/^(127\.0\.0\.1|localhost)(:\d{1,5})?$/.test(host)) return false;
  const origin = headers.get('origin');
  if (!origin) return !write && headers.get('sec-fetch-site') !== 'cross-site';
  return origin === 'http://' + host || origin === 'https://' + host;
}
