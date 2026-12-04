# ANIMEDEX

מאגר דמויות אנימה אינטראקטיבי. אתר סטטי: HTML, CSS ו-JavaScript בלבד.

## חשוב: מקור הנתונים

ה-API הציבורי של Jikan (`https://api.jikan.moe/v4`) [הופסק ב-1 באוקטובר 2026](https://github.com/jikan-me/jikan-rest/issues/613).
האתר מוגדר לעבוד מול **Tenrai** (`https://api.tenrai.org/v1`), שירות שמוצג כתואם למבנה של Jikan v4 ומוזכר בהודעת הסגירה.

**החיבור החי ל-Tenrai לא נבדק בזמן הבנייה** (לא הייתה גישה לשרת). אחרי ההעלאה:

1. פתחו את `characters.html` וחפשו `Naruto`.
2. אם מופיעה ההודעה "ה-API אינו זמין", פתחו F12, לשונית Console / Network, ובדקו את השגיאה (למשל CORS או 404).
3. להחלפת שרת: ערכו את `API_BASE` בראש `assets/js/app.js`. אפשר להפנות גם ל-Jikan באירוח עצמי (נדרש `https` והרשאת CORS).

כשה-API לא זמין, מוצגים נתונים שמורים (localStorage) או מאגר מקומי קטן של 12 דמויות, ללא תמונות.

## הגדרות (בראש `assets/js/app.js`)

| הגדרה | שימוש |
|---|---|
| `API_BASE` | כתובת שרת הנתונים |
| `DISCORD_URL` | קישור דיסקורד שאימתתם (`https://discord.gg/...`). ריק = הכפתור מעתיק את ה-ID |
| `DISCORD_USER_ID` | ה-ID המוצג |
| `PORTFOLIO_URL` | קישור לתיק העבודות. ריק = מוצג מקום שמור |

## מה להעלות ל-GitHub

את **תוכן** התיקייה `ANIMEDEX` (לא את קובץ ה-ZIP ולא תיקייה עוטפת):

```
index.html
characters.html
character.html
favorites.html
about.html
work.html
README.md
assets/css/style.css
assets/js/app.js
assets/js/home.js
assets/js/characters.js
assets/js/character.js
assets/js/favorites.js
assets/js/work.js
assets/images/logo.svg
```

`index.html` חייב להיות בשורש ה-Repository.

## העלאה ל-GitHub Pages

1. חלצו את ה-ZIP.
2. ב-GitHub צרו Repository ציבורי בשם `ANIMEDEX` תחת `shahafavitan1030`. אם הוא כבר קיים, מחקו ממנו קודם את הקבצים הישנים.
3. Add file → Upload files, גררו את כל הקבצים ואת התיקייה `assets`, ולחצו Commit changes.
4. Settings → Pages → Source: **Deploy from a branch** → Branch: `main`, תיקייה `/ (root)` → Save.
5. המתינו כמה דקות ופתחו: https://shahafavitan1030.github.io/ANIMEDEX/
6. אם מופיעה גרסה ישנה, רעננו עם Ctrl+F5.

## הפעלה ב-Visual Studio Code עם Live Server

1. File → Open Folder ובחרו את התיקייה `ANIMEDEX`.
2. בלשונית Extensions התקינו את **Live Server** (של Ritwick Dey).
3. קליק ימני על `index.html` → **Open with Live Server**.
4. האתר ייפתח בדרך כלל בכתובת `http://127.0.0.1:5500/index.html`.

לבדיקת תת-תיקייה כמו ב-GitHub Pages: פתחו את התיקייה שמעל `ANIMEDEX` וגלשו אל `/ANIMEDEX/`.

## קרדיט

Built by shahafavitan. אתר מעריצים לא רשמי; הזכויות על הדמויות והתמונות שייכות לבעליהן.
