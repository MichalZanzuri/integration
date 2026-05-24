# backend/whatsapp_web.py
import asyncio
from typing import List, Dict, Optional
from playwright.async_api import async_playwright, Page, BrowserContext


class WhatsAppWebClient:
    def __init__(self) -> None:
        self._playwright = None
        self._context: Optional[BrowserContext] = None
        self._page: Optional[Page] = None
        self._lock = asyncio.Lock()
        self._available = True  # אם תיפול הפעלה, נסמן שוואטסאפ לא זמין

    async def start(self) -> None:
        """ניסיון להפעיל WhatsApp Web. אם נכשל – לא מפילים את השרת."""
        if self._page or not self._available:
            # כבר רץ או שסימנו שהוא לא זמין
            return

        try:
            self._playwright = await async_playwright().start()
            self._context = await self._playwright.chromium.launch_persistent_context(
                user_data_dir="whatsapp_profile",
                headless=False,   # שיהיה חלון לראות QR
            )
            self._page = await self._context.new_page()
            await self._page.goto("https://web.whatsapp.com")

            print("פותח WhatsApp Web... אם צריך – סרוק QR.")

            try:
                # ממתינים עד שרשימת הצ'אטים תופיע
                await self._page.wait_for_selector("div[aria-label='Chat list']", timeout=120_000)
                print("WhatsApp Web מוכן ✔")
            except Exception:
                print("לא נמצאה רשימת צ'אטים – ייתכן שההתחברות לא הושלמה.")

        except Exception as e:
            # כאן הייתה ה־NotImplementedError – במקום להפיל את השרת, רק מבטלים וואטסאפ
            print("שגיאה בהפעלת WhatsApp Web דרך Playwright. נשבית את התמיכה בוואטסאפ.")
            print("פרטים:", repr(e))
            self._available = False

            # ניקוי משאבים אם נפתח משהו
            if self._context:
                await self._context.close()
            if self._playwright:
                await self._playwright.stop()
            self._context = None
            self._page = None
            self._playwright = None

    async def stop(self) -> None:
        if self._context:
            await self._context.close()
        if self._playwright:
            await self._playwright.stop()
        self._context = None
        self._page = None
        self._playwright = None

    async def list_dialogs(self) -> List[Dict]:
        """
        מחזיר רשימת צ'אטים מ־WhatsApp Web.
        אם וואטסאפ לא זמין – נזרוק שגיאה ברורה, וה־API יחזיר הודעה מתאימה.
        """
        async with self._lock:
            if not self._available:
                raise RuntimeError("WhatsApp לא זמין בשרת הזה כרגע")

            if not self._page:
                raise RuntimeError("WhatsApp Web עדיין לא הופעל או לא מחובר")

            # וידוא שאנחנו במסך הראשי של הצ'אטים
            await self._page.goto("https://web.whatsapp.com", wait_until="networkidle")

            # מנסה למצוא את רשימת הצ'אטים
            chat_list = await self._page.query_selector("div[aria-label='Chat list']")
            if not chat_list:
                return []

            rows = await chat_list.query_selector_all("div[role='row']")
            dialogs: List[Dict] = []

            for row in rows:
                name_el = await row.query_selector("span[title]")
                if not name_el:
                    continue

                name = (await name_el.get_attribute("title")) or (await name_el.inner_text())
                unread_badge = await row.query_selector("span[aria-label*='unread']")

                dialogs.append(
                    {
                        "name": name,
                        "unread": bool(unread_badge),
                    }
                )

            return dialogs


# מופע גלובלי אחד שה־FastAPI משתמש בו
whatsapp_client = WhatsAppWebClient()
