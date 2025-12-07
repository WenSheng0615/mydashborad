from fastapi import APIRouter, Form
from fastapi.responses import JSONResponse
import redis
import json
import uuid

router = APIRouter(prefix="/api/money", tags=["money"])
r = redis.Redis(host='redis-11812.c326.us-east-1-3.ec2.cloud.redislabs.com', port=11812, decode_responses=True, username="default", password="peayWIVDRyeiuuVFDTeBE3T7Ia75H4wT", socket_timeout=5)

CAT_KEY = "user:money:categories" 
TX_KEY = "money:transactions"

@router.get("/")
async def get_data():
    try:
        raw_tx = r.lrange(TX_KEY, 0, -1)
        transactions = [json.loads(x) for x in raw_tx]
        raw_cats = r.hgetall(CAT_KEY)
        
        categories = []
        cat_stats = {} 

        # 解析類別
        for name, data_str in raw_cats.items():
            try:
                data = json.loads(data_str)
                cat_stats[name] = {"spent": 0, "budget": int(data.get('budget', 0)), "type": data.get('type', 'expense')}
            except:
                cat_stats[name] = {"spent": 0, "budget": 0, "type": 'expense'}

        income = 0
        expense = 0
        
        for tx in transactions:
            amt = int(tx['amount'])
            if tx['type'] == 'income': 
                income += amt
                if tx['category'] in cat_stats: cat_stats[tx['category']]['spent'] += amt
            else: 
                expense += amt
                if tx['category'] in cat_stats: cat_stats[tx['category']]['spent'] += amt

        for name, data in cat_stats.items():
            status = "normal"
            # 只有支出且有設定預算才計算狀態
            if data['type'] == 'expense' and data['budget'] > 0:
                if data['spent'] > data['budget']: status = "over"
                elif data['spent'] > data['budget'] * 0.8: status = "warning"
            
            categories.append({
                "name": name, "budget": data['budget'], "spent": data['spent'], 
                "status": status, "type": data['type']
            })
            
        # 排序：支出在前，收入在後 (或依需求調整)
        categories.sort(key=lambda x: x['type'])

        return JSONResponse({
            "transactions": transactions,
            "total_income": income, "total_expense": expense, "balance": income - expense,
            "categories": categories
        })
    except Exception as e: return JSONResponse({"transactions": [], "categories": []})

@router.post("/category/add")
async def add_category(name: str = Form(...), budget: int = Form(0), type: str = Form("expense")):
    data = json.dumps({"budget": budget, "type": type})
    r.hset(CAT_KEY, name, data)
    return {"status": "success"}

# ★★★ 新增：編輯類別 (連動更新交易紀錄) ★★★
@router.post("/category/update")
async def update_category(
    old_name: str = Form(...), 
    new_name: str = Form(...), 
    budget: int = Form(0), 
    type: str = Form(...)
):
    try:
        # 1. 更新類別設定 (Hash)
        # 先刪除舊的 key
        if old_name != new_name:
            r.hdel(CAT_KEY, old_name)
        
        # 寫入新的 (或更新舊的)
        data = json.dumps({"budget": budget, "type": type})
        r.hset(CAT_KEY, new_name, data)

        # 2. 如果名稱有變，更新所有相關交易 (List)
        if old_name != new_name:
            raw_tx = r.lrange(TX_KEY, 0, -1)
            # 遍歷所有交易，找到舊類別名稱並更新
            for i, raw_json in enumerate(raw_tx):
                tx = json.loads(raw_json)
                if tx.get('category') == old_name:
                    tx['category'] = new_name
                    # 更新 Redis (LSET index value)
                    r.lset(TX_KEY, i, json.dumps(tx))

        return {"status": "success"}
    except Exception as e:
        print(f"Update Category Error: {e}")
        return JSONResponse({"error": str(e)}, 500)

@router.post("/category/delete")
async def delete_category(name: str = Form(...)):
    r.hdel(CAT_KEY, name)
    return {"status": "success"}

@router.post("/add")
async def add_transaction(item: str = Form(...), amount: int = Form(...), date: str = Form(...), type: str = Form(...), category: str = Form(...), note: str = Form("")):
    tx = {"id": str(uuid.uuid4()), "item": item, "amount": amount, "date": date, "type": type, "category": category, "note": note}
    r.lpush(TX_KEY, json.dumps(tx))
    return {"status": "success"}

@router.post("/delete")
async def delete_transaction(id: str = Form(...)):
    raw_tx = r.lrange(TX_KEY, 0, -1)
    for item in raw_tx:
        if json.loads(item)['id'] == id:
            r.lrem(TX_KEY, 1, item)
            break
    return {"status": "success"}

@router.post("/reset")
async def reset_money():
    r.delete(TX_KEY)
    return {"status": "success"}