// Run against the production build with a disposable replica set, never .env.local.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { MongoClient } from 'mongodb';
import { chromium } from 'playwright-core';

test(
  'Enter ghi từng dòng rồi xuống cùng cột, giữ ngày và tài khoản',
  { timeout: 60000 },
  async (t) => {
    const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    t.after(() => replica.stop());
    const uri = replica.getUri();
    const client = new MongoClient(uri);
    t.after(() => client.close());
    const c = client.db('test_money').collection('ledger');
    const probe = createServer();
    probe.listen(0, '127.0.0.1');
    await once(probe, 'listening');
    const port = probe.address().port;
    probe.close();
    await once(probe, 'close');
    const url = 'http://127.0.0.1:' + port + '/';
    const server = spawn(
      process.execPath,
      ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', String(port)],
      {
        env: {
          ...process.env,
          MONGODB_URI: uri,
          MONGODB_DB: 'test_money',
          MONGODB_COLLECTION: 'ledger',
          SAVINGS_PIN: '01234',
          SAVINGS_SESSION_SECRET: 'savings-keyboard-test-only-secret-01234',
          MANAGE_MONEY_RELEASE: 'test-current',
        },
        stdio: ['ignore', 'pipe', 'inherit'],
      },
    );
    t.after(async () => {
      if (server.exitCode === null) {
        server.kill();
        await once(server, 'exit');
      }
    });
    for (let i = 0; i < 50; i++) {
      if (
        await fetch(url).then(
          (r) => r.ok,
          () => false,
        )
      )
        break;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const browser = await chromium.launch(
      process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' },
    );
    t.after(() => browser.close());
    const page = await browser.newPage({ locale: 'vi-VN' });
    page.setDefaultTimeout(6500);
    await page.goto(url);
    const click = (name) => page.getByRole('button', { name, exact: true }).click();
    const cell = (name, scope = '.draft-row') =>
      page.locator(scope + ' [data-field="' + name + '"]');
    const saved = () =>
      page.waitForFunction(
        () => document.querySelector('.sheet-info [role=status]')?.textContent === 'Đã lưu',
      );
    const focused = (element) => element.evaluate((el) => el === document.activeElement);
    const count = () => c.countDocuments({ type: 'transaction', voided_at: null });
    await click('Mở kỳ đầu tiên');
    await page.fill('input[name=opening]', '1000000');
    await page.click('dialog[open] button:not([type=button])');
    await page.locator('.sheet').waitFor();
    const tools = page.getByRole('button', { name: 'Công cụ tài chính', exact: true });
    assert.equal(await tools.getAttribute('aria-expanded'), 'false');
    const toolsPanel = page.locator('[id="' + await tools.getAttribute('aria-controls') + '"]');
    assert.equal(await toolsPanel.evaluate((el) => el.inert && el.getBoundingClientRect().height === 0), true);
    const statisticsShortcut = page.getByRole('button', { name: 'Thống kê Xem các kỳ' });
    assert.equal(await statisticsShortcut.evaluate((button) => {
      button.focus();
      return document.activeElement === button;
    }), false);
    assert.equal(await c.countDocuments({ type: 'period' }), 1);
    await click('Tạo tài khoản');
    await page.locator('dialog[open] input[placeholder*="Ví dụ"]').fill('Ví A');
    await click('Thêm tài khoản');
    await page.locator('.draft-row').waitFor();
    await click('Tài khoản (1)');
    await page.locator('dialog[open] input[placeholder*="Ví dụ"]').fill('Ví B');
    await click('Thêm tài khoản');
    await page.locator('dialog[open]').waitFor({ state: 'hidden' });
    await cell('account').selectOption({ label: 'Ví B' });
    const date = await cell('date').inputValue();
    assert.match(date, /^\d{2}\/\d{2}\/\d{4}$/);
    assert.equal(await page.locator('.subtotal + .draft-row').count(), 1);
    assert.equal(await page.locator('tr.subtotal td').first().innerText(), 'Đã chi ngày ' + date);
    assert.equal(await page.locator('tr.subtotal td').nth(1).innerText(), '0 đ');
    const account = await cell('account').inputValue();
    for (let i = 1; i <= 3; i++) {
      await cell('group').fill('Ăn uống');
      await cell('title').fill('Ăn sáng ' + i);
      await page.keyboard.press('Tab');
      await page.keyboard.type('35000');
      await page.keyboard.press('Enter');
      await saved();
      assert.ok(await focused(cell('amount')));
      assert.equal(await cell('date').inputValue(), date);
      assert.equal(await cell('account').inputValue(), account);
      assert.equal(await cell('title').inputValue(), '');
      assert.equal(await cell('amount').inputValue(), '');
      assert.equal(await count(), i);
      assert.equal(await page.locator('.saved-row + .draft-row').count(), 1);
    }
    assert.equal(await page.locator('.spent dd').innerText(), '105.000 đ');
    await cell('title').fill('Nhập thiếu');
    await cell('title').press('Enter');
    assert.ok(await focused(cell('amount')));
    assert.equal(await count(), 3);
    await cell('amount').press('Escape');
    await cell('kind').selectOption('income');
    await cell('amount').fill('250000');
    await cell('title').fill('Nhận thêm');
    // Drop the reply after MongoDB commits. Retrying must not duplicate the transaction.
    await page.route(
      url,
      async (route) => {
        await route.fetch();
        await route.abort('failed');
      },
      { times: 1 },
    );
    await cell('title').press('Enter');
    await page.locator('.sheet-info [role=alert]').waitFor();
    assert.equal(await cell('title').inputValue(), 'Nhận thêm');
    assert.equal(await count(), 4);
    await cell('title').press('Enter');
    await saved();
    assert.equal(await count(), 4);
    assert.ok(await focused(cell('title')));
    await page.reload();
    await page.locator('.saved-row').first().waitFor();
    const row = (n) => page.locator('.saved-row [data-field=amount]').nth(n);
    await row(0).click();
    await page.keyboard.type('45000');
    await page.keyboard.press('Enter');
    await saved();
    assert.ok(await focused(row(1)));
    await page.keyboard.type('75000');
    await page.keyboard.press('Escape');
    assert.equal(await row(1).inputValue(), '35.000');
    assert.equal(await page.locator('.spent dd').innerText(), '115.000 đ');
    const expenseRow = page.locator('.saved-row').filter({
      has: page.locator('[data-field=title][value="Ăn sáng 2"]'),
    });
    const highlight = (scope) => scope.getByRole('button', { name: 'Đánh dấu nổi bật', exact: true });
    await highlight(expenseRow).click();
    await expenseRow.and(page.locator('[data-highlighted=true]')).waitFor();
    assert.deepEqual(await expenseRow.evaluate(async (el) => {
      await Promise.all(el.getAnimations().map((animation) => animation.finished));
      const fields = [...el.querySelectorAll('[data-field]')];
      return {
        background: getComputedStyle(el).backgroundColor,
        darkAndBold: fields.every((field) => {
          const style = getComputedStyle(field);
          return style.color === 'rgb(28, 41, 38)' && style.fontWeight === '700';
        }),
      };
    }), { background: 'rgb(255, 226, 223)', darkAndBold: true });
    assert.equal(await page.locator('.spent dd').innerText(), '115.000 đ');
    assert.equal(await count(), 4);
    for (const width of [360, 375, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
    }
    await page.setViewportSize({ width: 360, height: 710 });
    const expectMobileSheet = async (dialog, full = false) => {
      await dialog.waitFor();
      assert.ok(await dialog.evaluate(async (el, fullHeight) => {
        await Promise.all(el.getAnimations().map((animation) => animation.finished));
        const bounds = el.getBoundingClientRect();
        return el.matches('dialog.mobile-sheet-dialog[open]') &&
          Math.abs(bounds.width - window.innerWidth) < 1 &&
          Math.abs(bounds.bottom - window.innerHeight) < 1 &&
          (fullHeight ? Math.abs(bounds.top) < 1 : bounds.top > 0);
      }, full));
    };
    const swipeDown = async (header, distance) => {
      const touch = await page.context().newCDPSession(page);
      try {
        await touch.send('Emulation.setTouchEmulationEnabled', { enabled: true });
        const heading = await header.boundingBox();
        const x = heading.x + heading.width / 2;
        const y = heading.y + 12;
        await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
        for (let step = 1; step <= 4; step++) {
          await touch.send('Input.dispatchTouchEvent', {
            type: 'touchMove', touchPoints: [{ x, y: y + distance * step / 4 }],
          });
          await new Promise((resolve) => setTimeout(resolve, 35));
        }
        await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } finally {
        await touch.send('Emulation.setTouchEmulationEnabled', { enabled: false });
        await touch.detach();
      }
    };
    const phoneNav = page.getByRole('navigation', { name: 'Điều hướng sổ thu chi' });
    const phoneShortcuts = page.locator('.mobile-book-shortcuts');
    for (const [label, dialogName] of [
      ['Tài khoản', 'Quản lý tài khoản'],
      ['Dự tính', /^Dự tính chi/],
      ['Công nợ', 'Công nợ'],
      ['Đối soát', 'Đối soát số dư'],
    ]) {
      await phoneShortcuts.getByRole('button', { name: label, exact: true }).click();
      const tool = page.getByRole('dialog', { name: dialogName });
      await expectMobileSheet(tool);
      await tool.getByRole('button', { name: 'Đóng', exact: true }).click();
    }
    await phoneNav.getByRole('button', { name: 'Thống kê', exact: true }).click();
    const statsSheet = page.getByRole('dialog', { name: 'Thống kê theo kỳ' });
    await expectMobileSheet(statsSheet);
    await swipeDown(statsSheet.locator('.mobile-dialog-heading'), 144);
    await statsSheet.waitFor({ state: 'hidden' });

    await phoneNav.getByRole('button', { name: 'Thêm', exact: true }).click();
    const more = page.getByRole('dialog', { name: 'Thêm công cụ' });
    await expectMobileSheet(more);
    assert.ok(await more.getByRole('button', { name: 'Xuất Excel' }).isVisible());
    await more.getByRole('button', { name: 'Chuyển kỳ mới' }).click();
    const nextPeriodSheet = page.getByRole('dialog', { name: /^Mở kỳ tháng/ });
    await expectMobileSheet(nextPeriodSheet);
    await nextPeriodSheet.getByRole('button', { name: 'Đóng', exact: true }).click();
    await more.getByRole('button', { name: 'Tiết kiệm', exact: true }).click();
    const savingSheet = page.getByRole('dialog', { name: 'Mở khóa Tiết kiệm' });
    await expectMobileSheet(savingSheet);
    await savingSheet.getByRole('button', { name: 'Đóng', exact: true }).click();

    const journal = page.locator('.mobile-journal');
    await click('Tìm giao dịch');
    const search = page.getByRole('textbox', { name: 'Tìm giao dịch' });
    await search.fill('Ăn sáng 2');
    assert.equal(await journal.getByRole('button').count(), 1);
    await search.clear();
    await click('Lọc giao dịch');
    await click('Thu');
    assert.equal(await journal.getByRole('button').count(), 1);
    await click('Tất cả');
    await click('Lọc giao dịch');
    const highlightedExpense = journal.getByRole('button', { name: /Ăn sáng 2.*Nổi bật/ });
    assert.deepEqual(await highlightedExpense.evaluate((el) => {
      const text = [el, ...el.querySelectorAll('b, small')];
      return {
        background: getComputedStyle(el).backgroundColor,
        darkAndBold: text.every((item) => {
          const style = getComputedStyle(item);
          return style.color === 'rgb(28, 41, 38)' && style.fontWeight === '700';
        }),
      };
    }), { background: 'rgb(255, 226, 223)', darkAndBold: true });
    await highlightedExpense.click();
    assert.equal(await cell('title', 'dialog[open]').inputValue(), 'Ăn sáng 2');
    const mobileEdit = page.getByRole('dialog', { name: 'Giao dịch', exact: true });
    await expectMobileSheet(mobileEdit, true);
    assert.equal(await highlight(mobileEdit).getAttribute('aria-pressed'), 'true');
    await highlight(mobileEdit).click();
    await mobileEdit.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await mobileEdit.waitFor({ state: 'hidden' });
    assert.equal(await journal.getByRole('button', { name: /Ăn sáng 2/ }).getAttribute('data-highlighted'), null);
    await click('Thêm giao dịch');
    const mobileEntry = page.getByRole('dialog', { name: 'Thêm giao dịch', exact: true });
    const mobileField = (name) => mobileEntry.locator(`[data-field="${name}"]`);
    const mobileSave = mobileEntry.getByRole('button', { name: 'Lưu', exact: true });
    const entrySheet = page.locator('.mobile-entry-sheet[data-state=open]');
    const bottomSheetFits = () => page.waitForFunction(() => {
      const sheet = document.querySelector('.mobile-entry-sheet[data-state=open]');
      if (!sheet) return false;
      const bounds = sheet.getBoundingClientRect();
      const viewport = window.visualViewport;
      const top = viewport?.offsetTop ?? 0;
      const heading = sheet.querySelector('.entry-dialog-heading').getBoundingClientRect();
      return bounds.left === 0 && bounds.width === window.innerWidth &&
        Math.abs(bounds.top) < 1 && Math.abs(bounds.bottom - window.innerHeight) < 1 &&
        Math.abs(heading.top - top) < 1;
    });
    await bottomSheetFits();
    assert.equal(await entrySheet.evaluate((el) => el.contains(document.activeElement) &&
      !(document.activeElement instanceof HTMLInputElement)), true);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden');
    await mobileSave.focus();
    await page.keyboard.press('Tab');
    assert.ok(await entrySheet.evaluate((el) => el.contains(document.activeElement)));
    await page.setViewportSize({ width: 844, height: 390 });
    await bottomSheetFits();
    assert.equal(await entrySheet.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(255, 255, 255)');
    await page.setViewportSize({ width: 360, height: 710 });
    await mobileField('note').focus();
    // Mobile browsers resize only the visual viewport when the keyboard opens.
    await page.evaluate(() => {
      const viewport = window.visualViewport;
      Object.defineProperties(viewport, {
        height: { configurable: true, value: 360 },
        offsetTop: { configurable: true, value: 24 },
      });
      viewport.dispatchEvent(new Event('resize'));
    });
    await bottomSheetFits();
    const sheetFields = entrySheet.locator('.entry-dialog-fields');
    await page.waitForFunction(() => {
      const scroller = document.querySelector('.mobile-entry-sheet[data-state=open] .entry-dialog-fields');
      const focused = document.activeElement;
      if (!scroller?.contains(focused) || scroller.scrollTop === 0) return false;
      const visible = scroller.getBoundingClientRect();
      const field = focused.getBoundingClientRect();
      return field.bottom <= visible.bottom && field.top > visible.top + 40;
    });
    assert.equal(await sheetFields.evaluate((el) => getComputedStyle(el).scrollbarWidth), 'none');
    const saveIsInView = () => mobileSave.evaluate((button) => {
      const scroller = button.closest('.entry-dialog-fields');
      if (!scroller) throw new Error('The save button must be inside the sheet scroller.');
      const visible = scroller.getBoundingClientRect();
      const bounds = button.getBoundingClientRect();
      return bounds.top >= visible.top && bounds.bottom <= visible.bottom;
    });
    assert.equal(await saveIsInView(), false);
    await sheetFields.evaluate((el) => { el.scrollTop = el.scrollHeight; });
    assert.equal(await saveIsInView(), true);
    await page.evaluate(() => {
      const viewport = window.visualViewport;
      delete viewport.height;
      delete viewport.offsetTop;
      viewport.dispatchEvent(new Event('resize'));
    });
    const mobileDate = await mobileField('date').inputValue();
    const mobileAccount = await mobileField('account').inputValue();
    await mobileField('title').fill('Cà phê');
    await mobileField('amount').fill('20000');
    await highlight(mobileEntry).click();
    const mobileAmountBeforeRetry = await mobileField('amount').inputValue();
    await page.route(url, (r) => r.abort('failed'), { times: 1 });
    await mobileSave.click();
    await mobileEntry.getByRole('alert').waitFor();
    assert.equal(await mobileField('title').inputValue(), 'Cà phê');
    assert.equal(await mobileField('amount').inputValue(), mobileAmountBeforeRetry);
    assert.equal(await highlight(mobileEntry).getAttribute('aria-pressed'), 'true');
    await mobileSave.click();
    await mobileEntry.waitFor({ state: 'hidden' });
    const markedCoffee = journal.getByRole('button', { name: /Cà phê.*Nổi bật/ });
    await markedCoffee.waitFor();
    assert.equal(await count(), 5);
    await click('Thêm giao dịch');
    assert.equal(await mobileField('date').inputValue(), mobileDate);
    assert.equal(await mobileField('account').inputValue(), mobileAccount);
    assert.equal(await mobileField('title').inputValue(), '');
    assert.equal(await mobileField('amount').inputValue(), '');
    assert.equal(await highlight(mobileEntry).getAttribute('aria-pressed'), 'false');

    await mobileField('title').fill('Bản nháp khi vuốt');
    const entryHeading = entrySheet.locator('.entry-dialog-heading');
    await bottomSheetFits();
    await swipeDown(entryHeading, 28);
    await bottomSheetFits();
    await swipeDown(entryHeading, 144);
    await mobileEntry.waitFor({ state: 'hidden' });
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.documentElement).overflow), 'hidden');
    await click('Thêm giao dịch');
    assert.equal(await mobileField('title').inputValue(), 'Bản nháp khi vuốt');
    await mobileField('title').clear();
    await mobileEntry.getByRole('button', { name: 'Đóng', exact: true }).click();
    await c.insertOne({
      type: 'period', status: 'closed', month_label: '2000-01',
      starts_on: '2000-01-01', ends_on: '2000-01-31',
    });
    await page.reload();
    await markedCoffee.waitFor();
    const monthPicker = page.locator('.period-picker summary');
    const activeMonth = (await monthPicker.innerText()).trim();
    await monthPicker.click();
    await page.getByRole('link', { name: '01/2000', exact: true }).click();
    await page.getByText('Chưa có giao dịch trong kỳ.', { exact: true }).waitFor();
    await monthPicker.click();
    await page.getByRole('link', { name: activeMonth + ' · Đang mở', exact: true }).click();
    await journal.getByRole('button', { name: /Cà phê/ }).waitFor();

    // An edit across two days still leaves the running total and focus consistent.
    const previousDay = new Date(date.split('/').reverse().join('-') + 'T00:00:00Z');
    previousDay.setUTCDate(previousDay.getUTCDate() - 1);
    const yesterday = previousDay.toISOString().slice(0, 10);
    const yesterdayLabel = yesterday.split('-').reverse().join('/');
    await c.updateOne({ type: 'period', status: 'open' }, { $set: { starts_on: yesterday } });
    await c.updateMany({ type: 'account' }, { $set: { opening_date: yesterday } });
    await page.setViewportSize({ width: 1280, height: 820 });
    await page.reload();
    await click('Chi');
    const dateCell = page.locator('.saved-row [data-field=date]').first();
    await dateCell.fill('31/02/2027');
    await dateCell.press('Enter');
    assert.match(await page.locator('.sheet-info [role=alert]').innerText(), /dd\/mm\/yyyy/);
    await dateCell.press('Escape');
    assert.equal(await dateCell.inputValue(), date);
    await dateCell.fill(yesterdayLabel.replaceAll('/', ''));
    assert.equal(await dateCell.inputValue(), yesterdayLabel);
    await dateCell.press('Enter');
    await saved();
    assert.equal(await page.locator('tr.subtotal').count(), 2);
    assert.equal(await page.locator('.spent dd').innerText(), '135.000 đ');
    assert.ok((await page.locator('.draft-row + .subtotal').innerText()).includes(yesterdayLabel));
    await click('Thêm dòng');
    assert.ok(await focused(cell('title')));
    assert.equal(await cell('date').inputValue(), date);
    const lastExpense = page.locator('.saved-row').last();
    await lastExpense.locator('[data-field=amount]').press('Enter');
    assert.ok(await focused(cell('amount')));
    assert.equal(await cell('date').inputValue(), yesterdayLabel);
    assert.equal(await c.countDocuments({ type: 'transaction', occurred_on: yesterday }), 1);
    assert.equal(await cell('account').inputValue(), account);
    assert.equal(await page.locator('.saved-row + .draft-row').count(), 1);
    assert.equal(await page.locator('.draft-row + .subtotal').count(), 0);
    const handle = await lastExpense.locator('[data-field=title]').inputValue();
    page.once('dialog', (dialog) => dialog.accept());
    await lastExpense.getByRole('button', { name: 'Hủy giao dịch' }).click();
    await page.waitForFunction(
      () => document.querySelector('.sheet-info [role=status]')?.textContent === 'Đã hủy giao dịch',
    );
    assert.equal(
      await c.countDocuments({
        type: 'transaction',
        description: handle,
        voided_at: { $exists: true },
      }),
      1,
    );
    assert.equal(await page.locator('.spent dd').innerText(), '90.000 đ');
    await page.setViewportSize({ width: 375, height: 710 });
    await click('Thêm giao dịch');
    await bottomSheetFits();
    await mobileField('date').fill(date);
    await mobileField('title').fill('Mua đồ gia dụng');
    await mobileField('amount').fill('1234567890');
    await mobileField('group').fill('Đồ gia dụng');
    await mobileEntry.getByRole('button', { name: 'Lưu', exact: true }).click();
    await mobileEntry.waitFor({ state: 'hidden' });
    assert.equal(await page.locator('.spent dd').innerText(), '1.234.657.890 đ');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
    const mobileAmount = journal.getByRole('button', { name: /Mua đồ gia dụng/ }).locator('b');
    assert.match(await mobileAmount.innerText(), /1\.234\.567\.890 đ/);
    const mobileTotal = page.locator('.mobile-book-balance dd').filter({ hasText: '1.234.657.890 đ' });
    assert.ok(await mobileTotal.evaluate((amount) => {
      const range = document.createRange();
      range.selectNodeContents(amount);
      return range.getClientRects().length === 1;
    }));
    assert.ok(await mobileAmount.evaluate((amount) => {
      const range = document.createRange();
      range.selectNodeContents(amount);
      const row = amount.closest('button').getBoundingClientRect();
      return Array.from(range.getClientRects()).every((rect) => (
        rect.left >= row.left && rect.right <= row.right + 1
      ));
    }));

    const planDialog = page.locator('.plan-dialog[open]');
    const planAmount = planDialog.getByLabel('Số tiền dự tính (đ)');
    const planDate = planDialog.getByLabel('Ngày dự tính (tùy chọn)');
    const planTable = planDialog.getByRole('table', { name: 'Các khoản dự tính' });
    const planRow = planTable.getByRole('row').filter({ hasText: 'Tiền điện thử' });
    const cells = planRow.getByRole('cell');
    const planned = cells.nth(0);
    const paid = cells.nth(1);
    const openPlanMenu = () =>
      planRow.getByRole('button', { name: 'Thao tác Tiền điện thử' }).press('Enter');
    const readPlan = () => c.findOne({ type: 'planned_expense', title: 'Tiền điện thử' });
    await page.setViewportSize({ width: 1440, height: 820 });
    await tools.press('Enter');
    assert.equal(await tools.getAttribute('aria-expanded'), 'true');
    await page.locator('.plan-summary').click();
    await click('Thêm dự tính');
    await planDialog.getByLabel('Tên dự tính').fill('Tiền điện thử');
    await planAmount.pressSequentially('100000');
    assert.equal(await planAmount.inputValue(), '100.000');
    await planDate.fill('31/02/2027');
    await click('Lưu dự tính');
    assert.equal(await planDate.evaluate((input) => input.validity.valid), false);
    assert.equal(await readPlan(), null);
    await planDate.fill('15012027');
    assert.equal(await planDate.inputValue(), '15/01/2027');
    await click('Lưu dự tính');
    await planRow.waitFor();
    await planned.getByText('100.000', { exact: true }).waitFor();
    await paid.getByText('0', { exact: true }).waitFor();
    assert.equal(await cells.nth(2).innerText(), '100.000');
    const createdPlan = await readPlan();
    assert.equal(Number(createdPlan.planned_amount), 100000);
    assert.equal(createdPlan.planned_on, '2027-01-15');
    const firstPlannedDate = planned.getByText('15/01/2027', { exact: true });
    assert.equal(await firstPlannedDate.getAttribute('datetime'), '2027-01-15');
    await paid.getByText('—', { exact: true }).waitFor();

    await page.setViewportSize({ width: 375, height: 710 });
    await openPlanMenu();
    await planDialog.getByRole('menuitem', { name: 'Sửa dự tính' }).click();
    assert.equal(await planAmount.inputValue(), '100.000');
    assert.equal(await planDate.inputValue(), '15/01/2027');
    for (const width of [360, 375, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 710 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.ok(await planDialog.evaluate((dialog) => dialog.scrollWidth === dialog.clientWidth));
    }
    await page.setViewportSize({ width: 375, height: 710 });
    const todayIso = date.split('/').reverse().join('-');
    const nextDate = new Date(todayIso);
    nextDate.setUTCDate(nextDate.getUTCDate() + 1);
    const tomorrow = nextDate.toISOString().slice(0, 10);
    const tomorrowLabel = tomorrow.split('-').reverse().join('/');
    const nativePlanDate = planDialog.locator('input[type="date"]');
    await nativePlanDate.evaluate((input) => {
      input.showPicker = () => { input.dataset.programmaticPicker = 'opened'; };
    });
    await planDate.press('Alt+ArrowDown');
    assert.equal(await nativePlanDate.getAttribute('data-programmatic-picker'), 'opened');
    assert.equal(await nativePlanDate.inputValue(), '2027-01-15');
    await nativePlanDate.fill(tomorrow);
    assert.equal(await planDate.inputValue(), tomorrowLabel);
    await planAmount.press('Home');
    await planAmount.press('ArrowRight');
    await planAmount.pressSequentially('2');
    assert.equal(await planAmount.inputValue(), '1.200.000');
    assert.equal(await planAmount.evaluate((input) => input.selectionStart), 3);
    await page.route(page.url(), (route) => route.abort('failed'), { times: 1 });
    await click('Lưu dự tính');
    await planDialog.getByRole('alert').waitFor();
    assert.equal(await planDate.inputValue(), tomorrowLabel);
    await click('Lưu dự tính');
    await planRow.waitFor();
    assert.equal(Number((await readPlan()).planned_amount), 1200000);
    assert.equal((await readPlan()).planned_on, tomorrow);
    await planned.getByText(tomorrowLabel, { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 375);
    assert.ok(await planTable.evaluate((table) => table.scrollWidth === table.clientWidth));

    const closePlans = () => planDialog.getByRole('button', { name: 'Đóng', exact: true }).click();
    const bell = page.getByRole('button', { name: /^Thông báo dự tính chi/ });
    const emptyBell = page.getByRole('button', { name: 'Thông báo dự tính chi', exact: true });
    const reminder = page.getByRole('dialog', { name: 'Nhắc dự tính chi', exact: true });
    const showPlans = async () => {
      await bell.click();
      await reminder.getByRole('button', { name: 'Xem dự tính', exact: true }).click();
    };
    await closePlans();
    assert.equal(await bell.getAttribute('aria-label'), 'Thông báo dự tính chi, 1 lời nhắc');
    await bell.getByText('1', { exact: true }).waitFor();
    await reminder.waitFor({ state: 'hidden' });
    const toolbar = page.locator('.toolbar');
    const closedToolbar = await toolbar.boundingBox();
    await bell.press('Enter');
    await reminder.getByText('Tiền điện thử', { exact: true }).waitFor();
    await reminder.getByText('Còn 1.200.000 đ', { exact: true }).waitFor();
    assert.equal(await reminder.locator('time').innerText(), tomorrowLabel);
    assert.deepEqual(await toolbar.boundingBox(), closedToolbar);
    for (const width of [360, 375, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 710 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.ok(await reminder.evaluate((element) => element.scrollWidth === element.clientWidth));
      const bounds = await reminder.boundingBox();
      assert.ok(bounds.x >= 0 && bounds.x + bounds.width <= width);
    }

    const nextMidnight = new Date(tomorrow + 'T00:00:00+07:00');
    await page.clock.setFixedTime(nextMidnight);
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await emptyBell.waitFor();
    await reminder.getByText('Chưa có lời nhắc.', { exact: true }).waitFor();
    await page.clock.setFixedTime(new Date(nextMidnight.getTime() - 1));
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    await reminder.getByText('Tiền điện thử', { exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await reminder.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label')?.startsWith('Thông báo dự tính chi'));

    await tools.press('Enter');
    assert.equal(await tools.getAttribute('aria-expanded'), 'false');
    await showPlans();
    await planRow.waitFor();
    await closePlans();
    assert.ok(await focused(bell));
    await page.setViewportSize({ width: 375, height: 710 });
    await bell.click();
    await reminder.waitFor();
    await page.getByRole('heading', { name: 'Sổ thu chi', exact: true }).click();
    await reminder.waitFor({ state: 'hidden' });
    await showPlans();
    await expectMobileSheet(planDialog);

    async function linkExpense(expenseId) {
      await openPlanMenu();
      await planDialog.getByRole('menuitem', { name: 'Liên kết khoản chi' }).click();
      await planDialog.getByLabel('Khoản chi thực tế').selectOption(expenseId.toHexString());
      await click('Lưu liên kết');
    }

    const appliance = await c.findOne({ type: 'transaction', description: 'Mua đồ gia dụng' });
    await linkExpense(appliance._id);
    await planRow.getByText('Vượt 1.233.367.890 đ').waitFor();
    await closePlans();
    await emptyBell.waitFor();
    await phoneShortcuts.getByRole('button', { name: 'Dự tính', exact: true }).click();
    const paidDate = paid.getByText(date, { exact: true });
    await paidDate.waitFor();

    const coffee = await c.findOne({ type: 'transaction', description: 'Cà phê', voided_at: null });
    const sameDayExpense = await c.findOne({
      type: 'transaction', kind: 'expense', voided_at: null, occurred_on: appliance.occurred_on,
      _id: { $nin: [appliance._id, coffee._id] },
    });
    await linkExpense(sameDayExpense._id);
    await planRow.getByText('2 khoản chi đã liên kết', { exact: true }).waitFor();
    await paidDate.waitFor();

    await c.updateOne({ _id: coffee._id }, { $set: { occurred_on: yesterday } });
    await linkExpense(coffee._id);
    await paid.getByText(yesterdayLabel, { exact: true }).waitFor();
    assert.deepEqual(await paid.locator('time').allTextContents(), [date, yesterdayLabel]);
    const totalPaid = Number(appliance.amount) + Number(sameDayExpense.amount) + Number(coffee.amount);
    const linkedAmount = paid.getByText(totalPaid.toLocaleString('vi-VN'), { exact: true });
    for (const width of [1440, 1280, 1024, 768, 375, 360]) {
      await page.setViewportSize({ width, height: 710 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.ok(await planTable.evaluate((table) => table.scrollWidth === table.clientWidth));
      for (const cell of [planned, paid]) {
        assert.ok(await cell.evaluate((element) => {
          const amount = element.firstElementChild.getBoundingClientRect();
          return Array.from(element.querySelectorAll('time')).every((time) => (
            time.getBoundingClientRect().top >= amount.bottom
          ));
        }));
      }
    }
    assert.equal(await planRow.locator('details').getAttribute('open'), null);
    assert.equal(await linkedAmount.evaluate((cell) => {
      const range = document.createRange();
      range.selectNodeContents(cell);
      return range.getClientRects().length;
    }), 1);
    await planRow.getByText('3 khoản chi đã liên kết', { exact: true }).click();
    await planRow.getByRole('button', { name: 'Gỡ liên kết Cà phê' }).click();
    await paidDate.waitFor();
    await c.updateOne({ _id: coffee._id }, { $set: { occurred_on: coffee.occurred_on } });
    await planRow.getByRole('button', { name: 'Gỡ liên kết ' + sameDayExpense.description }).click();
    await planRow.getByRole('button', { name: 'Gỡ liên kết Mua đồ gia dụng' }).click();
    await paid.getByText('—', { exact: true }).waitFor();
    assert.equal(await count(), 5);
    await closePlans();
    assert.equal(await bell.getAttribute('aria-label'), 'Thông báo dự tính chi, 1 lời nhắc');
    await showPlans();
    await openPlanMenu();
    await planDialog.getByRole('menuitem', { name: 'Sửa dự tính' }).click();
    await planDate.clear();
    await click('Lưu dự tính');
    await planned.getByText('—', { exact: true }).waitFor();

    await openPlanMenu();
    await planDialog.getByRole('menuitem', { name: 'Hủy dự tính' }).click();
    const planConfirmation = page.getByRole('dialog', { name: 'Xác nhận', exact: true });
    await expectMobileSheet(planConfirmation);
    await planConfirmation.getByRole('button', { name: 'Quay lại', exact: true }).click();
    await planRow.waitFor();
    await openPlanMenu();
    await planDialog.getByRole('menuitem', { name: 'Hủy dự tính' }).click();
    await planConfirmation.getByRole('button', { name: 'Hủy dự tính', exact: true }).click();
    await planDialog.getByText('Kỳ này chưa có khoản dự tính.', { exact: true }).waitFor();
    await closePlans();
    await emptyBell.waitFor();
    await reminder.waitFor({ state: 'hidden' });
    await page.clock.setFixedTime(new Date());

    await page.setViewportSize({ width: 1440, height: 820 });
    const lockedSavings = page.getByRole('button', { name: 'Tiết kiệm Đang khóa' });
    const unlockDialog = page.getByRole('dialog', { name: 'Mở khóa Tiết kiệm' });
    const code = unlockDialog.getByLabel('Mã mở khóa');
    await lockedSavings.click();
    await code.fill('01235');
    await click('Mở khóa');
    await unlockDialog.getByRole('alert').filter({ hasText: 'Mã mở khóa không đúng.' }).waitFor();
    await code.fill('01234');
    await click('Mở khóa');
    const savingsDialog = page.getByRole('dialog', { name: 'Tiết kiệm', exact: true });
    await savingsDialog.getByRole('button', { name: 'Thêm khoản tiết kiệm' }).click();
    const newSavings = page.getByRole('dialog', { name: 'Thêm khoản tiết kiệm' });
    await newSavings.getByLabel('Tên khoản tiết kiệm').fill('Quỹ riêng thử');
    await newSavings.getByLabel('Số dư ban đầu (đ)').fill('8754321');
    await click('Tạo khoản tiết kiệm');
    await savingsDialog.getByRole('heading', { name: 'Quỹ riêng thử' }).waitFor();
    assert.equal(await c.countDocuments({ type: 'account', kind: 'savings', name: 'Quỹ riêng thử' }), 1);
    assert.match(await savingsDialog.innerText(), /8\.754\.321 đ/);

    const reloaded = await page.reload();
    await tools.waitFor();
    assert.equal(await tools.getAttribute('aria-expanded'), 'false');
    assert.ok(!(await reloaded.text()).includes('Quỹ riêng thử'));
    assert.ok(!(await page.locator('body').innerText()).includes('8.754.321 đ'));
    await tools.click();
    await lockedSavings.click();
    await code.fill('01234');
    await click('Mở khóa');
    await savingsDialog.getByRole('heading', { name: 'Quỹ riêng thử' }).waitFor();
    await savingsDialog.getByRole('button', { name: 'Đóng', exact: true }).click();

    await click('Thống kê Xem các kỳ');
    const statistics = page.getByRole('dialog', { name: 'Thống kê theo kỳ', exact: true });
    const openTabs = page.context().pages().length;
    await statistics.getByRole('link', { name: 'Chi theo nhóm', exact: true }).click();
    await page.getByRole('heading', { name: 'Chi theo nhóm', exact: true }).waitFor();
    assert.equal(page.context().pages().length, openTabs);
    assert.ok(await page.getByRole('img', { name: /Biểu đồ vòng/ }).isVisible());
    assert.ok(await page.getByText('1.234.657.890 đ', { exact: true }).isVisible());
    const breakdown = page.getByRole('table', { name: 'Chi tiết theo nhóm' });
    assert.deepEqual(await breakdown.locator('tbody tr').first().getByRole('cell').allTextContents(), [
      '1.234.567.890', '100%',
    ]);
    assert.ok(await breakdown.getByRole('rowheader', { name: 'Ăn uống' }).isVisible());
    assert.ok(!(await statistics.isVisible()));
    for (const width of [360, 375, 768, 1024, 1280, 1440]) {
      await page.setViewportSize({ width, height: 820 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      assert.ok(await breakdown.evaluate((table) => table.scrollWidth === table.clientWidth));
    }
    await page.goBack();
    await page.getByRole('heading', { name: 'Sổ thu chi', exact: true }).waitFor();
    await page.reload();
    await tools.click();
    await page.getByRole('button', { name: /^Công nợ Phải trả/ }).click();
    await click('Thêm khoản công nợ');
    const newDebt = page.getByRole('dialog', { name: 'Thêm khoản công nợ', exact: true });
    await newDebt.getByLabel('Đối tác').fill('Khoản vay thử');
    await newDebt.getByLabel('Cách bắt đầu').selectOption('new');
    await newDebt.getByLabel('Số tiền giải ngân (đ)').fill('100000');
    await newDebt.getByLabel('Nhận vào tài khoản').selectOption({ label: 'Ví A' });
    await click('Tạo khoản nợ');
    const debtDialog = page.getByRole('dialog', { name: 'Công nợ', exact: true });
    await debtDialog.getByRole('heading', { name: 'Khoản vay thử' }).waitFor();
    await debtDialog.getByRole('button', { name: 'Đóng', exact: true }).click();
    await tools.click();
    assert.equal(await tools.getAttribute('aria-expanded'), 'false');
    await click('Sửa công nợ');
    const debtEdit = page.getByRole('dialog', { name: 'Sửa giao dịch công nợ', exact: true });
    assert.equal(await debtEdit.getByLabel('Số tiền (đ)').inputValue(), '100000');

    await t.test('PWA báo bản mới, giữ dòng đang nhập và tải lại đúng kỳ', async () => {
      const endpoint = url + 'api/app-release';
      const currentRelease = await page.request.get(endpoint);
      assert.equal(currentRelease.headers()['cache-control'], 'no-store');
      assert.deepEqual(await currentRelease.json(), { release: 'test-current' });

      const period = await c.findOne({ type: 'period' });
      const ledger = url + '?ky=' + period.month_label + '&loai=expense';
      let release = 'test-current';
      await page.route(endpoint, (route) => route.fulfill({ json: { release } }));
      const checkRelease = () => page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
      const update = page.getByRole('button', { name: 'Cập nhật ngay', exact: true });
      const firstCheck = page.waitForResponse(endpoint);
      await page.goto(ledger);
      await firstCheck;
      assert.equal(await update.count(), 0);

      await cell('title').fill('Bản nháp khi có bản cập nhật');
      await cell('amount').fill('15000');
      release = 'test-next';
      await checkRelease();
      await update.click();
      await page.getByText('Hãy lưu hoặc hủy phần đang nhập trước khi cập nhật.').waitFor();
      assert.equal(await cell('title').inputValue(), 'Bản nháp khi có bản cập nhật');

      const gate = Promise.withResolvers();
      await page.route(ledger, async (route) => {
        await gate.promise;
        await route.continue();
      }, { times: 1 });
      const previousCount = await count();
      try {
        await cell('amount').press('Enter');
        await page.locator('[data-app-update="saving"]').waitFor();
        await update.click();
        await page.getByText('Đang lưu dữ liệu. Hãy thử lại sau khi lưu xong.').waitFor();
      } finally {
        gate.resolve();
      }
      await saved();
      assert.equal(await count(), previousCount + 1);

      await page.setViewportSize({ width: 360, height: 710 });
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 360);
      assert.ok((await update.boundingBox()).height >= 44);
      await click('Đóng thông báo cập nhật');
      assert.equal(await update.count(), 0);

      release = 'test-next-again';
      await checkRelease();
      await update.waitFor();
      release = 'test-current';
      await Promise.all([
        page.waitForEvent('framenavigated', (frame) => frame === page.mainFrame() && frame.url() === ledger),
        update.click(),
      ]);
      await page.getByRole('heading', { name: 'Sổ thu chi', exact: true }).waitFor();
      assert.equal(await update.count(), 0);
      assert.equal(await count(), previousCount + 1);
    });

    await t.test('Chạm lịch trong form giao dịch và dự tính khi showPicker không hoạt động', async (t) => {
      const phone = await browser.newPage({
        viewport: { width: 360, height: 710 }, isMobile: true, hasTouch: true, locale: 'en-US', reducedMotion: 'reduce',
      });
      t.after(() => phone.close());
      phone.setDefaultTimeout(6500);
      await phone.addInitScript(() => {
        HTMLInputElement.prototype.showPicker = function () {
          this.dataset.programmaticPicker = 'called';
        };
        document.addEventListener('pointerdown', (event) => {
          const target = event.target;
          if (!(target instanceof HTMLInputElement) || target.type !== 'date') return;
          target.dataset.nativeTap = String(event.isTrusted);
        }, true);
        document.addEventListener('click', (event) => {
          // Suppress the browser picker so the test can supply the date it would return.
          if (event.target instanceof HTMLInputElement && event.target.type === 'date') event.preventDefault();
        }, true);
      });
      await phone.goto(url);

      async function chooseDate(form, textField, selectedDate, checkWidths) {
        const native = form.locator('input[type="date"]');
        const icon = form.locator('.date-picker-toggle svg');
        const originalDate = await textField.inputValue();
        for (const width of checkWidths) {
          await phone.setViewportSize({ width, height: 710 });
          assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth), width);
          const bounds = await native.boundingBox();
          assert.ok(bounds.width >= 44 && bounds.height >= 44);
          await native.tap();
          assert.ok(await icon.evaluate((element) => {
            const bounds = element.getBoundingClientRect();
            const hit = document.elementFromPoint(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
            return hit?.matches('input[type="date"]');
          }));
          await form.locator('input[type="date"][data-native-tap="true"]').waitFor({ state: 'attached' });
          await native.evaluate((input) => { delete input.dataset.nativeTap; });
          assert.equal(await native.getAttribute('data-programmatic-picker'), null);
        }
        assert.equal(await native.inputValue(), originalDate.split('/').reverse().join('-'));
        await native.fill(selectedDate);
        assert.equal(await textField.inputValue(), selectedDate.split('-').reverse().join('/'));
      }

      await phone.getByRole('button', { name: 'Thêm giao dịch', exact: true }).tap();
      const entryForm = phone.getByRole('dialog', { name: 'Thêm giao dịch', exact: true });
      const dateField = entryForm.locator('[data-field="date"]');
      await chooseDate(entryForm, dateField, yesterday, [360, 375, 390]);
      await entryForm.locator('[data-field="title"]').fill('Chọn ngày trên điện thoại');
      await entryForm.locator('[data-field="amount"]').fill('5000');
      await entryForm.getByRole('button', { name: 'Lưu', exact: true }).tap();
      await entryForm.waitFor({ state: 'hidden' });
      assert.equal((await c.findOne({ type: 'transaction', description: 'Chọn ngày trên điện thoại' })).occurred_on, yesterday);

      await phone.locator('.mobile-book-shortcuts').getByRole('button', { name: 'Dự tính', exact: true }).tap();
      await phone.getByRole('button', { name: 'Thêm dự tính', exact: true }).tap();
      const planForm = phone.getByRole('dialog', { name: 'Thêm dự tính', exact: true });
      await chooseDate(planForm, planForm.getByLabel('Ngày dự tính (tùy chọn)'), tomorrow, [375]);
      await planForm.getByLabel('Tên dự tính').fill('Dự tính chọn ngày trên điện thoại');
      await planForm.getByLabel('Số tiền dự tính (đ)').fill('100000');
      await planForm.getByRole('button', { name: 'Lưu dự tính', exact: true }).tap();
      await planForm.waitFor({ state: 'hidden' });
      assert.equal((await c.findOne({ type: 'planned_expense', title: 'Dự tính chọn ngày trên điện thoại' })).planned_on, tomorrow);
    });

    await t.test('Tải báo cáo tổng của kỳ đang xem trên máy tính', async () => {
      const open = await c.findOne({ type: 'period', status: 'open' });
      const [source, destination] = await c.find({ type: 'account', kind: 'cash' }).sort({ name: 1 }).toArray();
      await c.insertOne({
        type: 'transaction', period_id: open._id, kind: 'transfer', occurred_on: yesterday,
        from_account_id: source._id, to_account_id: destination._id, amount: 23456,
        description: 'Chuyển tiền kiểm thử', note: 'Ghi chú kiểm thử xuất báo cáo', created_at: new Date(),
      });
      const endpoint = url + 'api/xuat-excel/' + open._id.toHexString();
      const fullReport = endpoint + '?mau=bao-cao-tong';
      const filename = `thu-chi-${open.month_label}.xlsx`;
      const label = 'Xuất báo cáo tổng';

      await page.setViewportSize({ width: 1440, height: 820 });
      await page.goto(url + '?loai=income');
      const desktop = page.locator('.toolbar').getByRole('button', { name: label, exact: true });
      for (const width of [768, 1024, 1280, 1440]) {
        await page.setViewportSize({ width, height: 820 });
        await desktop.waitFor();
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      }
      await page.route(fullReport, (route) => route.fulfill({ status: 503 }), { times: 1 });
      await desktop.click();
      await page.locator('.toolbar').getByText('Chưa tải được Excel. Hãy thử lại.', { exact: true }).waitFor();
      const [report] = await Promise.all([page.waitForEvent('download'), desktop.click()]);
      assert.equal(report.suggestedFilename(), filename);
      const contents = await readFile(await report.path());
      assert.equal(contents.readUInt32LE(0), 0x04034b50);
      await page.locator('.toolbar').getByRole('alert').waitFor({ state: 'hidden' });

      const legacy = await page.request.get(endpoint);
      assert.equal(legacy.headers()['content-disposition'], `attachment; filename="manage-money-${open.month_label}.xlsx"`);
      const blocked = await page.request.get(fullReport, { headers: { 'sec-fetch-site': 'cross-site' } });
      assert.equal(blocked.status(), 404);
      const closed = await c.findOne({ type: 'period', month_label: '2000-01' });
      const emptyReport = await page.request.get(url + 'api/xuat-excel/' + closed._id.toHexString() + '?mau=bao-cao-tong');
      assert.equal(emptyReport.status(), 200);
      assert.equal(emptyReport.headers()['content-disposition'], 'attachment; filename="thu-chi-2000-01.xlsx"');
      for (const width of [360, 375]) {
        await page.setViewportSize({ width, height: 710 });
        await phoneNav.getByRole('button', { name: 'Thêm', exact: true }).click();
        await more.getByRole('button', { name: 'Xuất Excel', exact: true }).waitFor();
        assert.equal(await more.getByRole('button', { name: label, exact: true }).count(), 0);
        await more.getByRole('button', { name: 'Đóng', exact: true }).click();
      }
      const landscape = await browser.newPage({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true });
      try {
        await landscape.goto(url);
        await landscape.getByRole('button', { name: 'Xuất Excel', exact: true }).waitFor();
        assert.equal(await landscape.getByRole('button', { name: label, exact: true }).count(), 0);
      } finally {
        await landscape.close();
      }
    });
  },
);
