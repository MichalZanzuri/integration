#!/usr/bin/env python3
"""
Telegram session authenticator.
Run this ONCE interactively to (re)create the anon.session file.
After it completes, restart bridge/server.js normally.

Usage:
    cd MCP-main\MCP-main
    py tg_auth.py
"""

import asyncio
import os
import sys
import io

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
sys.stderr = io.TextIOWrapper(sys.stderr.buffer, encoding='utf-8', errors='replace')

from dotenv import load_dotenv
from telethon import TelegramClient

load_dotenv()

BASE_PATH = os.path.dirname(os.path.abspath(__file__))
SESSION_PATH = os.path.join(BASE_PATH, "anon")

API_ID  = os.getenv("TELEGRAM_API_ID")
API_HASH = os.getenv("TELEGRAM_API_HASH")

if not API_ID or not API_HASH:
    print("ERROR: TELEGRAM_API_ID / TELEGRAM_API_HASH not found in .env")
    sys.exit(1)

async def main():
    print(f"Session file: {SESSION_PATH}.session")
    client = TelegramClient(SESSION_PATH, int(API_ID), API_HASH)

    # start() handles the full interactive auth flow (phone + OTP + 2FA if needed)
    await client.start()

    me = await client.get_me()
    name = getattr(me, 'first_name', '') or getattr(me, 'username', 'Unknown')
    print(f"\nLogged in as: {name}")
    print("Session saved to anon.session")
    print("\nYou can now restart the bridge:  node bridge/server.js")

    await client.disconnect()

asyncio.run(main())
