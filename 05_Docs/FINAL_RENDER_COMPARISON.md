# Final Render Quality — Workflow Comparison (V2-054 / V2-055)

เอกสารเปรียบเทียบแนวทางการเรนเดอร์ภาพจบสำหรับ **Focus 3D Mockup Studio V2** (อ้างอิงแนวทาง **App-first** ตามที่คุณเพลงยืนยัน)

## เปรียบเทียบ 3 แนวทาง

| เกณฑ์ | A) App-Only PBR Render (แนะนำเป็นหลัก) | B) Easy Render Package → Blender (Cycles) | C) Hybrid Render (Product RGBA + ฉากภายนอก) |
| :--- | :--- | :--- | :--- |
| **ความเร็ว / ความง่าย** | เร็วที่สุด (จบในแอป ปุ่มเดียว) | ปานกลาง (Export `.glb + .py` → Run ใน Blender → F12) | ปานกลาง-สูง (Composite ภายนอก) |
| **ความถูกต้องรูปทรง/ฉลาก** | 100% ตรงฉากจริง ไม่เพี้ยน | 100% ตรงฉากจริง (หน่วย Meter) | 100% ล็อกพิกเซลสินค้า/AW จาก Product RGBA Pass |
| **ความสมจริงแก้วใส / เงาสะท้อน** | ดีมากสำหรับพรีเซนต์เร็ว (PBR + RoomEnvironment + ACESFilmic) | สูงสุด (Path Tracing, IOR, Caustics, Multi-layer PET) | ขึ้นกับฉากภายนอก (แก้วใสแนะนำเรนเดอร์คู่แสงฉาก) |
| **ค่าใช้จ่าย** | ฟรี (Local Browser) | ฟรี (Blender Local) | ฟรี/ตามเครื่องมือภายนอกที่เลือก |

## แนวทางใช้งานจริง (App-first)
1. **งานทั่วไป / พรีเซนต์ลูกค้า / เช็กแบบเร็ว:** ใช้ **Render Studio** ในแท็บ `Export` ปรับ Preset (`Product Studio Soft`, `Bright Clean`, `Warm`, `Booth`), `Exposure`, `Contrast / Saturation / Warmth` และกด `Render & Download PNG (4K)` ได้ทันที
2. **งานโฆษณาที่ต้องการแสง-เงากระปุกใสระดับสตูดิโอ (Blender):** กด **`Easy Render Package (.glb + .py)`** แล้วรันสคริปต์ใน Blender เพื่ออัปเกรด Clear PET + จัดไฟอัตโนมัติโดยไม่ต้องต่อ Shader Nodes เอง
3. **งานแคมเปญ / Composite ฉากสร้างสรรค์ (Hybrid):** กด **`Product RGBA Pass (Hybrid)`** เพื่อส่งออกเฉพาะตัวสินค้าและฉลากพื้นใสที่ความละเอียดสูง นำไปวางซ้อนบนฉากหลังโดยไม่ให้ AI วาดสินค้าหรือข้อความฉลากใหม่

## Checklist ตรวจรับภาพจบ (HC8010 Reference)
- [ ] รูปทรงและสัดส่วนสินค้า (Ø80×H100 mm) ตรงฉากต้นฉบับ
- [ ] ข้อความ โลโก้ และตำแหน่ง Body Wrap / Lid Artwork ไม่ผิดเพี้ยน
- [ ] Opacity ฉลากและวัสดุ Clear PET เห็นสินค้าด้านในสอดคล้องกัน
- [ ] ไม่มีเส้น Grid, Gizmo หรือ Artwork Guide ติดไปในภาพส่งออก
