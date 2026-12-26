import { GoogleAuthAdapter } from './googleAuth';
import { GoogleDriveStorageAdapter, RevisionConflict } from './googleDriveAdapter';
import { SAMPLE_BOOTH_FIXTURE } from '../../fixtures/sampleBooth';

const auth = new GoogleAuthAdapter();
const race = document.querySelector<HTMLButtonElement>('#race')!;
race.onclick = () => run(async () => {
  const storage = new GoogleDriveStorageAdapter(auth);
  await storage.listProjects();
  const projectId = crypto.randomUUID();
  const project = {...SAMPLE_BOOTH_FIXTURE, projectId, projectName:'V2-025 test ' + projectId.slice(0,8)};
  const first = await storage.saveProject(project,0);
  const original = await storage.loadProject(projectId);
  if (original.revision !== 1 || first.revision !== 1) throw Error('Initial revision failed');
  status.textContent = 'กำลังบันทึกพร้อมกันจาก revision 1…';
  const names = ['A','B'].map(suffix => project.projectName + ' ' + suffix);
  const results = await Promise.allSettled(names.map(projectName => storage.saveProject({...original,projectName},1)));
  const winner = results.findIndex(result => result.status === 'fulfilled');
  const conflicts = results.filter(r => r.status === 'rejected' && r.reason instanceof RevisionConflict);
  if (winner < 0 || conflicts.length !== 1) throw Error('Conflict test failed: ' + results.map(r => r.status === 'rejected' ? String(r.reason) : 'saved').join(', '));
  const latest = await storage.loadProject(projectId);
  if (latest.revision !== 2 || latest.projectName !== names[winner]) throw Error('Revision mismatch');
  const item = (await storage.listProjects()).find(p => p.projectId === projectId);
  if (!item) throw Error('Project missing');
  await storage.update(item,'archive');
  return 'ผ่าน · เปิด v1 · บันทึกสำเร็จ 1 รายการ ปฏิเสธ 1 รายการ · เปิด v2 ตรงกับผู้ชนะ · เก็บงานทดสอบเข้าคลังแล้ว';
});
const indexButton = document.querySelector<HTMLButtonElement>('#index')!;
indexButton.onclick = () => run(async () => {
  const projects = await new GoogleDriveStorageAdapter(auth).listProjects();
  return 'เชื่อมต่อฐานข้อมูลส่วนตัวแล้ว · ' + projects.length + ' โปรเจกต์';
});
const login = document.querySelector<HTMLButtonElement>('#login')!;
const upload = document.querySelector<HTMLButtonElement>('#upload')!;
const email = document.querySelector<HTMLInputElement>('#email')!;
email.value = import.meta.env.VITE_DRIVE_TEST_EMAIL?.trim() ?? '';
email.readOnly = Boolean(email.value);
let verified = false;
const file = document.querySelector<HTMLInputElement>('#file')!;
const status = document.querySelector('pre')!;
const drive = 'https://www.googleapis.com';

async function run(action: () => Promise<string>) {
  email.disabled = login.disabled = upload.disabled = indexButton.disabled = race.disabled = true;
  status.textContent = 'กำลังตรวจสอบ…';
  try {
    status.textContent = await action();
  } catch (error) {
    status.textContent = String(error);
  } finally {
    login.disabled = false;
    email.disabled = verified;
    upload.disabled = indexButton.disabled = race.disabled = !verified || !auth.getAccessToken();
  }
}

function headers() {
  const token = auth.getAccessToken();
  if (!token || !verified) throw new Error('กรุณาเข้าสู่ระบบอีกครั้ง');
  return { Authorization: 'Bearer ' + token };
}

login.onclick = () => run(async () => {
  verified = false;
  login.textContent = 'เข้าสู่ระบบ Google';
  const testEmail = email.value.trim().toLowerCase();
  if (!email.checkValidity()) throw new Error('ระบุอีเมลผู้ทดสอบ');
  const user = await auth.signInWithGoogle(testEmail);
  verified = user.email.toLowerCase() === testEmail;
  if (!verified) throw new Error('กรุณาใช้บัญชีที่กำหนดไว้สำหรับการทดสอบ');
  login.textContent = user.email;
  return 'เข้าสู่ระบบแล้ว';
});

upload.onclick = () => run(async () => {
  file.value = '';
  status.textContent = 'กำลังอัปโหลดไฟล์ส่วนตัว 80 MiB…';
  const bytes = new Uint8Array(80 * 1024 * 1024);
  for (let i = 0; i < bytes.length; i += 65536) {
    crypto.getRandomValues(bytes.subarray(i, i + 65536));
  }
  const start = await fetch(drive + '/upload/drive/v3/files?uploadType=resumable', {
    method: 'POST',
    headers: { ...headers(), 'Content-Type': 'application/json',
      'X-Upload-Content-Length': String(bytes.length), 'X-Upload-Content-Type': 'application/octet-stream' },
    body: JSON.stringify({ name: 'Focus3D-V2-013-' + Date.now() + '.bin' }),
  });
  const url = start.headers.get('Location');
  if (!start.ok || !url || new URL(url).origin !== drive) throw new Error('เริ่ม upload ไม่สำเร็จ ' + start.status);
  const result = await fetch(url, {
    method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes,
  });
  if (!result.ok) throw new Error('Upload ' + result.status);
  const { id } = await result.json();
  if (!id) throw new Error('ไม่มีรหัสไฟล์');
  file.value = id;
  status.textContent = 'กำลังตรวจสิทธิ์และดาวน์โหลดไฟล์กลับมา…';
  const endpoint = drive + '/drive/v3/files/' + encodeURIComponent(id);
  const meta = await fetch(endpoint + '?fields=ownedByMe,shared,size', { headers: headers() });
  if (!meta.ok) throw new Error('Metadata ' + meta.status);
  const info = await meta.json();
  if (!info.ownedByMe || info.shared !== false || Number(info.size) !== bytes.length) {
    throw new Error('ตรวจสอบเจ้าของ สิทธิ์ส่วนตัว หรือขนาดไฟล์ไม่ผ่าน');
  }
  const download = await fetch(endpoint + '?alt=media', { headers: headers(), cache: 'no-store' });
  if (!download.ok) throw new Error('Download ' + download.status);
  const copy = new Uint8Array(await download.arrayBuffer());
  if (copy.length !== bytes.length || !copy.every((value, i) => value === bytes[i])) {
    throw new Error('ไฟล์ที่ดาวน์โหลดไม่ตรงกับต้นฉบับ');
  }
  return 'ไฟล์ส่วนตัว 80 MiB ตรงกันทุกไบต์';
});
