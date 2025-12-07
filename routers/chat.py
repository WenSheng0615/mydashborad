from fastapi import APIRouter, WebSocket, WebSocketDisconnect, Form
from fastapi.responses import JSONResponse
import redis.asyncio as redis
import json
import datetime
import uuid
import socket
import requests
from bs4 import BeautifulSoup # 用來解析網頁

router = APIRouter(prefix="/api/chat", tags=["chat"])

redis_url = "redis://:peayWIVDRyeiuuVFDTeBE3T7Ia75H4wT@redis-11812.c326.us-east-1-3.ec2.cloud.redislabs.com:11812"
r = redis.Redis(
    host='redis-11812.c326.us-east-1-3.ec2.cloud.redislabs.com',
    port=11812,
    decode_responses=True,
    username="default",
    password="peayWIVDRyeiuuVFDTeBE3T7Ia75H4wT",
)


HISTORY_KEY = "chat:history"
CHANNEL_KEY = "chat:channel"

# ★ 爬蟲小幫手：抓取網頁標題與縮圖 ★
def fetch_meta_data(url):
    try:
        # 偽裝成瀏覽器
        headers = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'}
        response = requests.get(url, headers=headers, timeout=3) # 3秒超時
        if response.status_code != 200: return None
        
        soup = BeautifulSoup(response.text, 'html.parser')
        
        # 抓標題
        title = soup.title.string if soup.title else url
        if soup.find("meta", property="og:title"):
            title = soup.find("meta", property="og:title")["content"]
            
        # 抓描述
        description = ""
        if soup.find("meta", property="og:description"):
            description = soup.find("meta", property="og:description")["content"]
            
        # 抓圖片
        image = ""
        if soup.find("meta", property="og:image"):
            image = soup.find("meta", property="og:image")["content"]
            
        return {"title": title, "description": description, "image": image}
    except:
        return None

@router.get("/ip")
async def get_local_ip():
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
        s.close()
        return {"url": f"http://{ip}:8000"}
    except: return {"url": "http://127.0.0.1:8000"}

@router.get("/history")
async def get_chat_history():
    logs = await r.lrange(HISTORY_KEY, 0, 99)
    return JSONResponse({"messages": [json.loads(x) for x in logs][::-1]})

@router.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    pubsub = r.pubsub()
    await pubsub.subscribe(CHANNEL_KEY)
    try:
        while True:
            message = await pubsub.get_message(ignore_subscribe_messages=True, timeout=0.1)
            if message: await websocket.send_text(message['data'])
    except WebSocketDisconnect: await pubsub.unsubscribe(CHANNEL_KEY)

@router.post("/send")
async def send_message(content: str):
    msg_type = "text"
    content = content.strip()
    meta = None

    if content.startswith("http"):
        if any(content.lower().endswith(ext) for ext in ['.jpg', '.jpeg', '.png', '.gif', '.webp']):
            msg_type = "image"
        else:
            msg_type = "link"
            # ★ 如果是連結，嘗試抓取預覽資訊 ★
            meta = fetch_meta_data(content)

    msg_data = {
        "id": str(uuid.uuid4()),
        "content": content,
        "time": datetime.datetime.now().strftime("%H:%M"),
        "type": msg_type,
        "meta": meta # 存入預覽資料
    }
    
    msg_json = json.dumps(msg_data)
    await r.lpush(HISTORY_KEY, msg_json)
    await r.ltrim(HISTORY_KEY, 0, 99)
    await r.publish(CHANNEL_KEY, json.dumps({"type": "new_message", "data": msg_data}))
    return {"status": "success"}

@router.post("/delete")
async def delete_message(msg_id: str = Form(...)):
    all_msgs = await r.lrange(HISTORY_KEY, 0, -1)
    target = None
    for raw in all_msgs:
        if json.loads(raw)['id'] == msg_id: target = raw; break
    if target:
        await r.lrem(HISTORY_KEY, 1, target)
        await r.publish(CHANNEL_KEY, json.dumps({"type": "system", "action": "reload"}))
        return {"status": "success"}
    return {"status": "not_found"}

@router.post("/edit")
async def edit_message(msg_id: str = Form(...), new_content: str = Form(...)):
    all_msgs = await r.lrange(HISTORY_KEY, 0, -1)
    for i, raw in enumerate(all_msgs):
        msg = json.loads(raw)
        if msg['id'] == msg_id:
            msg['content'] = new_content
            # 更新邏輯同 send
            if new_content.startswith("http"):
                if any(new_content.lower().endswith(ext) for ext in ['.jpg', '.jpeg', '.png', '.gif']):
                    msg['type'] = "image"
                else:
                    msg['type'] = "link"
                    msg['meta'] = fetch_meta_data(new_content) # 編輯時也要重抓
            else:
                msg['type'] = "text"
                msg['meta'] = None
            
            await r.lset(HISTORY_KEY, i, json.dumps(msg))
            await r.publish(CHANNEL_KEY, json.dumps({"type": "system", "action": "reload"}))
            return {"status": "success"}
    return {"status": "not_found"}

@router.post("/clear")
async def clear_all_messages():
    await r.delete(HISTORY_KEY)
    await r.publish(CHANNEL_KEY, json.dumps({"type": "system", "action": "reload"}))
    return {"status": "success"}