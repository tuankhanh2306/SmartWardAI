import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AN_GIANG_WARDS, DEFAULT_WARD } from '../../../data/anGiangWards';
import { DossierWardConfirmModal } from '../DossierWardConfirmModal';
import {
  filterCommuneWards,
  formatDistanceVi,
  resolveNearestCommuneWard,
} from '../wardConfirmHelper';

function test(name: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✓ PASS: ${name}`);
  } catch (err) {
    console.error(`  ✗ FAIL: ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

console.log('--- Web DossierWardConfirmModal & wardConfirmHelper Unit Tests ---');

test('filterCommuneWards finds Xã Bình An without accents and excludes AG_PROVINCE', () => {
  const results = filterCommuneWards(AN_GIANG_WARDS, 'binh an');
  assert.ok(results.some((w) => w.name.includes('Bình An')));
  assert.equal(results.some((w) => w.code === 'AG_PROVINCE'), false);
});

test('formatDistanceVi formats meters and kilometers cleanly', () => {
  assert.equal(formatDistanceVi(420), 'cách khoảng 420 m');
  assert.equal(formatDistanceVi(2350), 'cách khoảng 2.4 km');
  assert.equal(formatDistanceVi(Number.NaN), 'chưa rõ khoảng cách');
});

test('resolveNearestCommuneWard resolves Xã Bình An when GPS is at its coordinates', () => {
  const binhAn = AN_GIANG_WARDS.find((w) => w.name === 'Xã Bình An');
  assert.ok(binhAn, 'Catalog must contain Xã Bình An');
  const nearest = resolveNearestCommuneWard(binhAn.lat, binhAn.lon, AN_GIANG_WARDS);
  assert.equal(nearest.ward.code, binhAn.code);
  assert.ok(nearest.distanceMeters >= 0);
});

test('DossierWardConfirmModal renders nothing when closed', () => {
  const html = renderToStaticMarkup(
    React.createElement(DossierWardConfirmModal, {
      open: false,
      currentWard: DEFAULT_WARD,
      allWards: AN_GIANG_WARDS,
      procedureCode: 'TTHC-HT-01',
      submitting: false,
      onCancel: () => {},
      onConfirm: () => {},
    })
  );
  assert.equal(html, '');
});

test('DossierWardConfirmModal displays selected ward, GPS button, ward selector, and 5/day limit notice', () => {
  const binhAn = AN_GIANG_WARDS.find((w) => w.name === 'Xã Bình An') || DEFAULT_WARD;
  const html = renderToStaticMarkup(
    React.createElement(DossierWardConfirmModal, {
      open: true,
      currentWard: binhAn,
      allWards: AN_GIANG_WARDS,
      procedureCode: 'TTHC-HT-01',
      submitting: false,
      onCancel: () => {},
      onConfirm: () => {},
    })
  );

  assert.ok(html.includes('Xác nhận xã/phường tiếp nhận hồ sơ'));
  assert.ok(html.includes(binhAn.name));
  assert.ok(html.includes('Dùng vị trí hiện tại (gửi cơ quan gần nhất)'));
  assert.ok(html.includes('5 hồ sơ/ngày'));
  assert.ok(html.includes(`Xác nhận gửi tới ${binhAn.name}`));
});
