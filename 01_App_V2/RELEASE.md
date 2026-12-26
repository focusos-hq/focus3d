# Focus 3D V2 — การส่งมอบรุ่นบัญชีเดียว

หน้าเว็บ https://focusos-hq.github.io/focus3d/ เปิดสาธารณะ ข้อมูลบน Drive เป็นของเจ้าของบัญชี Google ที่สร้าง Apps Script เท่านั้น ตรวจอีเมลเจ้าของใน Project Settings และรายชื่อ Test users ของ Cloud Console ก่อนทดสอบ ห้ามใส่อีเมลจริง รหัสผ่าน token ข้อมูลลูกค้า หรือไฟล์งานลง Git

## เปิดใช้งานและตรวจรุ่น

จากราก repository ใช้ Node 20 หรือ 24 และ npm

```sh
cd 01_App_V2
npm ci
npm run typecheck
node qa/private.mjs
node qa/roundtrip.mjs
npm run build -- --mode release --base=/focus3d/
node qa/dist.mjs
npm run dev
```

เปิด http://127.0.0.1:5173/ สำหรับพัฒนา ตั้ง VITE_GOOGLE_CLIENT_ID ใน .env.development.local ด้วย Web client ID ของโปรเจกต์เดียวกับ Backend สำหรับทดสอบ Google เพิ่ม origin ของ localhost ตามที่ใช้จริง ห้ามใช้ client secret ในเว็บ หน้า drive-test.html ใช้เฉพาะใน dev และสร้างไฟล์จริงใน Drive

## เจ้าของระบบและการกู้คืน

- GitHub ขององค์กร focusos-hq ดูแล repo, Actions และ Pages ผู้ดูแลตั้ง repository variable VITE_GOOGLE_CLIENT_ID และตั้ง Environment github-pages ให้ใช้เฉพาะ main
- เจ้าของ Google ดูแล Cloud project focus3d-workspace-2026 และ Apps Script ชื่อ Focus 3D Mockup Studio V2 — Backend ใช้ OAuth แบบ Testing เฉพาะเจ้าของ เปิด Drive, Sheets และ Apps Script API ใช้ drive.file และการยืนยันตัวตนตาม backend/appsscript.json
- อัปเดต Code.gs กับ manifest ในโปรเจกต์เดิม ทดสอบด้วยข้อมูลตัวอย่าง แล้วสร้าง version สำหรับ API executable เดิมแบบ Only myself ห้ามเปิดให้ทุกคน หากเปลี่ยน deployment ID ต้องแก้ src/storage/google/googleConfig.ts และ build ใหม่
- เก็บ Private Index และไฟล์ revision ใน Drive ส่วนตัว อย่าแชร์ผ่านลิงก์ เมื่อเกิด conflict ให้เปิดล่าสุดหรือบันทึกสำเนา เมื่อการเชื่อมต่อหลุดให้ตรวจ revision ล่าสุดก่อนลองใหม่ เก็บไฟล์ที่ยังไม่ทราบผล commit ตรวจ ID เทียบ Projects, Assets และ Revisions ก่อนนำไฟล์ตกค้างที่ไม่มีการอ้างถึงไปไว้ในถังขยะ
- ก่อนปล่อย ให้สำรอง index และ snapshot แบบส่วนตัว เปิด PR เข้า main รอ build-v2 ผ่านและตรวจ diff จากนั้น merge ตรวจ Deploy V2 Production และเปิด URL จริง ตรวจ manifest, icon, Login, Save copy, Open และการแจ้ง conflict ด้วยงานตัวอย่าง
- ย้อนรุ่นโดยสร้าง branch จาก main คืนเฉพาะ source ที่มีปัญหาจาก commit ที่ตรวจแล้วด้วย git restore --source=<sha> -- 01_App_V2/src จากนั้นเปิด PR ผ่าน QA เดิม เก็บ workflow production และข้อจำกัดสิทธิ์ไว้ หากผิดพลาดฝั่ง server ให้แก้ deployment เดิมกลับไป version ที่ใช้ได้ ห้ามลบข้อมูลหรือเขียนทับประวัติ
- ติดตั้งผ่าน Chrome บน Mac ที่เมนู Cast, save and share > Install หรือ Safari > File > Add to Dock เปิดจาก Dock ตรวจว่าแสดงหน้าต่างแอปและ URL ถูกต้อง ต้องออนไลน์เพื่อใช้งาน Drive
- ไม่เปิด Billing ไม่เพิ่มบริการแบบเสียเงิน ตรวจพื้นที่ Drive, Apps Script executions, API quotas และ Actions usage ก่อนปล่อย หยุดการลองซ้ำหากพบข้อจำกัด ถ้าบันทึกออนไลน์ไม่ได้ให้เก็บสำเนาในเครื่องและตรวจไฟล์ก่อนปิดหน้าต่าง

## ผลตรวจ Phase 4 วันที่ 26 ธันวาคม 2026

- V2-030 เจ้าของจริงบน Pages เปิด v1 ส่งสองคำขอจาก revision เดียวกัน สำเร็จหนึ่งครั้ง ปฏิเสธหนึ่งครั้ง เปิด v2 ตรงกับผู้ชนะและเก็บเข้าคลังแล้ว ทดสอบไฟล์ส่วนตัว 80 MiB อ่านกลับตรงกัน ชุด private จำลอง session และบริการ Google ปฏิเสธ viewer, editor, outsider และ revoked สำหรับรุ่นเจ้าของคนเดียว ตรวจ replay, stale save, shared file, failed write และ restore ไม่มีการทดสอบข้ามบัญชีจริง
- V2-031 สร้างข้อมูลใหม่ 1,760 วัตถุและ 3 asset references ตรวจข้อมูลทุกฟิลด์หลังนำเข้า ส่งออก และเปิดกลับ 20 รอบหลัง warm-up บน Node 24 ได้ p95 10.88 ms ใช้เกณฑ์ p95 ไม่เกิน 100 ms ตามที่ผู้ใช้ยืนยัน สำหรับ CI วัดเฉพาะการแปลง JSON ไม่รวม GPU, network และโหลดไฟล์โมเดล
- V2-032 ผู้ใช้ยืนยันผู้ทดลอง 3 คนผ่านงานหลัก ไม่มี P0/P1 และอนุมัติปล่อยเมื่อ QA ผ่าน
- V2-033 ซ้อมสลับ artifact ในเครื่องกลับไป build 7fc9584 แล้วคืนรุ่นใหม่ ตรวจไฟล์ตรงกันทั้งหมด ไม่ได้เปลี่ยน production ระหว่างซ้อม
- V2-034 ใช้คำสั่งและขั้นตอนข้างต้นสำหรับส่งต่อ ผู้ดูแลตรวจผล Actions ใน GitHub ก่อนประกาศใช้งาน
