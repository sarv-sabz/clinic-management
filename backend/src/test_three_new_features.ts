import assert from 'assert';
import Fastify from 'fastify';
import { db } from './config/database';
import { patients, patientPracticeMemberships } from './db/schema/patients';
import { walkInVisits } from './db/schema/walkInVisits';
import { financialObligations, paymentReceipts } from './db/schema/finance';
import { eq } from 'drizzle-orm';
import { patientsRouter } from './modules/patients/patients.router';
import { walkInVisitsRouter } from './modules/walkInVisits/walkInVisits.router';

function getData(res: any) {
  const parsed = JSON.parse(res.body);
  return parsed.data !== undefined ? parsed.data : parsed;
}

async function runTests() {
  console.log('=== Starting Integration Tests for Three Core Features ===');
  const app = Fastify({ logger: false });
  await app.register(patientsRouter, { prefix: '/api/patients' });
  await app.register(walkInVisitsRouter, { prefix: '/api/walk-in-visits' });
  await app.ready();

  // --- Feature 1: Physical File Number Release & Soft Delete ---
  console.log('\n--- 1. Testing Physical File Number Release ---');
  const testPatientId = 'pat-test-three-feat-' + Date.now();
  const testFileNum = 'F' + Math.floor(100000 + Math.random() * 900000);

  // Insert test patient
  await db.insert(patients).values({
    id: testPatientId,
    name: 'بیمار آزمایشی تست ۳ قابلیت',
    mobile: '09129990011',
    isDeleted: false,
    createdAt: new Date().toISOString()
  });

  await db.insert(patientPracticeMemberships).values({
    patientId: testPatientId,
    practice: 'dental',
    physicalFileNumber: testFileNum,
    phone: '09129990011',
    joinedAt: new Date().toISOString()
  });

  // Call release endpoint
  const releaseRes = await app.inject({
    method: 'POST',
    url: `/api/patients/${testPatientId}/memberships/dental/release-file-number`
  });

  if (releaseRes.statusCode !== 200) {
    console.error('Release failed:', releaseRes.body);
  }
  assert.strictEqual(releaseRes.statusCode, 200);
  const releaseBody = JSON.parse(releaseRes.body);
  assert.strictEqual(releaseBody.success, true);

  // Verify file number is null, but membership still exists
  const mems = await db.select().from(patientPracticeMemberships).where(eq(patientPracticeMemberships.patientId, testPatientId));
  assert.strictEqual(mems.length, 1);
  assert.strictEqual(mems[0].physicalFileNumber, null);
  console.log('✓ Physical file number released successfully; membership preserved.');

  // Verify another patient can immediately use the same file number
  const testPatientId2 = 'pat-test-reuse-' + Date.now();
  await db.insert(patients).values({
    id: testPatientId2,
    name: 'بیمار دوم استفاده از شماره',
    mobile: '09129990022',
    isDeleted: false,
    createdAt: new Date().toISOString()
  });

  await db.insert(patientPracticeMemberships).values({
    patientId: testPatientId2,
    practice: 'dental',
    physicalFileNumber: testFileNum,
    phone: '09129990022',
    joinedAt: new Date().toISOString()
  });
  console.log('✓ Reallocated freed physical file number to new patient without constraint violation.');

  // Test Soft Delete
  console.log('\n--- 2. Testing Soft Delete & Restore ---');
  const softDelRes = await app.inject({
    method: 'POST',
    url: `/api/patients/${testPatientId2}/soft-delete`,
    payload: { reason: 'مهاجرت', notes: 'بیمار به خارج از کشور مهاجرت نموده است' }
  });

  assert.strictEqual(softDelRes.statusCode, 200);
  const softDelBody = JSON.parse(softDelRes.body);
  assert.strictEqual(softDelBody.success, true);

  // Verify normal list hides this patient
  const normalListRes = await app.inject({
    method: 'GET',
    url: '/api/patients'
  });

  const normalList = getData(normalListRes);
  const foundInNormal = normalList.some((p: any) => p.id === testPatientId2);
  assert.strictEqual(foundInNormal, false, 'Soft-deleted patient must not appear in normal list');

  // Verify deleted_only list includes this patient
  const deletedListRes = await app.inject({
    method: 'GET',
    url: '/api/patients?includeDeleted=deleted_only'
  });

  const deletedList = getData(deletedListRes);
  const foundInDeleted = deletedList.some((p: any) => p.id === testPatientId2);
  assert.strictEqual(foundInDeleted, true, 'Soft-deleted patient must appear in deleted-only list');
  console.log('✓ Soft delete hides patient from normal searches and lists, while keeping in deleted-only archive.');

  // Test Restore
  const restoreRes = await app.inject({
    method: 'POST',
    url: `/api/patients/${testPatientId2}/restore`
  });

  assert.strictEqual(restoreRes.statusCode, 200);
  const restoreBody = JSON.parse(restoreRes.body);
  assert.strictEqual(restoreBody.success, true);

  const normalListAfterRestoreRes = await app.inject({
    method: 'GET',
    url: '/api/patients'
  });

  const normalListAfterRestore = getData(normalListAfterRestoreRes);
  const foundAfterRestore = normalListAfterRestore.some((p: any) => p.id === testPatientId2);
  assert.strictEqual(foundAfterRestore, true, 'Restored patient must appear in normal list');
  console.log('✓ Restore successfully un-deletes patient.');

  // --- Feature 3: Walk-In Visits ---
  console.log('\n--- 3. Testing Walk-in Visits ---');
  const walkInRes = await app.inject({
    method: 'POST',
    url: '/api/walk-in-visits',
    payload: {
      patientName: 'مراجعه‌کننده آزاد تست',
      mobile: '09127778899',
      practice: 'aesthetic',
      serviceName: 'ویزیت فوری و پانسمان',
      amount: 450000,
      paymentMethod: 'pos_aesthetic',
      posAccount: 'کارتخوان سامان مطب زیبایی',
      notes: 'پرداخت کامل انجام شد'
    }
  });

  assert.strictEqual(walkInRes.statusCode, 201);
  const walkInData = getData(walkInRes);
  assert.strictEqual(walkInData.status, 'independent');
  assert.strictEqual(walkInData.amount, 450000);
  const walkInId = walkInData.id;
  console.log('✓ Walk-in visit created independently with 100% upfront payment.');

  // Verify walk-in list
  const walkInListRes = await app.inject({
    method: 'GET',
    url: '/api/walk-in-visits'
  });

  const walkInList = getData(walkInListRes);
  const walkInFound = walkInList.some((w: any) => w.id === walkInId);
  assert.strictEqual(walkInFound, true);

  // Convert walk-in to regular patient
  console.log('\n--- 4. Testing Walk-in Conversion to Regular Patient ---');
  const convertRes = await app.inject({
    method: 'POST',
    url: `/api/walk-in-visits/${walkInId}/convert`,
    payload: { patientId: testPatientId }
  });

  assert.strictEqual(convertRes.statusCode, 200);
  const convertData = getData(convertRes);
  assert.strictEqual(convertData.status, 'converted');
  assert.strictEqual(convertData.convertedPatientId, testPatientId);

  // Verify financial transactions created with balanced revenue & paidAmount
  const obList = await db.select().from(financialObligations).where(eq(financialObligations.patientId, testPatientId));
  const linkedOb = obList.find(o => o.serviceName.includes('مراجعه آزاد'));
  assert.ok(linkedOb, 'Linked obligation must exist');
  assert.strictEqual(linkedOb.totalCost, 450000);

  const rcList = await db.select().from(paymentReceipts).where(eq(paymentReceipts.patientId, testPatientId));
  const linkedRc = rcList.find(r => r.obligationId === linkedOb.id);
  assert.ok(linkedRc, 'Linked receipt must exist');
  assert.strictEqual(linkedRc.paidAmount, 450000);
  console.log('✓ Walk-in converted to regular patient; financial obligation & receipt generated with 0 net debt balance.');

  // Cleanup test records
  await db.delete(paymentReceipts).where(eq(paymentReceipts.patientId, testPatientId));
  await db.delete(financialObligations).where(eq(financialObligations.patientId, testPatientId));
  await db.delete(walkInVisits).where(eq(walkInVisits.id, walkInId));
  await db.delete(patientPracticeMemberships).where(eq(patientPracticeMemberships.patientId, testPatientId));
  await db.delete(patientPracticeMemberships).where(eq(patientPracticeMemberships.patientId, testPatientId2));
  await db.delete(patients).where(eq(patients.id, testPatientId));
  await db.delete(patients).where(eq(patients.id, testPatientId2));

  console.log('\n🎉 ALL INTEGRATION TESTS PASSED PERFECTLY!\n');
  process.exit(0);
}

runTests().catch(err => {
  console.error('Integration test failed:', err);
  process.exit(1);
});
