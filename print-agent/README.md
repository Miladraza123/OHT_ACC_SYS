# OHT Print Agent — kisi bhi device se ek laptop ke printer par print

Printer (thermal 80mm ya A4) jis laptop / computer se juda hai, us par ye chhota program chalta hai.
Phir **koi bhi computer ya mobile** app mein Print dabaye to kaagaz seedha is laptop ke printer par chhapta hai.
**App ya koi page khula rakhne ki zaroorat nahi** — laptop on ho aur agent chal raha ho, bas.
Laptop band ho to print kaam queue mein rukte hain aur on hote hi chhap jate hain
(ya itne purane ho jayen ke Settings ki hadd guzar jaye to "expire" ho jate hain).

Har printer-laptop ek **Station** hota hai (jaise "Office", "Godown"). Kai stations ho sakte hain.

## 1. Pehli dafa tayyari (admin ek dafa karta hai)

1. Supabase SQL Editor mein `db/45_print_station.sql` chalayein (poori file). Check:
   `select to_regclass('public.print_stations') is not null;` → `true`
2. App kholein → **Masters → Print Queue → Stations → + Naya station** → naam likhein (jaise `Office`).
3. Jo text (config.json) dikhe wo **abhi copy** kar lein. Kunji dobara nahi dikhti (kho jaye to "Nayi kunji" banayein).

## 2. Station laptop par install (ek dafa)

**Aasaan raasta (Windows):** `setup-windows.bat` double-click karein, wo `npm install` chalata hai, `config.json` bana kar Notepad mein kholta hai, aur printer ke naam dikhata hai. Phir neeche ke qadam 6-8.

1. **Node.js** (version 18 ya naya) lagayein: https://nodejs.org  (LTS).
2. **Google Chrome** (ya Microsoft Edge) laptop par hona chahiye.
3. Is `print-agent` folder ko laptop par rakhein (jaise `C:\OHT\print-agent`).
4. Folder mein Command Prompt kholkar: `npm install`
5. Folder mein `config.json` naam ki file banayein, aur App se copy kiya hua text paste karein.
   `a4Printer` aur `thermalPrinter` mein is laptop ke printer ke **bilkul sahi naam** likhein.
   Naam dekhne ke liye: `node agent.mjs --list-printers`
   (Jis printer ka kaam nahi, uska naam khali chhor dein — jaise sirf thermal ho to `a4Printer` khali.)
6. Test: `node agent.mjs --test-page` — printer par ek test page nikalna chahiye.
7. Chalayein: `start-agent.bat` (Windows) ya `./start-agent.sh` (Mac / Linux).
8. **Har baar login par khud chalne ke liye (Windows):** `install-startup-windows.bat` ek dafa chalayein.
   Mac: `com.oht.printagent.plist.example` mein likhi hidayat.

Agent chalta ho to app mein **Masters → Print Queue → Stations** par station ke saamne **hara nishan (Online)** dikhta hai.

## 3. Roz ka istemaal

- Kisi bhi document par **Print** dabayein. Dialog poochega: *Is device ke printer par* ya *Station "Office"*.
  "Yaad rakhein" tick karne par dobara nahi poochega (Print Queue → Stations mein "Reset" se wapas).
- **Print Queue** (Masters ya Cutting ke sidebar mein, ya print dialog se) mein har kaam ki halat dikhti hai.
  Fail ya expire hone par **Dobara** dabayein, ya **Cancel** karein.
- Purane queued kaam kitni der baad expire hon: **Print Queue → Stations → hadd (minute)**. 0 = kabhi nahi.

## 80mm thermal parchi ke liye
- Printer driver mein paper size 80mm (Roll) rakhein, margins 0.
- Agent parchi ki lambai khud naapta hai.
- Pehle din ek parchi nikal kar dekhein (QR phone se scan karein). Kaagaz kat jaye ya khali jagah aaye to
  driver ki "Feed / Top margin" setting dekhein.

## Masla ho to
- `agent.log` (isi folder mein) dekhein.
- "queue se rabta nahi" — internet ya `supabaseUrl` / `anonKey` check karein.
- "Station ya kunji ghalat" — app se nayi kunji banakar config.json mein dalein.
- "Chrome nahi mila" — config.json mein `"chromePath": "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"`.
- Test ke liye (printer ke bajaye PDF folder): `"outputDir": "C:\\OHT\\pdf-out"`.
