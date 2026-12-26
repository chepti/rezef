<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## פריסה (אחרי כל שינוי קוד)

הריפו ציבורי: לא לכתוב כאן כתובות IP, שמות משתמש או סודות.

לפני עריכה ולפני פריסה: `git pull --ff-only`, כי שיחות אחרות עובדות על אותו ריפו. שיחה אחת עורכת את הקוד בכל רגע.

מריצים מ-PowerShell (לא מ-Git Bash), מהמחשב שבו מוגדר ה-alias `dream-vps` בקובץ ה-SSH. בלי sudo ובלי סיסמה:

```powershell
git push origin main
git archive HEAD -o .deploy.tar
scp .deploy.tar dream-vps:/opt/rezef/
ssh dream-vps "cd /opt/rezef && tar -xf .deploy.tar && rm .deploy.tar && docker compose up -d --build"
Remove-Item .deploy.tar
```

- אם SSH נכשל, לא לנסות שוב ושוב (חסימת IP זמנית אפשרית).
- `tar -x` לא מוחק קבצים: קובץ שנמחק בגיט צריך למחוק ידנית ב-`/opt/rezef` לפני הבנייה.
- מיגרציות רצות לבד בעליית הקונטיינר (`AUTO_MIGRATE=1`). ליצור אותן עם `npx drizzle-kit generate`.
- 502 בשניות הראשונות אחרי העלייה תקין. לוודא ש-https://rezef.openstuff.co.il עונה 200.
