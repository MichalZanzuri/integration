import asyncio
import requests
import json
from datetime import datetime, timezone

# --- הגדרות API ---
RAPIDAPI_KEY = "96c6526bb5msh30dddd7cd3fb1c2p162bdejsn837cfaf14169" 
RAPIDAPI_HOST = "twitter-api45.p.rapidapi.com"
SEARCH_URL = "https://twitter-api45.p.rapidapi.com/search.php"

# מילות מפתח
KEYWORDS = ['ישראל', 'אזעקה', 'חירום'] 

async def start_twitter_polling(shared_list, shared_lock):
    print("[Twitter] 🚀 Service started (Interval: 10 mins)", flush=True)
    
    headers = {
        "X-RapidAPI-Key": RAPIDAPI_KEY,
        "X-RapidAPI-Host": RAPIDAPI_HOST
    }

    while True:
        try:
            for term in KEYWORDS:
                print(f"[Twitter] Searching: {term}...", flush=True)
                
                querystring = {"query": term} 
                
                response = await asyncio.to_thread(requests.get, SEARCH_URL, headers=headers, params=querystring)
                
                if response.status_code == 200:
                    data = response.json()
                    results = data.get('timeline', []) 
                    
                    for tweet in results:
                        text = tweet.get('text', '')
                        if not text: continue
                        
                        user_info = tweet.get('user_info', {})
                        user = user_info.get('screen_name') or user_info.get('name') or 'Unknown'
                        tweet_id = tweet.get('tweet_id')
                        # יצירת הקישור
                        link = f"https://twitter.com/{user}/status/{tweet_id}"
                        
                        # בדיקה אם קיים
                        is_new = True
                        with shared_lock:
                            for existing in shared_list:
                                if existing['text'].startswith(text[:50]):
                                    is_new = False
                                    break
                        
                        if is_new:
                            with shared_lock:
                                shared_list.append({
                                    "time": datetime.now(timezone.utc),
                                    "chat_id": f"tw_{tweet_id}",
                                    "chat_name": f"X: {user}",
                                    "text": text,      # טקסט נקי
                                    "link": link,      # קישור בנפרד (בשביל הלחיצה)
                                    "source_type": "twitter"
                                })
                                if len(shared_list) > 10000:
                                    shared_list.pop(0)
                            print(f"[Twitter] New: {text[:20]}...", flush=True)
                
                elif response.status_code == 429:
                    print("[Twitter] ⚠️ Quota Limit! Sleeping 1 hour.", flush=True)
                    await asyncio.sleep(3600)
                else:
                    print(f"[Twitter] API Error {response.status_code}", flush=True)

                await asyncio.sleep(2) 

        except Exception as e:
            print(f"[Twitter Error] {e}", flush=True)
        
        print("[Twitter] Waiting 20 minutes...", flush=True)
        await asyncio.sleep(1200)