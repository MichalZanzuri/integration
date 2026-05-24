# זהו קובץ השירות שרץ בשרת (Backend)
# הוא מעדכן את הרשימה שה-JavaScript קורא ממנה
async def start_waze_polling(shared_list, shared_lock):
    print("[Waze] 🚀 Service started", flush=True)
    while True:
        for dest in DESTINATIONS:
            # יצירת אובייקט מידע עבור כל יעד
            chat_id = f"wz_{dest['lat']}_{dest['lon']}"
            # הזרקת הנתונים לתוך ה-Shared List של המערכת
            # המערכת תזהה source_type: waze ותציג את זה במסך הנכון