#!/usr/bin/env python3
"""
MCP Server - Telegram & Twitter Workspace
Stable Version - No Emojis in Logs (Prevents Windows Crash)
"""

import json
import asyncio
import os
import sys
import io
import re
import collections
from datetime import datetime, timedelta, timezone
from dotenv import load_dotenv
from telethon import TelegramClient, events
from telethon.tl.functions.contacts import SearchRequest
from telethon.tl.types import User, Chat, Channel
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs
import threading
import twitter_handler

# =========================================================
# 🛡️ הגנה מפני קריסות קידוד ב-Windows
# =========================================================
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

load_dotenv()

# ==========================================
# זיהוי נתיב EXE
# ==========================================
if getattr(sys, 'frozen', False):
    BASE_PATH = os.path.dirname(sys.executable)
else:
    BASE_PATH = os.path.dirname(os.path.abspath(__file__))

SESSION_PATH = os.path.join(BASE_PATH, "anon")
CONFIG_FILE = os.path.join(BASE_PATH, "channels.json")

print(f"[Init] Base Path: {BASE_PATH}")

API_ID = os.getenv("TELEGRAM_API_ID")
API_HASH = os.getenv("TELEGRAM_API_HASH")

client = None
loop = None
RECENT_MESSAGES = [] 
LOCK = threading.Lock()

DEFAULT_CONFIG = {
    "ynetalerts": {"name": "Ynet", "active": True},
    "N12_news": {"name": "N12", "active": True},
    "amitsegal": {"name": "עמית סגל", "active": True},
    "abuhasan": {"name": "אבו עלי", "active": True},
    "cumta_alerts": {"name": "כומתה", "active": True},
    "qnewsil": {"name": "חדשות ישראל", "active": True},
    "idfonline": {"name": "צה״ל", "active": True}
}

STOP_WORDS = {
    'את', 'של', 'על', 'עם', 'זה', 'גם', 'כי', 'הוא', 'היא', 'אבל', 'או', 'לא', 'כן', 'מה', 
    'מי', 'אני', 'אתה', 'אנחנו', 'הם', 'רק', 'אם', 'אז', 'כבר', 'עוד', 'בין', 'לי', 'לו',
    'היה', 'היו', 'יש', 'אין', 'כל', 'כמו', 'עד', 'בגלל', 'לאחר', 'לפני', 'סופית', 'דיווח',
    'ראשוני', 'פרטים', 'נוספים', 'מיד', 'תמונת', 'מצב',
    'the', 'and', 'is', 'in', 'to', 'of', 'it', 'for', 'on', 'with', 'as', 'at', 'this'
}

def log(msg):
    try:
        print(f"[MCP Server] {msg}", flush=True)
    except Exception:
        pass 

def sanitize_filename(name):
    clean = re.sub(r'[<>:"/\\|?*]', '', str(name)).strip().replace(' ', '_')
    return clean[:20]

def make_aware(dt):
    if dt.tzinfo is None: return dt.replace(tzinfo=timezone.utc)
    return dt

def load_channels():
    if not os.path.exists(CONFIG_FILE):
        save_channels(DEFAULT_CONFIG)
        return DEFAULT_CONFIG
    try:
        with open(CONFIG_FILE, 'r', encoding='utf-8') as f:
            return json.load(f)
    except:
        return DEFAULT_CONFIG

def save_channels(data):
    with open(CONFIG_FILE, 'w', encoding='utf-8') as f:
        json.dump(data, f, indent=2, ensure_ascii=False)

# --- Analysis Logic ---
def analyze_live_events():
    global RECENT_MESSAGES
    now = datetime.now(timezone.utc)
    cleanup_cutoff = now - timedelta(hours=3) 
    
    with LOCK:
        active_msgs = [m for m in RECENT_MESSAGES if make_aware(m['time']) > cleanup_cutoff]
        RECENT_MESSAGES[:] = active_msgs 
        sorted_msgs = sorted(RECENT_MESSAGES, key=lambda x: x['time'], reverse=True)
        latest_feed = []
        
        for m in sorted_msgs[:150]:
            try: t_str = make_aware(m['time']).astimezone().strftime('%H:%M:%S')
            except: t_str = "Unknown"
            source_name = m.get('chat_name', 'Unknown')
            source_type = m.get('source_type', 'telegram')
            is_twitter = source_type == 'twitter'
            is_whatsapp = source_type == 'whatsapp'
            link = m.get('link')
            text = m['text']
            if is_twitter:
                if '🔗' in text: text = text.split('🔗')[0].strip()
                if not source_name.startswith("X:"): source_name = f"X: {source_name}"
            elif is_whatsapp:
                if not source_name.startswith("WA:"): source_name = f"WA: {source_name}"

            feed_type = "twitter" if is_twitter else ("whatsapp" if is_whatsapp else "telegram")
            latest_feed.append({
                "source": source_name,
                "source_id": m['chat_id'],
                "text": text,
                "time": t_str,
                "type": feed_type,
                "link": link
            })

        trend_cutoff = now - timedelta(hours=2)
        trend_msgs = [m for m in RECENT_MESSAGES if make_aware(m['time']) > trend_cutoff]
        keyword_to_msg_indices = collections.defaultdict(set)
        chat_names_map = {}

        for idx, msg in enumerate(trend_msgs):
            chat_names_map[msg['chat_id']] = msg.get('chat_name', 'Unknown')
            clean_txt = msg['text'].split('🔗')[0]
            text = re.sub(r'[^\w\s\u0590-\u05FF]', '', clean_txt.lower())
            words = set(text.split())
            for word in words:
                if len(word) > 2 and word not in STOP_WORDS:
                    keyword_to_msg_indices[word].add(idx)

        candidates = []
        for word, indices in keyword_to_msg_indices.items():
            chats = {trend_msgs[i]['chat_id'] for i in indices}
            if len(chats) >= 1: 
                candidates.append({"word": word, "indices": indices, "chats": chats, "count": len(chats)})
        
        candidates.sort(key=lambda x: x['count'], reverse=True)
        merged_events = []
        for cand in candidates:
            best_cluster = None
            best_overlap = 0
            for event in merged_events:
                intersection = len(cand['indices'] & event['indices'])
                if intersection > 0:
                    min_len = min(len(cand['indices']), len(event['indices']))
                    if intersection / min_len > 0.5: 
                        if intersection > best_overlap:
                            best_overlap = intersection
                            best_cluster = event
            if best_cluster:
                best_cluster['keywords'].append(cand['word'])
                best_cluster['indices'].update(cand['indices'])
                best_cluster['chats'].update(cand['chats'])
            else:
                merged_events.append({"keywords": [cand['word']], "indices": cand['indices'], "chats": cand['chats']})
        
        final_events = []
        for evt in merged_events:
            unique_keywords = list(set(evt['keywords']))
            title = ", ".join(unique_keywords[:3])
            sample_msgs = []
            sorted_indices = sorted(list(evt['indices']), reverse=True)[:3]
            for idx in sorted_indices:
                m = trend_msgs[idx]
                t_str = make_aware(m['time']).astimezone().strftime('%H:%M')
                clean_txt = m['text'].split('🔗')[0][:100]
                sample_msgs.append({
                    "source": m.get('chat_name', 'Unknown'),
                    "source_id": m['chat_id'],
                    "text": clean_txt + "...",
                    "time": t_str
                })
            final_events.append({
                "keyword": title,
                "source_count": len(evt['chats']),
                "sources": [{"name": chat_names_map.get(cid, 'Unknown'), "id": cid} for cid in list(evt['chats'])[:5]],
                "samples": sample_msgs,
                "score": len(evt['chats']) * 10 + len(sample_msgs)
            })
        
        final_events.sort(key=lambda x: x['score'], reverse=True)
        channels_config = load_channels()
        active_channels = [k for k, v in channels_config.items() if v['active']]
        
        return {
            "status": "active" if final_events else "quiet",
            "message_volume": len(latest_feed),
            "events": final_events[:10],
            "latest_feed": latest_feed,
            "monitored_channels": active_channels
        }

async def poll_public_channels():
    log("Starting polling for ACTIVE public channels...") # Removed emoji
    while True:
        try:
            channels_config = load_channels()
            active_usernames = [k for k, v in channels_config.items() if v['active']]
            for username in active_usernames:
                try:
                    entity = await client.get_entity(username)
                    if channels_config[username].get('name') == username and hasattr(entity, 'title'):
                         channels_config[username]['name'] = entity.title
                         save_channels(channels_config)
                    chat_name = channels_config[username].get('name', username)
                    async for msg in client.iter_messages(entity, limit=3):
                        if not msg.date or not msg.message: continue
                        msg_date = make_aware(msg.date)
                        is_new = True
                        with LOCK:
                            for existing in RECENT_MESSAGES:
                                if existing['chat_id'] == entity.id and existing['text'] == msg.message:
                                    is_new = False
                                    break
                        if is_new:
                            with LOCK:
                                RECENT_MESSAGES.append({
                                    "time": msg_date, 
                                    "chat_id": entity.id, 
                                    "chat_name": chat_name, 
                                    "text": msg.message,
                                    "source_type": "telegram"
                                })
                except: pass
                await asyncio.sleep(1)
        except Exception as e: log(f"Polling Error: {e}")
        await asyncio.sleep(15)

async def preload_history():
    log("Pre-loading history...") # Removed emoji
    cutoff = datetime.now(timezone.utc) - timedelta(hours=2)
    count = 0
    try:
        async for dialog in client.iter_dialogs(limit=30):
            async for msg in client.iter_messages(dialog.id, limit=10):
                if not msg.date or not msg.message: continue
                if make_aware(msg.date) < cutoff: break
                with LOCK:
                    RECENT_MESSAGES.append({
                        "time": make_aware(msg.date), 
                        "chat_id": dialog.id, 
                        "chat_name": dialog.name, 
                        "text": msg.message,
                        "source_type": "telegram"
                    })
                count += 1
        channels_config = load_channels()
        active_usernames = [k for k, v in channels_config.items() if v['active']]
        for username in active_usernames:
            try:
                entity = await client.get_entity(username)
                chat_name = channels_config[username].get('name', username)
                async for msg in client.iter_messages(entity, limit=10):
                    if not msg.date or not msg.message: continue
                    if make_aware(msg.date) < cutoff: break
                    with LOCK:
                        RECENT_MESSAGES.append({
                            "time": make_aware(msg.date), 
                            "chat_id": entity.id, 
                            "chat_name": chat_name, 
                            "text": msg.message,
                            "source_type": "telegram"
                        })
                    count += 1
            except: pass
        log(f"Pre-load complete: {count} messages.") # Removed emoji
    except Exception as e: log(f"Error during pre-load: {e}")

class MCPHandler(BaseHTTPRequestHandler):
    def log_message(self, format, *args): pass
    def send_json(self, data, status=200):
        response = json.dumps(data, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Content-Length', len(response))
        self.end_headers()
        self.wfile.write(response)
    def do_OPTIONS(self):
        self.send_response(200)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()
    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        query = parse_qs(parsed.query)
        try:
            if path == '/health':
                self.send_json({
                    "status": "ok",
                    "connected": client.is_connected() if client else False,
                    "tg_authorized": client is not None
                })
            elif path == '/api/analysis/live':
                result = analyze_live_events()
                self.send_json({"ok": True, "data": result})
            elif path == '/api/channels/list':
                config = load_channels()
                channels_list = [{"username": k, "name": v["name"], "active": v["active"]} for k, v in config.items()]
                self.send_json({"ok": True, "channels": channels_list})
            elif path == '/api/dialogs':
                if not client: self.send_json({"ok": False, "error": "Telegram not authorized", "dialogs": [], "count": 0}); return
                future = asyncio.run_coroutine_threadsafe(tool_list_dialogs({}), loop)
                result = future.result(timeout=30)
                self.send_json({"ok": True, **result})
            elif path.startswith('/api/messages/'):
                if not client: self.send_json({"ok": False, "error": "Telegram not authorized", "messages": [], "count": 0}); return
                chat_id = path.split('/api/messages/')[1]
                future = asyncio.run_coroutine_threadsafe(tool_get_messages({"chat_id": chat_id}), loop)
                result = future.result(timeout=30)
                self.send_json({"ok": True, **result})
            elif path == '/api/search':
                if not client: self.send_json({"ok": False, "error": "Telegram not authorized", "messages": [], "count": 0}); return
                q = query.get('q', [''])[0]
                future = asyncio.run_coroutine_threadsafe(tool_search_messages({"query": q}), loop)
                result = future.result(timeout=30)
                self.send_json({"ok": True, **result})
            elif path == '/api/search-public':
                if not client: self.send_json({"ok": False, "error": "Telegram not authorized", "results": [], "count": 0}); return
                q = query.get('q', [''])[0]
                future = asyncio.run_coroutine_threadsafe(tool_search_public({"query": q}), loop)
                result = future.result(timeout=30)
                self.send_json({"ok": True, **result})
            elif path == '/api/public-messages':
                if not client: self.send_json({"ok": False, "error": "Telegram not authorized", "messages": [], "count": 0}); return
                username = query.get('username', [''])[0]
                future = asyncio.run_coroutine_threadsafe(tool_get_public_messages({"username": username}), loop)
                result = future.result(timeout=30)
                self.send_json({"ok": True, **result})
            elif path == '/api/export':
                if not client: self.send_json({"ok": False, "error": "Telegram not authorized"}); return
                chat_id = query.get('chat_id', [''])[0]
                username = query.get('username', [''])[0]
                limit = int(query.get('limit', ['500'])[0])
                date_from = query.get('date_from', [''])[0]
                date_to = query.get('date_to', [''])[0]
                chat_obj = {"name": "Chat"}
                if chat_id: chat_obj["chat_id"] = chat_id
                if username: chat_obj["username"] = username
                future = asyncio.run_coroutine_threadsafe(
                    tool_export_multiple({"chats": [chat_obj], "limit": limit, "date_from": date_from, "date_to": date_to}), loop
                )
                result = future.result(timeout=60)
                self.send_json({"ok": True, **result})
            else: self.send_json({"error": "Not found"}, 404)
        except Exception as e: self.send_json({"ok": False, "error": str(e)}, 500)
    def do_POST(self):
        length = int(self.headers.get('Content-Length', 0))
        body = self.rfile.read(length).decode('utf-8')
        data = json.loads(body) if body else {}
        try:
            if self.path.startswith('/api/messages/'):
                if not client: self.send_json({"ok": False, "error": "Telegram not authorized"}); return
                chat_id = self.path.split('/api/messages/')[1]
                future = asyncio.run_coroutine_threadsafe(tool_send_message({"chat_id": chat_id, "text": data.get('text', '')}), loop)
                result = future.result(timeout=30)
                self.send_json({"ok": True, **result})
            elif self.path == '/api/export-multiple':
                if not client: self.send_json({"ok": False, "error": "Telegram not authorized"}); return
                future = asyncio.run_coroutine_threadsafe(tool_export_multiple(data), loop)
                result = future.result(timeout=120)
                self.send_json({"ok": True, **result})
            elif self.path == '/api/channels/toggle':
                username = data.get('username')
                active = data.get('active')
                config = load_channels()
                if username in config:
                    config[username]['active'] = active
                    save_channels(config)
                    self.send_json({"ok": True})
                else: self.send_json({"error": "Channel not found"}, 404)
            elif self.path == '/api/channels/add':
                username = data.get('username', '').lstrip('@').replace('https://t.me/', '')
                if username:
                    config = load_channels()
                    config[username] = {"name": username, "active": True}
                    save_channels(config)
                    self.send_json({"ok": True})
                else: self.send_json({"error": "Invalid username"}, 400)
            elif self.path == '/api/channels/remove':
                username = data.get('username')
                config = load_channels()
                if username in config:
                    del config[username]
                    save_channels(config)
                    self.send_json({"ok": True})
                else: self.send_json({"error": "Channel not found"}, 404)
            elif self.path == '/api/channels/update_bulk':
                new_list = data.get('channels', [])
                new_config = {}
                for ch in new_list:
                    new_config[ch['username']] = {
                        "name": ch.get('name', ch['username']),
                        "active": ch.get('active', True)
                    }
                save_channels(new_config)
                self.send_json({"ok": True})
            elif self.path == '/api/wa/ingest':
                chat_id = data.get('chat_id', 'wa_unknown')
                chat_name = data.get('chat_name', 'WhatsApp')
                text = data.get('text', '').strip()
                if text:
                    with LOCK:
                        RECENT_MESSAGES.append({
                            "time": datetime.now(timezone.utc),
                            "chat_id": str(chat_id),
                            "chat_name": chat_name,
                            "text": text,
                            "source_type": "whatsapp"
                        })
                        if len(RECENT_MESSAGES) > 10000: RECENT_MESSAGES.pop(0)
                    log(f"[Agent1/WA] '{chat_name}': {text[:60]}")
                self.send_json({"ok": True})
            elif self.path == '/api/mcp/call': pass
            else: self.send_json({"error": "Not found"}, 404)
        except Exception as e: self.send_json({"ok": False, "error": str(e)}, 500)

async def connect_telegram():
    global client
    client = TelegramClient(SESSION_PATH, int(API_ID), API_HASH)

    # connect() never prompts for credentials — safe when stdin is closed (child process)
    await client.connect()

    if not await client.is_user_authorized():
        log("Telegram: session not authorized.")
        log("  To fix: run  py mcp_server.py  interactively, enter your phone + OTP, then restart.")
        await client.disconnect()
        client = None
        return

    @client.on(events.NewMessage())
    async def handler(event):
        try:
            chat = await event.get_chat()
            chat_name = chat.title if hasattr(chat, 'title') else "Unknown"
            chat_id = chat.id
            text = event.message.message or ""
            if text:
                with LOCK:
                    RECENT_MESSAGES.append({
                        "time": datetime.now(timezone.utc),
                        "chat_id": chat_id,
                        "chat_name": chat_name,
                        "text": text,
                        "source_type": "telegram"
                    })
                    if len(RECENT_MESSAGES) > 10000: RECENT_MESSAGES.pop(0)
        except Exception as e: log(f"Error in listener: {e}")

    me = await client.get_me()
    name = getattr(me, 'first_name', '') or getattr(me, 'username', 'Unknown')
    log(f"Connected to Telegram as {name} — listening for messages")
    loop.create_task(preload_history())
    loop.create_task(poll_public_channels())

async def tool_list_dialogs(args):
    limit = args.get("limit", 50)
    dialogs = []
    async for dialog in client.iter_dialogs(limit=limit):
        dtype = "channel" if dialog.is_channel else "group" if dialog.is_group else "private"
        
        # === התיקון: שליפת כמות העוקבים גם כאן ===
        p_count = 0
        try:
            # מנסים לשלוף את המידע מהישות (Entity)
            if hasattr(dialog.entity, 'participants_count'):
                p_count = dialog.entity.participants_count
        except:
            pass
        # ========================================

        dialogs.append({
            "id": dialog.id, 
            "name": dialog.name, 
            "type": dtype, 
            "unread_count": dialog.unread_count,
            "participants_count": p_count  # הוספנו את השדה הזה
        })
    return {"dialogs": dialogs, "count": len(dialogs)}
    
async def tool_get_messages(args):
    chat_id = args.get("chat_id")
    limit = args.get("limit", 50)
    entity = await client.get_entity(int(chat_id) if str(chat_id).lstrip("-").isdigit() else chat_id)
    messages = []
    async for msg in client.iter_messages(entity, limit=limit):
        sender = ""
        if msg.sender:
            if hasattr(msg.sender, 'first_name'): sender = f"{msg.sender.first_name or ''} {msg.sender.last_name or ''}".strip()
            elif hasattr(msg.sender, 'title'): sender = msg.sender.title
        messages.append({"id": msg.id, "date": msg.date.isoformat() if msg.date else None, "sender": sender, "text": msg.message or ""})
    messages.reverse()
    return {"messages": messages, "count": len(messages)}

async def tool_send_message(args):
    chat_id = args.get("chat_id")
    text = args.get("text")
    entity = await client.get_entity(int(chat_id) if str(chat_id).lstrip("-").isdigit() else chat_id)
    msg = await client.send_message(entity, text)
    return {"success": True, "message_id": msg.id}

async def tool_search_messages(args):
    query = args.get("query")
    chat_id = args.get("chat_id")
    limit = args.get("limit", 20)
    entity = None
    if chat_id: entity = await client.get_entity(int(chat_id) if str(chat_id).lstrip("-").isdigit() else chat_id)
    messages = []
    async for msg in client.iter_messages(entity, search=query, limit=limit):
        messages.append({"id": msg.id, "date": msg.date.isoformat() if msg.date else None, "chat_id": msg.chat_id, "text": msg.message or ""})
    return {"messages": messages, "count": len(messages)}

async def tool_search_public(args):
    query = args.get("query", "")
    limit = args.get("limit", 20)
    
    # ביצוע החיפוש מול טלגרם
    result = await client(SearchRequest(q=query, limit=limit))
    results = []

    # מעבר על משתמשים פרטיים (פחות רלוונטי לעוקבים)
    for user in result.users:
        if isinstance(user, User): 
            results.append({
                "id": user.id, 
                "type": "user", 
                "name": f"{user.first_name or ''} {user.last_name or ''}".strip(), 
                "username": user.username,
                "participants_count": 0 # למשתמשים אין עוקבים ציבוריים
            })

    # מעבר על ערוצים וקבוצות (כאן התיקון!)
    for chat in result.chats:
        # שליפת כמות העוקבים (אם קיימת)
        p_count = getattr(chat, 'participants_count', 0)

        if isinstance(chat, Channel): 
            results.append({
                "id": chat.id, 
                "type": "channel" if chat.broadcast else "group", 
                "name": chat.title, 
                "username": chat.username,
                "participants_count": p_count # <--- הוספנו את זה!
            })
        elif isinstance(chat, Chat): 
            results.append({
                "id": chat.id, 
                "type": "group", 
                "name": chat.title, 
                "username": None,
                "participants_count": p_count
            })
            
    return {"results": results, "count": len(results)}

async def tool_get_public_messages(args):
    username = args.get("username", "").lstrip("@")
    limit = args.get("limit", 50)
    if username.startswith("https://t.me/"): username = username.replace("https://t.me/", "")
    entity = await client.get_entity(username)
    messages = []
    async for msg in client.iter_messages(entity, limit=limit):
        sender = ""
        if msg.sender:
            if hasattr(msg.sender, 'first_name'): sender = f"{msg.sender.first_name or ''} {msg.sender.last_name or ''}".strip()
            elif hasattr(msg.sender, 'title'): sender = msg.sender.title
        messages.append({"id": msg.id, "date": msg.date.isoformat() if msg.date else None, "sender": sender, "text": msg.message or ""})
    messages.reverse()
    chat_name = entity.title if hasattr(entity, 'title') else username
    return {"messages": messages, "count": len(messages), "chat_name": chat_name}

async def tool_export_multiple(args):
    chats = args.get("chats", [])
    limit = args.get("limit", 200)
    date_from = args.get("date_from")
    date_to = args.get("date_to")
    offset_date = None
    min_date = None
    if date_to: offset_date = datetime.strptime(date_to, "%Y-%m-%d") + timedelta(days=1)
    if date_from: min_date = datetime.strptime(date_from, "%Y-%m-%d")
    all_lines = []
    export_header = f"Date: {datetime.now().strftime('%Y-%m-%d %H:%M')}"
    if date_from or date_to: export_header += f" | Range: {date_from or 'Start'} to {date_to or 'Now'}"
    all_lines.append("=" * 60); all_lines.append(export_header); all_lines.append("=" * 60); all_lines.append("")
    total_messages = 0
    resolved_names = []
    for chat_info in chats:
        chat_id = chat_info.get("chat_id")
        username = chat_info.get("username")
        chat_name_hint = chat_info.get("name", "Unknown")
        try:
            if username:
                username = username.lstrip("@")
                if username.startswith("https://t.me/"): username = username.replace("https://t.me/", "")
                entity = await client.get_entity(username)
            elif chat_id: entity = await client.get_entity(int(chat_id) if str(chat_id).lstrip("-").isdigit() else chat_id)
            else: continue
            actual_name = entity.title if hasattr(entity, 'title') else (entity.username or chat_name_hint)
            if not actual_name: actual_name = f"Chat_{entity.id}"
            resolved_names.append(actual_name)
            all_lines.append(""); all_lines.append("=" * 60)
            all_lines.append(f"  📌 {actual_name}"); all_lines.append("=" * 60); all_lines.append("")
            messages = []
            async for msg in client.iter_messages(entity, limit=limit, offset_date=offset_date):
                if min_date and msg.date:
                    if msg.date.replace(tzinfo=None) < min_date: break
                sender = ""
                if msg.sender:
                    if hasattr(msg.sender, 'first_name'): sender = f"{msg.sender.first_name or ''} {msg.sender.last_name or ''}".strip()
                    elif hasattr(msg.sender, 'title'): sender = msg.sender.title
                date = msg.date.strftime('%Y-%m-%d %H:%M') if msg.date else ""
                text = msg.message or "[No text]"
                messages.append(f"[{date}] {sender}: {text}")
            messages.reverse()
            all_lines.extend(messages)
            total_messages += len(messages)
        except Exception as e:
            log(f"Error exporting {chat_name_hint}: {e}")
            all_lines.append(f"[ERROR loading {chat_name_hint}: {str(e)}]")
    if not resolved_names: names_str = "Export"
    elif len(resolved_names) == 1: names_str = sanitize_filename(resolved_names[0])
    elif len(resolved_names) <= 3: names_str = "_".join([sanitize_filename(n) for n in resolved_names])
    else:
        first_two = [sanitize_filename(n) for n in resolved_names[:2]]
        names_str = f"{'_'.join(first_two)}_and_{len(resolved_names)-2}_others"
    date_suffix = ""
    if date_from: date_suffix += f"_from_{date_from}"
    if date_to: date_suffix += f"_to_{date_to}"
    if not date_suffix: date_suffix = f"_{datetime.now().strftime('%Y%m%d')}"
    return {"content": "\n".join(all_lines), "filename": f"{names_str}{date_suffix}.txt", "chat_count": len(chats), "message_count": total_messages}

def run_http():
    server = HTTPServer(('127.0.0.1', 3002), MCPHandler)
    log("MCP HTTP Server running on http://127.0.0.1:3002")
    server.serve_forever()

async def try_connect_telegram():
    try:
        await connect_telegram()
    except Exception as e:
        log(f"Telegram connection failed (running without it): {e}")

def main():
    global loop
    log("Starting MCP Server...")
    loop = asyncio.new_event_loop()
    asyncio.set_event_loop(loop)
    http_thread = threading.Thread(target=run_http, daemon=True)
    http_thread.start()
    if API_ID and API_HASH:
        loop.run_until_complete(try_connect_telegram())
    else:
        log("No Telegram credentials - running without Telegram")
    loop.create_task(twitter_handler.start_twitter_polling(RECENT_MESSAGES, LOCK))
    log("MCP Server ready!")
    try:
        loop.run_forever()
    except KeyboardInterrupt:
        pass

if __name__ == "__main__":
    main()