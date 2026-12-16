import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const base = process.env.M2_API_BASE_URL;
const container = process.env.VERIFY_CONTAINER;
const sidecar = process.env.VERIFY_SIDECAR_CONTAINER;
assert.match(base ?? '', /^http:\/\/127\.0\.0\.1:\d+$/);
assert.match(container ?? '', /^smartward-bench-api-\d{14}-[a-f0-9]{6}$/);
assert.equal(sidecar, container.replace('bench-api-', 'bench-sidecar-'));
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
const networkNames = Object.keys(JSON.parse(docker('inspect', '--format', '{{json .NetworkSettings.Networks}}', container)));
assert.equal(networkNames.length, 1);
assert.match(networkNames[0], /^smartward-bench-net-/);
assert.equal(docker('network', 'inspect', '--format', '{{.Internal}}', networkNames[0]), 'true');
assert.match(docker('inspect', '--format', '{{range .Config.Env}}{{if eq . "SMARTWARD_AI_LOCAL_ONLY=true"}}{{.}}{{end}}{{end}}', container), /LOCAL_ONLY=true/);

function request(path, body) {
  const args = ['exec', '-i', sidecar, 'curl', '-fsS', '--max-time', '25'];
  if (Buffer.isBuffer(body)) {
    args.push('-F', 'file=@-;filename=fixture.png;type=image/png');
  } else if (body) {
    args.push('-H', 'Content-Type: application/json', '--data-binary', '@-');
  }
  args.push(`http://${container}:8080/api/v1${path}`);
  const response = JSON.parse(execFileSync('docker', args, {
    encoding: 'utf8', input: Buffer.isBuffer(body) ? body : body && JSON.stringify(body),
  }));
  assert.equal(response.success, true, path);
  return response.data;
}

const health = await request('/health');
assert.equal(health.ragIndex.activeModel, 'bkai_pho_bert_ft_v1');
assert.equal(health.ragIndex.status, 'READY');
const answer = await request('/agent/chat', { message: 'Hồ sơ đăng ký khai sinh cần giấy tờ gì?', wardCode: 'AG_P_RACHGIA' });
assert.ok(answer.answer);
assert.equal(answer.llmCalled ?? false, false);
for (const formType of ['CT01', 'TK-KS', 'TK-KH', 'TK-BTXH']) {
  const report = await request('/forms/precheck', { formType, fields: {} });
  assert.ok(report, formType);
}
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+X2XsAAAAASUVORK5CYII=', 'base64');
const ocr = await request('/forms/precheck', pixel);
assert.equal(ocr.ocrStatus, 'UNAVAILABLE');
const contacts = await request('/wards/AG_P_RACHGIA/contacts');
assert.equal(contacts.pilot, true);
assert.deepEqual(contacts.entries, []);
console.log(JSON.stringify({ internalNetwork: true, embedding: health.ragIndex.activeModel,
  chatReceived: true, structuredFormApiSmokeCases: 4, ocr: ocr.ocrStatus, pilot: contacts.pilot, publishedContacts: contacts.entries.length }));
