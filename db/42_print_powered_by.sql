-- ============================================================
--  42 — "Powered by OHT Solutions" patti ka on/off switch (OPTIONAL)
--
--  Service Invoice aur Delivery Challan ki A4 print ke neeche OHT Solutions ki patti
--  (logo, website, WhatsApp QR) aati hai. Yeh column Masters > Company Setup mein
--  uska switch deta hai. Na chalayein to patti hamesha ON rehti hai, baqi sab theek.
--  Dobara chalana mehfooz hai. Koi purana data nahi badalta.
-- ============================================================

alter table public.app_settings add column if not exists print_powered_by boolean not null default true;

-- Jaanch (sirf parhne wali):
--   select print_powered_by from public.app_settings where id = 1;      -- true
