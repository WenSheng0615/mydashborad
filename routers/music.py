import os
import json
from fastapi import APIRouter, Form
from fastapi.responses import JSONResponse
import redis
import yt_dlp
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from googleapiclient.discovery import build

router = APIRouter(prefix="/api/music", tags=["music"])

# Redis 連線
r = redis.Redis(
    host='redis-11812.c326.us-east-1-3.ec2.cloud.redislabs.com',
    port=11812,
    decode_responses=True,
    username="default",
    password="peayWIVDRyeiuuVFDTeBE3T7Ia75H4wT",
    socket_timeout=5
)

# 路徑設定
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKEN_FILE = os.path.join(BASE_DIR, 'token.json')
FFMPEG_PATH = os.path.join(BASE_DIR, 'ffmpeg.exe')

# 檢查 FFmpeg
if os.path.exists(FFMPEG_PATH):
    print(f"✅ [Music] FFmpeg 準備就緒")
else:
    print(f"⚠️ [Music] 找不到 FFmpeg，串流將無法運作！")

def get_youtube_service():
    if not os.path.exists(TOKEN_FILE): return None
    try:
        creds = Credentials.from_authorized_user_file(TOKEN_FILE)
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
            with open(TOKEN_FILE, 'w') as token:
                token.write(creds.to_json())
        return build('youtube', 'v3', credentials=creds)
    except: return None

# ★★★ 修改這裡：強制抓取 m4a 格式 ★★★
@router.get("/stream")
async def get_audio_stream(video_id: str):
    print(f"🎵 [Stream] 正在解析: {video_id} ...")
    try:
        ydl_opts = {
            # 改成這樣：優先選 m4a，如果沒有才選最好的
            'format': 'bestaudio[ext=m4a]/best',
            'noplaylist': True,
            'quiet': False, # 開啟詳細日誌方便除錯
            'skip_download': True,
            'ffmpeg_location': FFMPEG_PATH,
            # 加入 User-Agent 偽裝，減少被擋機率
            'http_headers': {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
            }
        }
        
        url = f"https://www.youtube.com/watch?v={video_id}"
        
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            # 加入錯誤捕捉
            try:
                info = ydl.extract_info(url, download=False)
                print(f"✅ 解析成功: {info['title']}")
                return JSONResponse({
                    "url": info['url'], 
                    "title": info['title'], 
                    "thumbnail": info.get('thumbnail'),
                    "duration": info.get('duration')
                })
            except Exception as extract_error:
                print(f"❌ yt-dlp 提取失敗: {extract_error}")
                # 如果 m4a 失敗，嘗試最原始的設定
                ydl_opts['format'] = 'bestaudio/best'
                with yt_dlp.YoutubeDL(ydl_opts) as ydl2:
                    info = ydl2.extract_info(url, download=False)
                    return JSONResponse({
                        "url": info['url'], "title": info['title'], 
                        "thumbnail": info.get('thumbnail'), "duration": info.get('duration')
                    })

    except Exception as e:
        print(f"❌ 嚴重錯誤: {e}")
        return JSONResponse({"error": str(e)}, 500)

# 1. 搜尋影片 (含 Redis 快取)
@router.get("/search")
async def search_youtube(query: str):
    # 先查 Redis
    cache_key = f"yt:search:{query}"
    try:
        if r.exists(cache_key):
            print("🚀 讀取快取搜尋結果")
            return JSONResponse({"items": json.loads(r.get(cache_key))})
    except: pass

    try:
        service = get_youtube_service()
        if not service: return JSONResponse({"error": "未登入"}, 401)
        
        req = service.search().list(part="snippet", maxResults=20, q=query, type="video")
        res = req.execute()
        
        items = []
        for i in res.get('items', []):
            items.append({
                'id': i['id']['videoId'],
                'title': i['snippet']['title'],
                'thumbnail': i['snippet']['thumbnails']['medium']['url'],
                'channel': i['snippet']['channelTitle']
            })
        
        # 存入 Redis (24小時)
        try: r.set(cache_key, json.dumps(items), ex=86400)
        except: pass

        return JSONResponse({"items": items})
    except Exception as e: return JSONResponse({"error": str(e)}, 500)

# 2. 歌單同步
@router.get("/playlists")
async def get_my_playlists():
    try:
        service = get_youtube_service()
        if not service: return JSONResponse({"error": "未登入"}, 401)
        req = service.playlists().list(part="snippet,contentDetails", mine=True, maxResults=50)
        res = req.execute()
        playlists = [{'id': i['id'], 'title': i['snippet']['title'], 'thumbnail': i['snippet']['thumbnails']['medium']['url'], 'count': i['contentDetails']['itemCount']} for i in res.get('items', [])]
        return JSONResponse({"playlists": playlists})
    except Exception as e: return JSONResponse({"error": str(e)}, 500)

@router.get("/playlist/items")
async def get_playlist_items(playlist_id: str):
    try:
        service = get_youtube_service()
        req = service.playlistItems().list(part="snippet,id", playlistId=playlist_id, maxResults=50)
        res = req.execute()
        items = []
        for i in res.get('items', []):
            if 'videoOwnerChannelTitle' in i['snippet']:
                items.append({'id': i['snippet']['resourceId']['videoId'], 'itemId': i['id'], 'title': i['snippet']['title'], 'thumbnail': i['snippet']['thumbnails'].get('medium', {}).get('url', ''), 'channel': i['snippet']['videoOwnerChannelTitle']})
        return JSONResponse({"items": items})
    except Exception as e: return JSONResponse({"error": str(e)}, 500)

@router.post("/playlist/add_song")
async def add_song_to_playlist(playlist_id: str=Form(...), video_id: str=Form(...)):
    try:
        service = get_youtube_service()
        service.playlistItems().insert(part="snippet", body={"snippet": {"playlistId": playlist_id, "resourceId": {"kind": "youtube#video", "videoId": video_id}}}).execute()
        return {"status": "success"}
    except Exception as e: return JSONResponse({"error": str(e)}, 500)

@router.post("/playlist/remove_song")
async def remove_song_from_playlist(item_id: str=Form(...)):
    try:
        service = get_youtube_service()
        service.playlistItems().delete(id=item_id).execute()
        return {"status": "success"}
    except Exception as e: return JSONResponse({"error": str(e)}, 500)

# 其他
@router.get("/user")
async def get_user_info():
    try:
        from routers.auth import get_creds
        from googleapiclient.discovery import build
        creds = get_creds()
        if not creds: return JSONResponse({"error": "未登入"})
        service = build('oauth2', 'v2', credentials=creds)
        info = service.userinfo().get().execute()
        return JSONResponse(info)
    except: return JSONResponse({"error": "Failed"})

@router.get("/history")
async def get_history():
    try:
        data = r.lrange("user:music:history", 0, 49)
        return JSONResponse({"history": [json.loads(h) for h in data]})
    except: return JSONResponse({"history": []})

@router.post("/history/add")
async def add_history(id: str=Form(...), title: str=Form(...), channel: str=Form(...), thumbnail: str=Form(...)):
    try:
        item = json.dumps({"id": id, "title": title, "channel": channel, "thumbnail": thumbnail})
        r.lrem("user:music:history", 0, item)
        r.lpush("user:music:history", item)
        r.ltrim("user:music:history", 0, 49)
        return {"status": "success"}
    except: return {"status": "error"}