from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
import redis.asyncio as redis # 使用非同步 Redis
import json
import datetime
import uuid

router = APIRouter(prefix="/api/chat", tags=["chat"])

# 這裡使用非同步連線，專門給 WebSocket 用
redis_url = "redis://:peayWIVDRyeiuuVFDTeBE3T7Ia75H4wT@redis-11812.c326.us-east-1-3.ec2.cloud.redislabs.com:11812"
r = redis.from_url(redis_url, decode_responses=True)

HISTORY_KEY = "chat:history"
CHANNEL_KEY = "chat:channel"

# 1. 取得歷史訊息 (HTTP GET)
@router.get("/history")
async def get_chat_history():
    # 讀取最近 50 則
    logs = await r.lrange(HISTORY_KEY, 0, 49)
    # Redis List 是最新的在左邊(0)，我們反轉一下讓舊的在上面
    return JSONResponse({"messages": [json.loads(x) for x in logs][::-1]})

# 2. WebSocket 連線端點
@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    
    # 建立一個 Redis PubSub 監聽器
    pubsub = r.pubsub()
    await pubsub.subscribe(CHANNEL_KEY)

    try:
        while True:
            # 等待 Redis 廣播 (設定 timeout 避免死鎖)
            message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=0.1)
            
            if message:
                # 1. 如果 Redis 有新廣播，推送到前端
                await websocket.send_text(message['data'])
            
            # 2. 檢查前端有沒有傳訊息過來 (非阻塞讀取)
            # 這裡用一個小技巧：FastAPI 沒有非阻塞 receive，
            # 為了簡化作業，我們讓前端「發送」走 HTTP POST，WebSocket 只負責「接收」。
            # 這樣架構最穩，不會互卡。
            
    except WebSocketDisconnect:
        await pubsub.unsubscribe(CHANNEL_KEY)
    except Exception as e:
        print(f"WS Error: {e}")

# 3. 發送訊息 (HTTP POST -> Redis Pub)
@router.post("/send")
async def send_message(content: str):
    msg_data = {
        "id": str(uuid.uuid4()),
        "content": content,
        "time": datetime.datetime.now().strftime("%H:%M"),
        "type": "text"
    }
    
    # 判斷是否為連結
    if content.startswith("http"):
        msg_data["type"] = "link"

    msg_json = json.dumps(msg_data)

    # A. 存入歷史紀錄 (List)
    await r.lpush(HISTORY_KEY, msg_json)
    await r.ltrim(HISTORY_KEY, 0, 99) # 只留100則

    # B. 廣播給所有連線的人 (Pub)
    await r.publish(CHANNEL_KEY, msg_json)

    return {"status": "sent"}