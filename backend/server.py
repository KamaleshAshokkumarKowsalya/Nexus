from fastapi import FastAPI, APIRouter, HTTPException
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional
import uuid
from datetime import datetime, timezone
import json
from emergentintegrations.llm.chat import LlmChat, UserMessage
import asyncio

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ.get('MONGO_URL', 'mongodb://localhost:27017')
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ.get('DB_NAME', 'test_database')]

# LLM Configuration
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

# Create the main app without a prefix
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Define Models
class Message(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    conversation_id: str
    role: str  # 'user' or 'assistant'
    content: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class Conversation(BaseModel):
    model_config = ConfigDict(extra="ignore")
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    title: str = "New Chat"
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class ConversationCreate(BaseModel):
    title: Optional[str] = "New Chat"

class ChatRequest(BaseModel):
    conversation_id: str
    message: str
    model: str = "gpt-5.1"

class UpdateTitleRequest(BaseModel):
    title: str

# Helper functions
async def save_message(message: Message):
    doc = message.model_dump()
    doc['timestamp'] = doc['timestamp'].isoformat()
    await db.messages.insert_one(doc)
    return message

async def get_conversation_messages(conversation_id: str) -> List[dict]:
    messages = await db.messages.find(
        {"conversation_id": conversation_id},
        {"_id": 0}
    ).sort("timestamp", 1).to_list(1000)
    for msg in messages:
        if isinstance(msg['timestamp'], str):
            msg['timestamp'] = datetime.fromisoformat(msg['timestamp'])
    return messages

async def generate_title_from_message(message: str) -> str:
    """Generate a short title from the first message"""
    # Truncate to first 50 chars and add ellipsis if needed
    title = message[:50].strip()
    if len(message) > 50:
        title += "..."
    return title

# Routes
@api_router.get("/")
async def root():
    return {"message": "Nexus AI API"}

@api_router.post("/conversations", response_model=Conversation)
async def create_conversation(input: ConversationCreate):
    conversation = Conversation(title=input.title or "New Chat")
    doc = conversation.model_dump()
    doc['created_at'] = doc['created_at'].isoformat()
    doc['updated_at'] = doc['updated_at'].isoformat()
    await db.conversations.insert_one(doc)
    return conversation

@api_router.get("/conversations", response_model=List[Conversation])
async def get_conversations():
    conversations = await db.conversations.find({}, {"_id": 0}).sort("updated_at", -1).to_list(100)
    for conv in conversations:
        if isinstance(conv.get('created_at'), str):
            conv['created_at'] = datetime.fromisoformat(conv['created_at'])
        if isinstance(conv.get('updated_at'), str):
            conv['updated_at'] = datetime.fromisoformat(conv['updated_at'])
    return conversations

@api_router.get("/conversations/{conversation_id}")
async def get_conversation(conversation_id: str):
    conversation = await db.conversations.find_one(
        {"id": conversation_id},
        {"_id": 0}
    )
    if not conversation:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return conversation

@api_router.put("/conversations/{conversation_id}/title")
async def update_conversation_title(conversation_id: str, request: UpdateTitleRequest):
    result = await db.conversations.update_one(
        {"id": conversation_id},
        {"$set": {"title": request.title, "updated_at": datetime.now(timezone.utc).isoformat()}}
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="Conversation not found")
    return {"success": True}

@api_router.delete("/conversations/{conversation_id}")
async def delete_conversation(conversation_id: str):
    await db.conversations.delete_one({"id": conversation_id})
    await db.messages.delete_many({"conversation_id": conversation_id})
    return {"success": True}

@api_router.get("/conversations/{conversation_id}/messages", response_model=List[Message])
async def get_messages(conversation_id: str):
    messages = await get_conversation_messages(conversation_id)
    return messages

@api_router.post("/chat")
async def chat(request: ChatRequest):
    """Send a message and get AI response"""
    try:
        # Save user message
        user_message = Message(
            conversation_id=request.conversation_id,
            role="user",
            content=request.message
        )
        await save_message(user_message)
        
        # Check if this is the first message and update title
        messages_count = await db.messages.count_documents({"conversation_id": request.conversation_id})
        if messages_count == 1:
            title = await generate_title_from_message(request.message)
            await db.conversations.update_one(
                {"id": request.conversation_id},
                {"$set": {"title": title, "updated_at": datetime.now(timezone.utc).isoformat()}}
            )
        
        # Get conversation history
        history = await get_conversation_messages(request.conversation_id)
        
        # Initialize LLM chat
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=request.conversation_id,
            system_message="You are Nexus AI, a helpful, intelligent, and friendly AI assistant. You provide clear, accurate, and thoughtful responses. You can help with coding, writing, analysis, math, and general knowledge questions. Format your responses using markdown when appropriate."
        ).with_model("openai", request.model)
        
        # Add conversation history to context
        for msg in history[:-1]:  # Exclude the message we just added
            if msg['role'] == 'user':
                await chat.send_message(UserMessage(text=msg['content']))
        
        # Send current message and get response
        llm_message = UserMessage(text=request.message)
        response = await chat.send_message(llm_message)
        
        # Save assistant message
        assistant_message = Message(
            conversation_id=request.conversation_id,
            role="assistant",
            content=response
        )
        await save_message(assistant_message)
        
        # Update conversation timestamp
        await db.conversations.update_one(
            {"id": request.conversation_id},
            {"$set": {"updated_at": datetime.now(timezone.utc).isoformat()}}
        )
        
        return {
            "user_message": user_message.model_dump(),
            "assistant_message": assistant_message.model_dump()
        }
        
    except Exception as e:
        logger.error(f"Chat error: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))

@api_router.get("/models")
async def get_models():
    """Get available models"""
    return {
        "models": [
            {"id": "gpt-5.1", "name": "GPT-5.1", "provider": "OpenAI", "premium": True},
            {"id": "gpt-5", "name": "GPT-5", "provider": "OpenAI", "premium": True},
            {"id": "gpt-4o", "name": "GPT-4o", "provider": "OpenAI", "premium": True},
            {"id": "gpt-4o-mini", "name": "GPT-4o Mini", "provider": "OpenAI", "premium": False},
            {"id": "claude-sonnet-4-20250514", "name": "Claude Sonnet 4", "provider": "Anthropic", "premium": True},
            {"id": "gemini-2.5-flash", "name": "Gemini 2.5 Flash", "provider": "Google", "premium": True},
        ]
    }

# Include the router in the main app
app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
