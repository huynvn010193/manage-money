import test from 'node:test';
import assert from 'node:assert/strict';
import { dateLabel, nextMonth, openingBalance, parseDateInput, vietnamDate } from '../src/lib/period';
import { allowsBookRequest } from '../src/lib/request-access';

test('Nhãn kỳ qua giao năm và tháng 2, ngày theo giờ Việt Nam', () => {
  assert.equal(nextMonth('2026-12'), '2027-01');
  assert.equal(nextMonth('2028-02'), '2028-03');
  assert.equal(vietnamDate(new Date('2026-12-31T17:00:00Z')), '2027-01-01');
});
test('Hiển thị dd/mm/yyyy và chuẩn hóa ngày nhập trước khi lưu', () => {
  assert.equal(dateLabel('2027-01-04'), '04/01/2027');
  assert.equal(parseDateInput('04/01/2027'), '2027-01-04');
  assert.equal(parseDateInput('04012027'), '2027-01-04');
  assert.equal(parseDateInput('4/1/2027'), '2027-01-04');
  assert.equal(parseDateInput('2027-01-04'), '2027-01-04');
  assert.equal(parseDateInput('29/02/2028'), '2028-02-29');
  assert.equal(parseDateInput('29/02/2027'), null);
  assert.equal(parseDateInput('31/04/2027'), null);
  assert.equal(parseDateInput('04/01'), null);
  assert.equal(parseDateInput(''), null);
});
test('Phân biệt số dư trống và 0, chỉ nhận số VND nguyên', () => {
  assert.equal(openingBalance(''), null);
  assert.equal(openingBalance('0'), 0);
  assert.equal(openingBalance('1.500.000'), 1500000);
  assert.throws(() => openingBalance('12.34'));
  assert.throws(() => openingBalance('1,5'));
});
test('Chỉ cho ghi từ chính ứng dụng trên máy cá nhân', () => {
  const h = new Headers({ host: '127.0.0.1:3013' });
  assert.ok(allowsBookRequest(h));
  assert.ok(!allowsBookRequest(h, true));
  h.set('origin', 'http://127.0.0.1:3013');
  assert.ok(allowsBookRequest(h, true));
  h.set('origin', 'https://example.org');
  assert.ok(!allowsBookRequest(h, true));
  assert.ok(!allowsBookRequest(new Headers({ host: 'example.org' })));
});

test('Trên Vercel chỉ cho mở sổ Production ở địa chỉ HTTPS đã cấu hình', (t) => {
  const host = 'money-test.vercel.app';
  const origin = 'https://' + host;
  const settings = { VERCEL: '1', VERCEL_ENV: 'production', MANAGE_MONEY_ORIGIN: origin };
  for (const [key, value] of Object.entries(settings)) {
    const previous = process.env[key];
    t.after(() => {
      if (previous === undefined) delete process.env[key];
      else process.env[key] = previous;
    });
    process.env[key] = value;
  }

  assert.ok(allowsBookRequest(new Headers({ host })));
  assert.ok(allowsBookRequest(new Headers({ host, origin }), true));
  assert.ok(!allowsBookRequest(new Headers({ host }), true));
  assert.ok(!allowsBookRequest(new Headers({ host, origin: 'http://' + host }), true));
  assert.ok(!allowsBookRequest(new Headers({ host, origin: 'https://example.org' }), true));
  const navigation = new Headers({ host, 'sec-fetch-site': 'cross-site', 'sec-fetch-dest': 'document' });
  assert.ok(allowsBookRequest(navigation));
  assert.ok(!allowsBookRequest(navigation, true));
  navigation.set('sec-fetch-dest', 'iframe');
  assert.ok(!allowsBookRequest(navigation));
  assert.ok(!allowsBookRequest(new Headers({ host: 'money-preview.vercel.app' })));
  assert.ok(!allowsBookRequest(new Headers({ host: 'localhost' })));
  process.env.VERCEL_ENV = 'preview';
  assert.ok(!allowsBookRequest(new Headers({ host })));
  process.env.VERCEL_ENV = 'production';
  delete process.env.MANAGE_MONEY_ORIGIN;
  assert.ok(!allowsBookRequest(new Headers({ host })));
});
