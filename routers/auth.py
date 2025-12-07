from fastapi import APIRouter
from fastapi.responses import JSONResponse
import os
from google.oauth2.credentials import Credentials
from google_auth_oauthlib.flow import InstalledAppFlow
from google.auth.transport.requests import Request
from googleapiclient.discovery import build

router = APIRouter(prefix="/api/auth", tags=["auth"])

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CREDENTIALS_FILE = os.path.join(BASE_DIR, 'credentials.json')
TOKEN_FILE = os.path.join(BASE_DIR, 'token.json')

# ★★★ 權限全開 (包含 Calendar 讀寫) ★★★
SCOPES = [
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/youtube',
    'https://www.googleapis.com/auth/calendar', 
    'https://www.googleapis.com/auth/userinfo.profile'
]

def get_creds():
    creds = None
    if os.path.exists(TOKEN_FILE):
        try: creds = Credentials.from_authorized_user_file(TOKEN_FILE, SCOPES)
        except: return None
    return creds

@router.get("/login")
async def login():
    creds = get_creds()
    if not creds or not creds.valid:
        if creds and creds.expired and creds.refresh_token:
            try: creds.refresh(Request())
            except: creds = None
        if not creds:
            if not os.path.exists(CREDENTIALS_FILE): return {"error": "No credentials"}
            flow = InstalledAppFlow.from_client_secrets_file(CREDENTIALS_FILE, SCOPES)
            creds = flow.run_local_server(port=0)
        with open(TOKEN_FILE, 'w') as token:
            token.write(creds.to_json())
    return {"status": "logged_in"}

@router.get("/user")
async def get_user_info():
    creds = get_creds()
    if not creds: return JSONResponse({"logged_in": False})
    try:
        service = build('oauth2', 'v2', credentials=creds)
        info = service.userinfo().get().execute()
        return JSONResponse({"logged_in": True, "info": info})
    except: return JSONResponse({"logged_in": False})

@router.get("/logout")
async def logout():
    if os.path.exists(TOKEN_FILE): os.remove(TOKEN_FILE)
    return {"status": "logged_out"}