# Blender Studio — คู่มือนำเข้า GLB และจัดแสงเรนเดอร์ (V2-052 / V2-053)

คู่มือนี้ใช้สำหรับนำฉากจาก **Focus 3D Mockup Studio V2** (ปุ่ม **Export for Blender (.glb)**) เข้ามาจัดแสงและเรนเดอร์ภาพคุณภาพสูงใน **Blender**

---

## 1. ส่งออกจาก Focus 3D Mockup Studio
1. เปิดโปรเจกต์ Packaging (เช่น `HC8010`) หรือ Booth ใน Focus 3D
2. ตรวจสอบตำแหน่งสินค้า, พร็อพ, ฉลาก (Body Wrap / Lid Artwork) และค่า Opacity ให้เรียบร้อย
3. เข้าแท็บ **Export** → คลิก **`Export for Blender (.glb)`**
4. ระบบจะดาวน์โหลดไฟล์ `<project>-blender.glb` (ขนาดจริงเป็นหน่วย **Meter** เช่น กระปุก Ø80×H100mm = `0.08 × 0.10 m`)

---

## 2. เปิด Template ฉากสตูดิโอใน Blender
1. เปิด **Blender** (แนะนำ 4.0+)
2. ไปที่แท็บ **Scripting** → เปิดไฟล์ [`blender_studio_template.py`](./blender_studio_template.py) → กด **Run Script** (▶)
3. สคริปต์จะสร้างฉากสตูดิโอให้ทันที:
   - พื้นโค้ง **Studio_Cyclorama**
   - ไฟ 3 ดวง (**Studio_Key_Light**, **Studio_Fill_Light**, **Studio_Rim_Light**)
   - กล้อง **Studio_Camera** (เลนส์ 50mm) และตั้งค่า Cycles + Resolution `2048×2048`
   - *เปลี่ยนพรีเซ็ตไฟได้โดยแก้บรรทัดสุดท้ายเป็น:* `"soft_product"`, `"bright_clean"`, `"warm_premium"`, หรือ `"rim_light"`

---

## 3. นำเข้าไฟล์ `.glb` และตรวจสอบฉลาก / วัสดุ
1. ไปที่ **`File > Import > glTF 2.0 (.glb/.gltf)`** แล้วเลือกไฟล์ `<project>-blender.glb`
2. ตรวจสอบ **Scale / ตำแหน่ง**: วัตถุจะเข้ามามีขนาดจริงเป็นเมตรตรงกลางพื้นสตูดิโอ (`Z = 0`)
3. **การปรับวัสดุ Clear PET / แก้วใส (แนะนำ):**
   - ตัวส่งออก glTF จะตั้งค่า `Alpha` พื้นฐานมาให้ หากต้องการความใสสมจริงแบบมีหักเหแสง (IOR):
   - เลือกตัวกระปุก → เปิด **Shader Editor** → ปรับ `Transmission Weight = 1.0`, `IOR = 1.49` (PET) หรือ `1.52` (Glass), `Roughness = 0.05` และตั้ง `Alpha = 1.0`
4. **การตรวจฉลาก (Body Wrap / Lid Artwork):**
   - ฉลากจะถูกแยกเป็น Mesh ซ้อนบนตัวกระปุกพร้อม UV และ Opacity ตามที่ตั้งใน Focus 3D

---

## 4. ปรับแสง กล้อง และเรนเดอร์
- **ปรับตำแหน่ง/กำลังไฟ:** เลือก `Studio_Key_Light` / `Fill` / `Rim` แล้วปรับ `Power (W)`, `Size` (ยิ่งใหญ่เงายิ่งนุ่ม) และ `Color`
- **เปลี่ยนมุมกล้อง:** กด `Numpad 0` เพื่อเข้ามุมกล้อง → กด `N` → ติ๊ก `View > Camera to View` เพื่อหมุนจัดองค์ประกอบได้ทันที
- **พื้นหลังโปร่งใส (Transparent PNG):** ไปที่ `Render Properties > Film > ติ๊ก Transparent`
- **เรนเดอร์ภาพ:** กด **`F12`** (หรือ `Render > Render Image`) → **`Image > Save As`** เป็น `.png`
