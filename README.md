# HASSAN@

Personal AI agent jo Android phone ke browser mein chalta hai. Koi paid API, key ya subscription nahi.

## Phone par lagane ke steps

1. **ZIP kholein.** Phone ke Files app mein `HASSAN.zip` par tap karke "Extract" karein.
2. **Repository banayein.** Chrome mein github.com par login karein, `+` > **New repository**. Naam `hassan-agent`, **Public** chunein, **Add a README** band rakhein, phir **Create repository**.
3. **Files upload karein.** Naye page par **uploading an existing file** link dabayein, **choose your files** se extract ki hui SAARI files select karein, phir **Commit changes**. Sab files ek hi jagah hain, koi folder nahi.
4. **Website on karein.** Repository **Settings > Pages**. "Source" mein **Deploy from a branch**, branch **main**, folder **/(root)**, **Save**.
5. **App kholein.** 1-3 minute baad `https://AAPKA-USERNAME.github.io/hassan-agent/` kholein.
6. **Install karein.** Chrome menu (⋮) > **Add to Home screen**.
7. **AI load karein.** App mein ⚙️ **Setup** > model chunein > **Model load karo** (Wi-Fi par). WebGPU na ho (jaise Android 9 phones) to **CPU: Qwen 0.5B** khud select hota hai; wo slow ho to **SmolLM2** try karein.

Agar GitHub upload page phone par masla kare to Chrome menu se **Desktop site** on karein.

## Har file kya karti hai

| File | Kaam |
|---|---|
| index.html, style.css | Screen aur design |
| app.js | Buttons aur tabs ko jorta hai |
| orb.js | 3D animated orb |
| llm.js, llm-worker.js | AI model chalata hai |
| cpu.js | WebGPU ke baghair CPU par AI (wllama) |
| agents.js | Specialist agents aur Team mode |
| store.js | Long-term memory (phone mein) |
| files.js | PDF aur files parhta hai |
| research.js | Wikipedia, Stack Overflow, Hacker News, ECB forex |
| lib.js | Calculator, search, indicators, business hisab |
| sandbox.html | Code ko alag, mehfooz jagah chalata hai |
| sw.js, manifest.json, icons | Install aur offline support |
| test.mjs | Tests: `node --test test.mjs` |

## Kaise use karein

- Chat: `yaad rakho meri dukaan Lahore mein hai`, `task: supplier ko call`, `1500*12`
- Agent "Auto" rakhein, ya khud chunein. "Team" mein Planner, Specialist aur Reviewer bari bari kaam karte hain (slow hai).
- Sab agents ek hi model use karte hain; farq unki hidayat aur tools ka hai.

## Hadein (sach sach)

- WebGPU ke baghair CPU model chalta hai lekin dheere. Bohat kam RAM par load fail ho sakta hai.
- Android 9 par Chrome ko naye updates nahi milte; Chrome ko aakhri dastiyab version par update rakhein.
- Chhote models ghaltiyan karte hain, khaas kar Roman Urdu aur coding mein.
- Research poora web search nahi. Live stock price nahi. Forex ECB ka daily rate hai. Stocks aur gold ke liye CSV dein.
- Scanned PDF (OCR), images aur Word/Excel files support nahi.
- CPU par jawab ka pehla lafz aane mein kuch minute lag sakte hain. Screen par seconds chalte nazar aate hain. Tez jawab ke liye SmolLM2 135M (kam samajhdar).
- Voice input Chrome ki service use karta hai: open source ya offline nahi. Urdu awaaz phone par depend karti hai.
- Code chalane ke liye internet chahiye. Python pehli dafa kai MB download karta hai.
- App band ho to koi background kaam ya reminder nahi.
- Market aur business tools financial advice nahi. Koi real trading nahi.

## Privacy

- Memory, chat aur files sirf aap ke browser mein rehti hain, GitHub par nahi. Browser data clear karne se mit jayengi, is liye **Backup download** karte rahein.
- Aap ke `username.github.io` ki dusri sites bhi isi origin par hoti hain aur ye data parh sakti hain. Sirf apna bharose wala code wahan rakhein.
- Research ke sawal un websites ko jate hain.
- Libraries jsDelivr se aur models Hugging Face se aate hain.

## Local server (optional, advanced)

Termux mein llama.cpp ka `llama-server` chala kar Setup > Advanced mein `http://127.0.0.1:8080` dein. Chrome local network ki ijazat maang sakta hai. Ye rasta asli llama.cpp ke saath test nahi hua.

## Credits

wllama (MIT), WebLLM (Apache-2.0), PDF.js (Apache-2.0), Pyodide (MPL-2.0). Har AI model ki apni license hai (Qwen 0.5B aur SmolLM2: Apache-2.0, Llama: Llama Community License). HASSAN@ ka code: MIT.
