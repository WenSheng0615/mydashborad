import os
from datetime import datetime, timedelta
from fastapi import APIRouter, Form
from fastapi.responses import JSONResponse
from google.oauth2.credentials import Credentials
from google.auth.transport.requests import Request
from googleapiclient.discovery import build

router = APIRouter(prefix="/api/calendar", tags=["calendar"])
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TOKEN_FILE = os.path.join(BASE_DIR, 'token.json')

def get_calendar_service():
    if not os.path.exists(TOKEN_FILE): return None
    try:
        creds = Credentials.from_authorized_user_file(TOKEN_FILE)
        if creds and creds.expired and creds.refresh_token:
            creds.refresh(Request())
            with open(TOKEN_FILE, 'w') as token: token.write(creds.to_json())
        return build('calendar', 'v3', credentials=creds)
    except: return None

@router.get("/events")
async def get_events(year: int, month: int):
    try:
        service = get_calendar_service()
        if not service: return JSONResponse({"error": "Login Required"}, 401)

        start_date = datetime(year, month, 1)
        if month == 12: end_date = datetime(year + 1, 1, 1)
        else: end_date = datetime(year, month + 1, 1)

        # 抓取整個月的行程
        events_result = service.events().list(
            calendarId='primary', 
            timeMin=start_date.isoformat() + 'Z', 
            timeMax=end_date.isoformat() + 'Z',
            singleEvents=True, 
            orderBy='startTime'
        ).execute()
        
        formatted = []
        for e in events_result.get('items', []):
            start = e['start'].get('dateTime', e['start'].get('date'))
            formatted.append({
                'id': e['id'], 
                'summary': e.get('summary', '(無標題)'),
                'start': start, 
                'location': e.get('location', ''), 
                'htmlLink': e.get('htmlLink')
            })
        return JSONResponse({"events": formatted})
    except Exception as e: return JSONResponse({"error": str(e)}, 500)

@router.post("/add")
async def add_event(summary: str = Form(...), date: str = Form(...)):
    try:
        service = get_calendar_service()
        if not service: return JSONResponse({"error": "Login Required"}, 401)
        event = {'summary': summary, 'start': {'date': date}, 'end': {'date': date}}
        service.events().insert(calendarId='primary', body=event).execute()
        return {"status": "success"}
    except Exception as e: return JSONResponse({"error": str(e)}, 500)

@router.post("/delete")
async def delete_event(event_id: str = Form(...)):
    try:
        service = get_calendar_service()
        if not service: return JSONResponse({"error": "Login Required"}, 401)
        service.events().delete(calendarId='primary', eventId=event_id).execute()
        return {"status": "success"}
    except Exception as e: return JSONResponse({"error": str(e)}, 500)