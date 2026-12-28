# mofz vault

เว็บแอปเก็บบัญชีและรหัสผ่าน รองรับมือถือและเดสก์ท็อป แต่ละคนเข้าสู่ระบบด้วย Google และเก็บข้อมูลใน Google Sheet ส่วนตัวที่แอปสร้างให้

## ตั้งค่า Google Cloud

1. สร้างโปรเจกต์ใน [Google Cloud Console](https://console.cloud.google.com/) และเปิดใช้ **Google Drive API** กับ **Google Sheets API**
2. ตั้งค่า OAuth consent screen ใน Google Auth Platform เลือกประเภทผู้ใช้ที่เหมาะสม ระบุข้อมูลแอป และเพิ่ม scope `https://www.googleapis.com/auth/drive.file` หากแอปอยู่ในโหมด Testing ให้เพิ่มบัญชี Google ที่จะใช้ใน Test users
3. สร้าง OAuth client ประเภท **Web application** และเพิ่ม Authorized JavaScript origins ให้ตรงกับเว็บไซต์ เช่น `http://127.0.0.1:5173` สำหรับเครื่องพัฒนา และ origin HTTPS ของเว็บไซต์จริง (origin ไม่มี path หรือ `/` ท้ายสุด) ต้องเพิ่ม origin ของแต่ละสภาพแวดล้อมแยกกัน
4. คัดลอก `.env.example` เป็น `.env` แล้วใส่ Client ID ใน `VITE_GOOGLE_CLIENT_ID` โดยไม่ต้องใส่ client secret ในแอป
5. รัน `npm install` แล้ว `npm run dev` และเปิด URL ที่แสดงในเทอร์มินัล ถ้าเปลี่ยน `.env` ให้รีสตาร์ต dev server

การเผยแพร่ให้ผู้ใช้อื่นอาจต้องดำเนินการตามขั้นตอนตรวจสอบ OAuth ของ Google และนโยบายที่เกี่ยวข้อง การเข้าใช้จากมือถือหรือ production ต้องเป็น HTTPS และ origin ต้องตรงกับที่ตั้งค่าไว้

## Deploy บน GitHub Pages

1. ใน Google Cloud Console เพิ่ม `https://narasin3336.github.io` ใน **Authorized JavaScript origins** ของ OAuth client เดิม โดยไม่ใส่ `/password_mofz` (ถ้าใช้ custom domain ให้เพิ่ม origin ของ domain นั้นแทน)
2. ใน GitHub repository เปิด **Settings > Secrets and variables > Actions > Variables** แล้วสร้าง repository variable ชื่อ `VITE_GOOGLE_CLIENT_ID` ใส่ OAuth Client ID เดียวกับที่ใช้ใน `.env` ตัว Client ID จะปรากฏในเว็บที่ build แล้ว จึงห้ามใส่ client secret หรือรหัสผ่านในตัวแปรนี้
3. เปิด **Settings > Pages > Build and deployment** แล้วเลือก Source เป็น **GitHub Actions**
4. Push โค้ดและ workflow ไปยัง branch `main` จากนั้นตรวจสอบผลที่แท็บ **Actions** หรือเลือก **Deploy to GitHub Pages > Run workflow** เพื่อสั่ง deploy เอง หากเปลี่ยนค่า variable ต้องรัน workflow ใหม่.
5. เมื่อ deploy สำเร็จ เปิด `https://narasin3336.github.io/password_mofz/` และทดสอบเข้าสู่ระบบด้วย Google หาก OAuth อยู่ในโหมด Testing บัญชี Google ที่ใช้ต้องอยู่ใน Test users

Workflow ตั้งค่า base path ให้ตรงกับ GitHub Pages โดยอัตโนมัติ และรัน `npm test` ก่อน build ทั้งนี้ GitHub Pages เปิดเผยไฟล์เว็บที่ deploy ต่อสาธารณะ

## การใช้งาน

- กดเข้าสู่ระบบด้วย Google และอนุญาตการเข้าถึงไฟล์ที่แอปสร้าง แอปจะค้นหาหรือสร้างไฟล์ `mofz Vault` ใน Google Drive ของบัญชีนั้น ไม่ต้องสร้าง Sheet เอง ใช้บัญชี Google เดิมและ Google Cloud project เดิมเมื่อต้องการเข้าถึงตู้นิรภัยเดิม
- ตั้งรหัสผ่านหลักอย่างน้อย 12 ตัวอักษร ซึ่งแยกจากรหัสผ่าน Google **หากลืมจะไม่สามารถกู้คืนข้อมูลได้** ตั้งค่าครั้งแรกจากอุปกรณ์เดียวเท่านั้น อย่าตั้งพร้อมกันหลายอุปกรณ์
- เพิ่ม แก้ไข ลบ ค้นหา และคัดลอกบัญชีได้ ห้ามแก้ไข ลบ หรือเปลี่ยนลำดับแถวและโครงสร้างใน Sheet ด้วยตนเอง การแก้ไขข้อมูลเดียวกันพร้อมกันอาจทับกันตามลำดับที่ Google บันทึก
- Google access token เก็บเฉพาะในหน่วยความจำและมีอายุจำกัด เมื่อหมดอายุให้ออกจากระบบและเข้าสู่ระบบใหม่ การออกจากระบบในแอปล้าง token ในหน้าเว็บ แต่ไม่ได้เพิกถอนสิทธิ์ของแอปในบัญชี Google
- แอปใช้ `drive.file` ซึ่งจำกัดสิทธิ์เฉพาะไฟล์ที่แอปสร้างหรือผู้ใช้เปิดให้แอปเข้าถึง ไม่ใช่ไฟล์ทั้งหมดใน Drive อย่าแชร์ Sheet ให้ผู้อื่น และเปิดการยืนยันตัวตนสองขั้นตอนสำหรับบัญชี Google

## ความปลอดภัยและข้อจำกัด

- รหัสผ่านหลักและข้อมูลบัญชีไม่ถูกส่งเป็นข้อความปกติ แอปใช้ Web Crypto API สร้างคีย์ด้วย PBKDF2-SHA-256 (600,000 รอบ) และเข้ารหัสแต่ละรายการด้วย AES-256-GCM ก่อนส่งไป Google Sheets ส่วน salt, verifier, ID และเวลาที่แก้ไขถูกเก็บโดยไม่เข้ารหัส
- Sheet เก็บประวัติรายการที่เข้ารหัสไว้เป็นลำดับ รวมถึงรายการที่แก้ไขหรือลบ การลบในแอปซ่อนรายการปัจจุบันแต่ **ไม่ลบข้อมูลเข้ารหัสเดิมหรือประวัติเวอร์ชันของ Google** ผู้ที่มีไฟล์และรู้รหัสผ่านหลักอาจถอดรหัสประวัติเหล่านั้นได้
- แอปไม่ได้ออกแบบเป็นฐานข้อมูลแบบ transactional: ไม่ควรใช้งานหรือแก้ไข Sheet พร้อมกันหลายอุปกรณ์ โดยเฉพาะระหว่างตั้งรหัสผ่านหลักครั้งแรก และควรสำรอง Sheet อย่างปลอดภัย
- รหัสผ่านที่ปลดล็อกอยู่ในหน่วยความจำจนกว่าจะล็อก ออกจากระบบ หรือปิดหน้าเว็บ อุปกรณ์และเบราว์เซอร์ที่ถูกเจาะหรือส่วนขยายที่ไม่ปลอดภัยอาจเข้าถึงข้อมูลได้ คลิปบอร์ดอาจถูกอ่านโดยแอปอื่น
- ใช้งานผ่าน HTTPS ใน production (Web Crypto และคลิปบอร์ดต้องใช้ secure context; localhost ใช้สำหรับพัฒนาได้) แอปยังไม่ได้ผ่านการตรวจสอบความปลอดภัยโดยอิสระ
- `npm test` ทดสอบการเข้ารหัสและการจัดเก็บด้วย Google API จำลอง ส่วน `npm run build` สร้างไฟล์สำหรับ deploy ใน `dist` โดยกำหนด `VITE_GOOGLE_CLIENT_ID` ตอน build
