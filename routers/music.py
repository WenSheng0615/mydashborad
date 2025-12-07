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

r = redis.Redis(
    host='redis-11812.c326.us-east-1-3.ec2.cloud.redislabs.com',
    port=11812,
    decode_responses=True,
    username="default",
    password="peayWIVDRyeiuuVFDTeBE3T7Ia75H4wT",
    socket_timeout=5
)

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKEN_FILE = os.path.join(BASE_DIR, 'token.json')
FFMPEG_PATH = os.path.join(BASE_DIR, 'ffmpeg.exe')

def get_youtube_service():
    if not os.path.exists(TOKEN_FILE): return None
    try:
        creds = Credentials.from_authorized_user_file(TOKEN_FILE)
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
            with open(TOKEN_FILE, 'w') as token: token.write(creds.to_json())
        return build('youtube', 'v3', credentials=creds)
    except: return None

# --- 歌單管理 API (真實同步) ---

@router.post("/playlist/create")
async def create_playlist(title: str = Form(...), description: str = Form("")):
    try:
        service = get_youtube_service()
        if not service: return JSONResponse({"error": "未登入"}, 401)
        
        # 呼叫 YouTube API 建立歌單
        request = service.playlists().insert(
            part="snippet,status",
            body={
                "snippet": {
                    "title": title,
                    "description": description or "Created via FocusFlow OS"
                },
                "status": {
                    "privacyStatus": "private" # 預設建立為私人歌單
                }
            }
        )
        response = request.execute()
        return {"status": "success", "id": response['id'], "title": response['snippet']['title']}
        
    except Exception as e:
        print(f"Create Playlist Error: {e}")
        return JSONResponse({"error": str(e)}, 500)

@router.post("/playlist/delete")
async def delete_playlist(id: str = Form(...)):
    try:
        service = get_youtube_service()
        if not service: return JSONResponse({"error": "未登入"}, 401)
        
        # 呼叫 YouTube API 刪除歌單
        service.playlists().delete(id=id).execute()
        return {"status": "success"}
        
    except Exception as e:
        print(f"Delete Playlist Error: {e}")
        return JSONResponse({"error": str(e)}, 500)

# --- 原有的 API (保持不變) ---

@router.get("/stream")
async def get_audio_stream(video_id: str):
    try:
        ydl_opts = {'format': 'bestaudio/best', 'noplaylist': True, 'quiet': True, 'skip_download': True, 'ffmpeg_location': FFMPEG_PATH}
        url = f"https://www.youtube.com/watch?v={video_id}"
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=False)
            return JSONResponse({"url": info['url'], "title": info['title'], "thumbnail": info.get('thumbnail'), "duration": info.get('duration')})
    except Exception as e: return JSONResponse({"error": str(e)}, 500)

@router.get("/search")
async def search_youtube(query: str):
    try:
        service = get_youtube_service()
        if not service: return JSONResponse({"error": "未登入"}, 401)
        req = service.search().list(part="snippet", maxResults=20, q=query, type="video")
        res = req.execute()
        items = [{'id': i['id']['videoId'], 'title': i['snippet']['title'], 'thumbnail': i['snippet']['thumbnails']['medium']['url'], 'channel': i['snippet']['channelTitle']} for i in res.get('items', [])]
        return JSONResponse({"items": items})
    except Exception as e: return JSONResponse({"error": str(e)}, 500)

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