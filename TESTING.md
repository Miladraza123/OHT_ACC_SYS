# Testing Plan — client ko dene se pehle

Taqreeban **45 minute**. Tarteeb se chalein — har qadam agle ki bunyaad hai.

Har khane ke saamne ✅ ya ❌ lagate jayein. Koi ❌ aaye to wahin ruk kar
theek karwayein, aage na barhein.

---

## 0 · Shuruaat (5 min)

| # | Kaam | Theek hone ki nishani |
|---|---|---|
| 0.1 | Site kholein | Connect screen aati hai |
| 0.2 | Supabase URL + **publishable (anon)** key daalein | Login screen aa jati hai |
| 0.3 | Ghalti se `service_role` key daal kar dekhein | App saaf mana karti hai |
| 0.4 | Admin se login | Masters khul jata hai |
| 0.5 | Ghalat password se login | "Could not sign in" — andar nahi jata |

> **Yaad rahe:** system abhi bilkul khali hai. Har ginti 1 se shuru hogi.

---

## 1 · Bunyaadi setup (10 min)

| # | Kaam | Theek hone ki nishani |
|---|---|---|
| 1.1 | Masters → **Firms** → firm banayein, "Default" tick | List mein aa gayi |
| 1.2 | Firm ka logo upload karein | Bill par nazar aata hai |
| 1.3 | Masters → **Warehouses** dekhein | 2 pehle se mojood |
| 1.4 | **Party** banayein — customer, opening 0 | List mein aa gayi |
| 1.5 | Ek **supplier** banayein | List mein aa gaya |
| 1.6 | **Item** banayein — unit `kg`, sale/purchase rate | List mein aa gaya |
| 1.7 | Usi item mein doosri unit `ton`, factor `1000` | Save ho gayi |
| 1.8 | Masters → **Setup** — currency, prefix, financial year | Save ho gaya |

---

## 2 · Kharid aur bikri — asal hisaab (15 min)

**Yehi sab se ahem hissa hai.** Har qadam par number aur balance khud
ginn kar milayein.

| # | Kaam | Theek hone ki nishani |
|---|---|---|
| 2.1 | Billing → **Purchase** — supplier se 100 kg @ 200 | Bill number **P-0001** |
| 2.2 | Masters → Items mein stock dekhein | Stock **100**, avg cost **200** |
| 2.3 | **Sale** — customer ko 40 kg @ 260 | Bill number **S-0001** |
| 2.4 | Item ka stock dobara | Stock **60**, avg cost **200** |
| 2.5 | Party ka ledger kholein | Customer par **10,400** |
| 2.6 | Doosri **purchase** — 100 kg @ 300 | Avg cost **~260** (weighted average) |
| 2.7 | **Ton** wali unit se sale — 0.05 ton | Bill par `ton` chapta hai, stock se **50 kg** kam |
| 2.8 | **Sales Return** — 10 kg wapas | Stock barh gaya, party ka balance kam |
| 2.9 | Bill mein **rate badlein** aur save karein | Balance aur stock dono theek |
| 2.10 | Bill **delete** karein | Recycle Bin mein gaya, stock wapas |
| 2.11 | Masters → **Recycle Bin** se restore | Bill wapas, stock phir adjust |

**Sab se bara test:** Reports → **Trial Balance** kholein.
Debit aur Credit ka total **barabar** hona chahiye.

---

## 3 · Cutting / Processing (10 min)

Sirf tab jab client cutting ka kaam karta ho.

| # | Kaam | Theek hone ki nishani |
|---|---|---|
| 3.1 | **Material Inward** — party se 2 coil, 500 kg har ek | Number **MI-0001**, serial **CUT-2026-000001** |
| 3.2 | **Party Coil Stock** dekhein | 1000 kg "bina kata" |
| 3.3 | **Cutting Job** — 500 kg input, output daalein | Number **CJ-0001** |
| 3.4 | Job **Completed** karein | "Ready for Delivery" mein aa gaya |
| 3.5 | Adhoore (draft) job se delivery banane ki koshish | System rok deta hai |
| 3.6 | **Delivery Challan** banayein | Number **DC-0001** |
| 3.7 | Weighbridge ka wazan 2 kg zyada daalein | Qabool ho jata hai (tolerance) |
| 3.8 | Wazan 200 kg zyada daalein | System rok deta hai |
| 3.9 | **Material Return** — bacha hua raw wapas | Number **MR-0001** |
| 3.10 | **Service Invoice** banayein | Number **SV-0001**, party ledger mein aa gaya |
| 3.11 | Usi job ka doosra bill banane ki koshish | "pehle hi bill ho chuka" |
| 3.12 | **Coil Ledger** kholein | Har harkat tarteeb se |
| 3.13 | Cutting Job mein size daalein — Width `4` **ft**, Length `10` **ft**, Pieces `20`, coil `4mm` | Weight khud `2332.8` ban jati hai |
| 3.14 | Pieces `10` kar dein | Weight khud aadhi ho kar `1166.4` ho jati hai |
| 3.15 | Width ya Length ka unit badlein (jaise `mm` se `ft`) | Weight foran dobara ban jati hai |
| 3.16 | Weight khud khana chhu kar apna number likh dein | Mehfooz rehta hai jab tak Width/Length/Pieces/coil na badlein |
| 3.17 | Job → **Print** | Pehle poochta hai: **A4 Print**, **80mm Receipt**, ya **54mm Receipt** |
| 3.18 | **A4 Print** | Bilkul waisi jaisi pehle thi |
| 3.19 | **80mm Receipt** | Asal 80mm thermal chaurai — A4 ka koi andaaza nahi |
| 3.20 | **54mm Receipt** | Asal 54mm thermal chaurai — chhota font, magar parha ja sake |
| 3.21 | Receipt par har coil ka hissa | Coil ka apna number + naap + usi ki sizes |
| 3.22 | Receipt par size ka likha hua | `4ft × 300mm` — dono unit apne apne |
| 3.23 | Har cutting-size line | Pcs AUR Weight dono sath (jaise `20 Pcs · 2,000 Kg`) |
| 3.24 | Bahut lamba naam/number kisi coil/party mein daal kar dekhein | Kata ya chhupa nahi — agli line par chala jata hai |
| 3.25 | Receipt ke neeche | Sirf Total Pcs, Total Weight, Signature |
| 3.26 | Party Coil Stock → Ahmed ki coil par **Transfer** dabayein, Bilal chunein, wazan aadha daalein | Form bharti hui aati hai; Save par **CT-0001** banta hai |
| 3.27 | Ahmed ki coil dekhein | Bina kata maal utna kam; ledger mein "Transfer out → Bilal" |
| 3.28 | Bilal ki coil dekhein | Nayi coil, utna hi wazan, "Transfer in ← Ahmed (CT-0001)" |
| 3.29 | Balance se zyada wazan daal kar Save | System rok deta hai, wajah likhi aati hai |
| 3.30 | Ahmed ko hi transfer karne ki koshish | System rok deta hai |
| 3.31 | Transfer ka **Print slip** | Dono naam, coil, wazan, saboot, teen sign ki jagah |
| 3.32 | Bilal ki nayi coil par cutting job aur challan | Aam tareeqe se ban jata hai; Ahmed ke purane job/challan/invoice bilkul waise |
| 3.33 | Bilal ne coil use kar li ho phir Transfer **Cancel** karein | System rok deta hai (kaam ho chuka) |
| 3.34 | Bilal ne kuch use na kiya ho to Transfer **Cancel** | Ho jata hai, Ahmed ka bina kata maal wapas |
| 3.35 | Sirf `cutting_transfer_view` wala user | List dekhta hai, Naya/Cancel ke button nahi |
| 3.36 | Cutting Job mein **+ Sub Order** dabayein, har sub order ka naam, input coil aur sizes | Har sub order ka alag card; save par SO-1, SO-2 bante hain |
| 3.37 | Ek hi coil do sub orders ke input mein (alag alag KG) | Ho jata hai; coil ka consumed dono ka jama |
| 3.38 | Sub order ki size ke "Kis coil se" mein | Sirf usi sub order ke input wali coils |
| 3.39 | Delivery Challan → Ready material | Har size ke saath uska `SO-n` (jab job mein 1 se zyada sub order hon); ek challan mein kai sub orders ka maal bhi ja sakta hai |
| 3.40 | Challan ban jane ke baad wo job kholein | Jis sub order ka maal gaya wo lock (grey, naam bhi); baaqi sub orders badal sakte hain, naya sub order bhi jod sakte hain |
| 3.41 | Service Invoice → + Unbilled sub orders | Ek ya kai sub orders chunein (ek job ke ya alag jobs ke); ek sub order ek hi invoice par |
| 3.42 | Cutting Job **Print** → 80mm / 54mm / A4 | Har sub order ki apni patti aur apna total; aakhir mein poore job ka total |
| 3.43 | Purane jobs | Bilkul waise; har job ko SO-1 mil gaya |
| 3.44 | Service Invoice mein 2 job chunein, har charge line par "Kis job ka charge" chunein | Dropdown sirf tab aata hai jab invoice par job juda ho; ek hi job ho to khud chun leta hai |
| 3.45 | Invoice **Print** (job juda ho) | Ek hi table: har job ki ek line — Coil (neeche chhota job + challan no.), Material, Thk mm, Basis, Qty, Rate, Amount. Ek job ke kai charges ho to coil wale khane unki lines tak phailte hain; jo charge kisi job se nahi jura wo aakhir mein service ke naam ke saath; phir Total |
| 3.46 | Bina job wali (ya purani) invoice print | Purani shakl: sirf Service / Basis / Qty / Rate / Amount |
| 3.47 | **Party Coil Stock** → upar **Print** | A4: party ke hisaab se group (band mein coil gine aur "hamare paas" kg), har party ka total, aakhir mein KUL TOTAL. Jo filter/search laga ho wahi coils aate hain |
| 3.48 | Party Coil Stock → **Download PDF** | Seedhi PDF file download hoti hai (`Party-Coil-Stock-active-DD-Mon-YYYY.pdf`): wahi layout, har page par header aur "Page 1 of N". PDF pehli dafa internet se library laati hai — internet na ho to Print → Save as PDF |
| 3.49 | Party ledger (Masters → party → Ledger): Sale / Purchase / Service Invoice ke neeche **Details ▾** | Click par bill ki tafseel khulti hai (Sale: item, qty, unit, rate, amount; Service Invoice: coil, job, challan, thk, material, qty × rate, basis, amount). Details dabane se bill nahi khulta; bill kholne ke liye baqi row par tap |
| 3.50 | Party ledger **Print** | Har bill ki tafseel hamesha khuli; Date aur Balance ek line mein; Debit/Credit/Balance saaf alag; aakhir mein Closing balance |
| 3.51 | Service Invoice aur Delivery Challan **Print** (A4) | Page ke bilkul neeche patti: OHT Solutions logo, "Powered by OHT Solutions", www.ohtsolution.com aur WhatsApp ka QR (beech mein chhota WhatsApp nishan). QR phone se scan karein — 923323403985 ki chat khulti hai. Lambi invoice mein patti sirf aakhri page par |
| 3.52 | Masters → Company Setup → **"Powered by OHT Solutions" patti chhapein** (db/42 ke baad dikhta hai) | Band karein → invoice/challan par patti nahi aati; dobara chalu karein to aa jati hai. Baqi prints (inward, job, bill) par kabhi nahi |
| 3.53 | Material Returns → ek return kholein → **Print** | "RETURN CHALLAN": MR number, party, gaari, coil, material, thk, width, coil ka wazan, **wapas (KG)**, abhi baqi bina kata; koi charge nahi; neeche Prepared / Driver / Received aur OHT patti |
| 3.54 | Ek coil ka maal do dafa wapas (jaise 5000 mein se 2500, phir 2000) | Do alag MR, har ka apna challan; coil par bina kata 500 bachta hai; hadd se zyada likhein to save nahi hota |
| 3.55 | Material Return ke neeche **Billing** card → "Charge ka bill banayein" | Naya Service Invoice khulta hai: party aur MR pehle se bhare; koi bhi charge likh kar save; MR par "BILLED SV-xxxx" |
| 3.56 | Billed MR cancel karna | Nahi hota (pehle invoice cancel karein). Invoice cancel karein → MR dobara "BILL NAHI BANA" |
| 3.57 | "Bina bill ke band karein" / "Dobara kholein" | MR par "BINA BILL KE BAND"; invoice ke "+ Material Return" mein nahi aata; dobara khol dein to aa jata hai |
| 3.58 | Service Invoice → **+ Material Return chunein** (kai MR ek invoice par) | Sirf is party ke unbilled MR; invoice print par "Material Return: MR-0001 (2,500 kg), MR-0002 (2,000 kg)" |
| 3.59 | Masters → Parties ki upar wali patti **To collect / To pay** | Sirf Customer, Supplier, Customer & Supplier ginte hain. Bank, Expense head, Other, Home account (aur apni banayi category) ka balance isme nahi aata |
| 3.60 | Masters → **Trial Balance** | Upar 3 button: Customer / Supplier (pehle se khula), Baqi accounts, Sab. Har button mein category ke heading (Customer, Supplier, Bank, Expense head, Home account...) aur apna alag Total to collect / Total to pay; Sab = dono ka jod |
| 3.61 | Delivery Challan / Material Return / Service Invoice → **Print** | Pehle poochta hai: **A4 Print** ya **80mm Receipt** (54mm in teeno mein nahi; Cutting Job mein pehle jaisa A4/80mm/54mm) |
| 3.62 | 80mm receipt (thermal printer par) | Upar firm ka naam, boxed title, tafseel; neeche dastakhat aur QR + "Powered by OHT Solutions". Parchi ki lambai maal ke hisaab se, ek hi parchi. Thermal printer par Margins None / paper 80mm rakhein; QR phone se scan karein |
| 3.63 | Cutting → Settings → Coil closing → **Tayyar maal ki chhoot (KG)** (db/44 ke baad dikhta hai, default 25) | Khana nazar aata hai; badal kar Save karein to DB mein save |
| 3.64 | Coil par delivery ke liye **tayyar maal hadd ke andar** (jaise 20 KG) → **Coil band karein** | Dialog + reason aata hai, ismein likha hota hai ke tayyar maal variance maana jayega; Yes par coil band, Ready for Delivery se wo coil hat jati hai, remarks mein variance likha |
| 3.65 | Tayyar maal **hadd se zyada** (jaise 34.54 > 25) | Coil screen par hint "pehle Delivery Challan banayein"; button dabane par dialog nahi, saaf paigham; coil active rehti hai |
| 3.66 | Hadd 0 karein | Pehle jaisa: 1 KG bhi tayyar ho to coil band nahi hoti |
| 3.67 | **Print Station** (db/45 + `print-agent/README.md`): station laptop par agent chalayein; kisi dusre computer / mobile se koi bhi document → **Print** | Dialog: "Is device ke printer par" ya "Station …" (hara nishan = online). Station chunne par kaagaz station ke printer par chhapta hai; A4 aur 80mm dono; Delivery Challan, Return Challan, Invoice, Cutting Job, bill, party ledger, Daily Ledger |
| 3.68 | Station laptop band karke print bhejein, phir on karein | Kaam queue mein rukta hai (Masters / Cutting → Print Queue), on hote hi chhap jata hai; hadd se purana ho to EXPIRE (hadd Print Queue → Stations mein), "Dobara" se phir bhej sakte hain |
| 3.69 | Print Queue mein fail kaam | Wajah likhi hoti hai (jaise "printer set nahi"); Dobara / Cancel chalte hain |
| 3.70 | Masters → Trial Balance → PDF / Print (Dono / Sirf Receivables / Sirf Payables) | Dr wale Receivables mein, Cr wale Payables mein; supplier ka advance Receivables mein ("advance diya"), customer ka advance Payables mein ("advance liya"); zero balance, bank, expense nahi; Total aur Net sahi |
| 3.71 | Masters → Parties list ke tag | "THEY OWE / WE OWE" ki jagah har category mein "DR / CR" |
| 3.72 | Cutting → Party Coil Stock: vehicle number | Coil ki line mein width ke baad gaari ka number (Inward ke vehicle_no se); Print aur PDF mein "Vehicle" column; khali / transfer wali coil par kuch nahi; purani (aakhri 300 inward se bahar) coil par bhi aata hai |

---

## 4 · Daily Ledger (5 min)

| # | Kaam | Theek hone ki nishani |
|---|---|---|
| 4.1 | Aaj ki sheet mein credit/debit entries | Total khud ginn jate hain |
| 4.2 | Party ka naam link karein | Naam mil jata hai |
| 4.3 | Kal ki sheet kholein | Opening pichle din ka closing |
| 4.4 | Credit side par party chunein → **Invoice** button dabayein | Us party ki khuli invoices/bills (baqi raqam ke saath) ki list; ek chunein to line par ✓ INVOICE-NO ka hara tag aata hai. "koi invoice nahi" chunein to jor hat jata hai |
| 4.5 | Jorne ke baad Sale / Purchase / Service Invoice kholein | List aur screen par **PARTIAL** (ya **PAID** jab poori raqam mil jaye), "Received (Daily Ledger)" ki line, Baqi sahi; print par Paid aur Balance |
| 4.6 | Bill / Invoice banate waqt | **"Paid now" ka khana nahi hota** — hint likha hota hai ke payment Daily Ledger mein likhein |
| 4.7 | Party ka khata | Wohi payment sirf **ek dafa** ("Received"), double nahi |
| 4.8 | Jori hui line sheet se mita dein | Invoice par wo payment khud hat jati hai |
| 4.4 | **Print** karein | Saaf chhapta hai |

---

## 5 · Permissions — hifazat (5 min)

**Yeh test na chhorein.** Ghalat permission ka matlab client ka staff
wo kaam kar lega jo usay nahi karna chahiye.

| # | Kaam | Theek hone ki nishani |
|---|---|---|
| 5.1 | Masters → Users → **+ New User** — naam, password, sirf `bill_create` | Ban gaya, dashboard jane ki zaroorat nahi |
| 5.2 | Us user se login karein | Andar aa gaya |
| 5.3 | Sidebar dekhein | Users, Backup, Wipe **nazar nahi aate** |
| 5.4 | Bill banayein | Ban jata hai |
| 5.5 | Bill **delete** karne ki koshish | Mana kar deta hai |
| 5.6 | Party edit karne ki koshish | Mana kar deta hai |
| 5.7 | Admin se us user ko **band** (inactive) karein | Us ka login foran band |
| 5.8 | Us user ka **naam badlein** → naye naam se login | Chal jata hai |
| 5.9 | Us ka **password badlein** → naye se login | Chal jata hai, purana nahi |
| 5.10 | Sidebar → **Change Password** — mojooda ghalat daalein | "Mojooda password ghalat hai" |
| 5.11 | Dono naye password alag daalein | "Dono aik jaise nahi hain" |
| 5.12 | Sahi bharein → Save | "Password badal diya gaya" |
| 5.13 | Sign out → **naye** password se login | Chal jata hai |
| 5.14 | Wahi, **purane** password se login | Nahi chalta |

---

## 6 · Backup aur Restore (5 min)

| # | Kaam | Theek hone ki nishani |
|---|---|---|
| 6.1 | GitHub → Actions → **Daily Backup** → Run workflow | Hara nishan |
| 6.2 | Email dekhein | Do file — `.xlsx` aur `.json` |
| 6.3 | Excel kholein | Ledger, Account, Bills, Coils — sab sheets |
| 6.4 | Subject par `⚠ ADHOORA` to nahi? | Nahi hona chahiye |
| 6.5 | Masters → **Restore** → wahi JSON → **Check karein** | Table ke hisaab se preview |
| 6.6 | **Cancel** karein | Kuch nahi badla |

> Restore ka asal test **client ke data par na karein**. Zaroorat ho to
> alag test project banayein.

---

## 7 · Aakhri jaanch (5 min)

| # | Kaam | Theek hone ki nishani |
|---|---|---|
| 7.1 | Mobile par site kholein | Sahi khulti hai |
| 7.2 | Phone par **Install** karein | Home screen par icon |
| 7.3 | Internet band kar ke app kholein | Purana data dikhta hai, "Offline" likha aata hai |
| 7.4 | Internet band mein bill banayein | "Offline — save queued" aata hai; internet aate hi **sirf aik dafa** server par jata hai, gum nahi hota |
| 7.5 | Bill **print** karein | Firm ka naam, logo, terms — sab theek |
| 7.6 | Reports → **Aging** | Sahi buckets |
| 7.7 | Masters → **Period Lock** lagayein | Purane bill band ho gaye |
| 7.8 | Lock hata dein | Dobara khul gaye |
| 7.9 | Sign out → ☑️ "Is device par mehfooz data bhi mita dein" | Dobara login par app bilkul khali, connection yaad hai |

---

## Client ko dene se pehle — aakhri list

- [ ] Section 2 ke saare hisaab theek — Trial Balance barabar
- [ ] Har number 1 se shuru hua (S-0001, P-0001, MI-0001, CJ-0001…)
- [ ] Permissions asal mein rokti hain, sirf button chhupati nahi
- [ ] Change Password ke baad purana password waqai nahi chalta
- [ ] Backup email aa rahi hai, dono file saath
- [ ] Test ka saara data phir se saaf (`db/29_bulk_wipe.sql`)
- [ ] Ginti dobara 1 par
- [ ] Sirf wo users bache jo client ko chahiyen
- [ ] Client ko batayein: backup roz **subah 6 baje** khud chalti hai

---

## Kuch theek na ho to

| Kya dikhta hai | Kya dekhein |
|---|---|
| "No internet" magar internet chalu hai | Bara kaam 8 second se zyada le raha hai — `DEPLOYMENT.md` ka wipe wala hissa |
| Ginti 1 se shuru nahi hui | `db/28_fresh_start.sql` chalayein |
| Restore beech mein ruk gaya | Period lock — natija screen par wajah likhi aati hai |
| Backup email nahi aayi | GitHub → Actions → laal run → log dekhein |
| "permission denied for function" | `db/27_security_hardening.sql` reh gaya hai |
| Change Password par "yeh hissa database mein nahi hai" | `db/32_change_own_password.sql` reh gaya hai |
| Cutting size mein Width/Length ke alag unit nazar nahi aate | `db/33_cutting_size_units.sql` reh gaya hai |
| Cutting job save par "Could not find the 'width' column" | `db/36_cutting_fixes.sql` reh gaya hai |
| Aging report khulti nahi (404) | `db/35_accounting_fixes.sql` reh gaya hai |
| Coil Transfer ka menu nahi / "function does not exist" | `db/37_coil_transfer.sql` reh gaya hai |
| Transfer ki nayi coil ka serial purani tarah (CUT-yyyy-nnnnnn) | `db/38_coil_transfer_serial.sql` reh gaya hai |
| Cutting Job mein "+ Sub Order" nahi / Invoice mein sirf poore job | `db/39_job_sub_orders.sql` reh gaya hai |
| Invoice ki charge line par "Kis job ka charge" nahi aata | `db/40_invoice_line_job.sql` reh gaya hai |
| Daily Ledger mein Invoice button par "SQL 41 chalani hai" / bill par PARTIAL nahi aata | `db/41_doc_payment_links.sql` reh gaya hai |
| Company Setup mein "Powered by" ka switch nahi dikhta (patti phir bhi chhapti hai) | `db/42_print_powered_by.sql` reh gaya hai (optional) |
| Material Return par Billing card / Invoice mein "+ Material Return" nahi aata | `db/43_material_return_billing.sql` reh gaya hai |
| Coil band karte waqt chhota tayyar maal par bhi "pehle challan" aata hai / Settings mein hadd ka khana nahi | `db/44_coil_close_pending_tolerance.sql` reh gaya hai |
| Print dialog mein station nahi aate / Print Queue "SQL 45 chalani hai" | `db/45_print_station.sql` reh gaya hai |
