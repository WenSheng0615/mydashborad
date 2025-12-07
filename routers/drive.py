import os
import json
from fastapi import APIRouter, Form, UploadFile, File
from fastapi.responses import JSONResponse
import redis
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaIoBaseUpload

router = APIRouter(prefix="/api/drive", tags=["drive"])

# Redis 連線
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

def get_drive_service():
    if not os.path.exists(TOKEN_FILE): return None
    try:
        creds = Credentials.from_authorized_user_file(TOKEN_FILE)
        return build('drive', 'v3', credentials=creds)
    except: return None

# ★ 輔助函式：清除特定資料夾的所有快取 ★
def clear_folder_cache(folder_id):
    try:
        # 找出所有跟這個 folder_id 有關的 key (包含不同篩選條件的)
        keys = r.keys(f"drive:files:{folder_id}:*")
        if keys:
            r.delete(*keys)
            print(f"🧹 已清除 {len(keys)} 筆快取: {folder_id}")
    except Exception as e:
        print(f"快取清除失敗: {e}")

@router.get("/files")
async def get_drive_files(folder_id: str = 'root', query: str = None, file_type: str = None):
    # 快取 Key 包含所有參數，確保準確
    cache_key = f"drive:files:{folder_id}:{query}:{file_type}"
    
    try:
        if r.exists(cache_key):
            return JSONResponse(content={"source": "redis", "files": json.loads(r.get(cache_key))})
    except: pass

    try:
        service = get_drive_service()
        if not service: return JSONResponse({"error": "Login Required"}, 401)
        
        filters = ["trashed = false"]
        if query: filters.append(f"name contains '{query}'")
        else: filters.append(f"'{folder_id}' in parents")

        if file_type == 'folder': filters.append("mimeType = 'application/vnd.google-apps.folder'")
        elif file_type == 'image': filters.append("mimeType contains 'image/'")
        elif file_type == 'pdf': filters.append("mimeType = 'application/pdf'")
        
        results = service.files().list(
            q=" and ".join(filters), pageSize=50,
            fields="files(id, name, mimeType, webViewLink, iconLink, thumbnailLink, modifiedTime)",
            orderBy="folder, modifiedTime desc"
        ).execute()
        files = results.get('files', [])
        
        try: r.set(cache_key, json.dumps(files), ex=300)
        except: pass
        
        return JSONResponse(content={"source": "google", "files": files})
    except Exception as e: return JSONResponse({"error": str(e)}, 500)

@router.post("/upload")
async def upload_file(file: UploadFile = File(...), folder_id: str = Form('root')):
    try:
        service = get_drive_service()
        if not service: return JSONResponse({"error": "Login Required"}, 401)
        
        metadata = {'name': file.filename, 'parents': [folder_id]}
        media = MediaIoBaseUpload(file.file, mimetype=file.content_type, resumable=True)
        service.files().create(body=metadata, media_body=media).execute()
        
        # ★ 上傳成功後，強制清除快取 ★
        clear_folder_cache(folder_id)
        
        return {"status": "success"}
    except Exception as e: return JSONResponse({"error": str(e)}, 500)

@router.post("/delete")
async def delete_file(file_id: str = Form(...), folder_id: str = Form('root')):
    try:
        service = get_drive_service()
        if not service: return JSONResponse({"error": "Login Required"}, 401)
        
        service.files().delete(fileId=file_id).execute()
        
        # ★ 刪除成功後，強制清除快取 ★
        clear_folder_cache(folder_id)
        
        return {"status": "success"}
    except Exception as e: return JSONResponse({"error": str(e)}, 500)