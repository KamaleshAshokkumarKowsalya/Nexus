import React, { useState, useEffect, useRef } from "react";
import "@/App.css";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import axios from "axios";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Prism as SyntaxHighlighter } from "react-syntax-highlighter";
import { oneDark } from "react-syntax-highlighter/dist/esm/styles/prism";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Toaster, toast } from "sonner";
import {
  Plus,
  Send,
  MessageSquare,
  Trash2,
  Copy,
  Check,
  Sparkles,
  Zap,
  Menu,
  X,
  MoreVertical,
  Edit3,
  Crown,
} from "lucide-react";

const BACKEND_URL = process.env.REACT_APP_BACKEND_URL;
const API = `${BACKEND_URL}/api`;

// Code Block Component with Copy
const CodeBlock = ({ language, children }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(children);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      // Fallback for environments without clipboard permission
      const textArea = document.createElement("textarea");
      textArea.value = children;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand("copy");
      document.body.removeChild(textArea);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="relative group my-3">
      <button
        onClick={handleCopy}
        className="absolute right-2 top-2 p-1.5 bg-white/10 hover:bg-white/20 rounded transition-colors opacity-0 group-hover:opacity-100"
        data-testid="copy-code-btn"
      >
        {copied ? (
          <Check className="w-4 h-4 text-green-400" />
        ) : (
          <Copy className="w-4 h-4 text-gray-400" />
        )}
      </button>
      <SyntaxHighlighter
        language={language || "text"}
        style={oneDark}
        customStyle={{
          background: "#0a0a0a",
          border: "1px solid #262626",
          borderRadius: "0",
          padding: "1rem",
          margin: "0",
          fontSize: "0.875rem",
        }}
      >
        {children}
      </SyntaxHighlighter>
    </div>
  );
};

// Chat Message Component
const ChatMessage = ({ message, isUser }) => {
  return (
    <div
      className={`flex gap-4 animate-fade-in ${isUser ? "justify-end" : "justify-start"}`}
      data-testid={isUser ? "user-message" : "assistant-message"}
    >
      {!isUser && (
        <div className="w-8 h-8 rounded-none bg-cyan-950/50 border border-cyan-500/30 flex items-center justify-center flex-shrink-0">
          <Sparkles className="w-4 h-4 text-cyan-400" />
        </div>
      )}
      <div
        className={`max-w-[80%] p-4 ${
          isUser
            ? "bg-white/5 border border-white/10 rounded-tl-lg rounded-bl-lg rounded-br-lg"
            : "bg-cyan-950/20 border border-cyan-500/20 rounded-tr-lg rounded-br-lg rounded-bl-lg shadow-[0_0_15px_rgba(34,211,238,0.05)]"
        }`}
      >
        {isUser ? (
          <p className="text-white whitespace-pre-wrap">{message.content}</p>
        ) : (
          <div className="markdown-content text-cyan-50">
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                code({ node, inline, className, children, ...props }) {
                  const match = /language-(\w+)/.exec(className || "");
                  return !inline && match ? (
                    <CodeBlock language={match[1]}>
                      {String(children).replace(/\n$/, "")}
                    </CodeBlock>
                  ) : (
                    <code
                      className="bg-black/50 px-1.5 py-0.5 rounded text-cyan-300 text-sm font-mono"
                      {...props}
                    >
                      {children}
                    </code>
                  );
                },
              }}
            >
              {message.content}
            </ReactMarkdown>
          </div>
        )}
      </div>
      {isUser && (
        <div className="w-8 h-8 rounded-none bg-white/10 border border-white/20 flex items-center justify-center flex-shrink-0">
          <span className="text-sm font-medium text-white">U</span>
        </div>
      )}
    </div>
  );
};

// Typing Indicator
const TypingIndicator = () => (
  <div className="flex gap-4 animate-fade-in" data-testid="typing-indicator">
    <div className="w-8 h-8 rounded-none bg-cyan-950/50 border border-cyan-500/30 flex items-center justify-center flex-shrink-0">
      <Sparkles className="w-4 h-4 text-cyan-400 animate-pulse" />
    </div>
    <div className="bg-cyan-950/20 border border-cyan-500/20 rounded-tr-lg rounded-br-lg rounded-bl-lg p-4">
      <div className="flex gap-1">
        <span className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse-slow" style={{ animationDelay: "0ms" }}></span>
        <span className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse-slow" style={{ animationDelay: "200ms" }}></span>
        <span className="w-2 h-2 bg-cyan-400 rounded-full animate-pulse-slow" style={{ animationDelay: "400ms" }}></span>
      </div>
    </div>
  </div>
);

// Sidebar Component
const Sidebar = ({
  conversations,
  currentConversation,
  onSelectConversation,
  onNewChat,
  onDeleteConversation,
  isOpen,
  onClose,
}) => {
  return (
    <>
      {/* Mobile overlay */}
      {isOpen && (
        <div
          className="fixed inset-0 bg-black/60 z-30 md:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed left-0 top-0 h-screen w-[280px] z-40 glass flex flex-col transition-transform duration-300 ${
          isOpen ? "translate-x-0" : "-translate-x-full md:translate-x-0"
        }`}
        data-testid="sidebar"
      >
        {/* Header */}
        <div className="p-4 border-b border-white/5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Zap className="w-6 h-6 text-cyan-400" />
              <h1 className="font-heading text-lg font-semibold text-white tracking-tight">
                NEXUS AI
              </h1>
            </div>
            <button
              className="md:hidden p-1 hover:bg-white/10 rounded"
              onClick={onClose}
            >
              <X className="w-5 h-5 text-gray-400" />
            </button>
          </div>
          <Button
            onClick={onNewChat}
            className="w-full bg-cyan-500/10 hover:bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 rounded-none h-10 neon-glow-hover transition-all duration-200 active:scale-95"
            data-testid="new-chat-btn"
          >
            <Plus className="w-4 h-4 mr-2" />
            New Chat
          </Button>
        </div>

        {/* Conversations List */}
        <ScrollArea className="flex-1 p-2">
          <div className="space-y-1">
            {conversations.map((conv) => (
              <div
                key={conv.id}
                className={`group flex items-center gap-2 p-3 cursor-pointer transition-colors rounded-none ${
                  currentConversation?.id === conv.id
                    ? "bg-cyan-500/10 border border-cyan-500/30"
                    : "hover:bg-white/5 border border-transparent"
                }`}
                onClick={() => onSelectConversation(conv)}
                data-testid={`conversation-${conv.id}`}
              >
                <MessageSquare className="w-4 h-4 text-gray-500 flex-shrink-0" />
                <span className="flex-1 text-sm text-gray-300 truncate">
                  {conv.title}
                </span>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      className="p-1 opacity-0 group-hover:opacity-100 hover:bg-white/10 rounded transition-opacity"
                      onClick={(e) => e.stopPropagation()}
                      data-testid={`conversation-menu-${conv.id}`}
                    >
                      <MoreVertical className="w-4 h-4 text-gray-400" />
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent
                    align="end"
                    className="bg-[#0a0a0a] border-white/10"
                  >
                    <DropdownMenuItem
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteConversation(conv.id);
                      }}
                      className="text-red-400 focus:text-red-400 focus:bg-red-500/10"
                      data-testid={`delete-conversation-${conv.id}`}
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </div>
        </ScrollArea>

        {/* Footer */}
        <div className="p-4 border-t border-white/5">
          <div className="flex items-center gap-2 p-2 bg-gradient-to-r from-cyan-500/10 to-purple-500/10 border border-cyan-500/20 rounded-none">
            <Crown className="w-4 h-4 text-cyan-400" />
            <span className="text-xs text-gray-300">Premium Unlocked</span>
          </div>
        </div>
      </aside>
    </>
  );
};

// Main Chat Interface
const ChatInterface = () => {
  const [conversations, setConversations] = useState([]);
  const [currentConversation, setCurrentConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [selectedModel, setSelectedModel] = useState("gpt-5.1");
  const [models, setModels] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const messagesEndRef = useRef(null);
  const textareaRef = useRef(null);

  // Fetch conversations on mount
  useEffect(() => {
    fetchConversations();
    fetchModels();
  }, []);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Auto-resize textarea
  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
    }
  }, [inputValue]);

  const fetchConversations = async () => {
    try {
      const response = await axios.get(`${API}/conversations`);
      setConversations(response.data);
    } catch (error) {
      console.error("Error fetching conversations:", error);
    }
  };

  const fetchModels = async () => {
    try {
      const response = await axios.get(`${API}/models`);
      setModels(response.data.models);
    } catch (error) {
      console.error("Error fetching models:", error);
    }
  };

  const fetchMessages = async (conversationId) => {
    try {
      const response = await axios.get(
        `${API}/conversations/${conversationId}/messages`
      );
      setMessages(response.data);
    } catch (error) {
      console.error("Error fetching messages:", error);
    }
  };

  const handleNewChat = async () => {
    try {
      const response = await axios.post(`${API}/conversations`, {
        title: "New Chat",
      });
      const newConversation = response.data;
      setConversations([newConversation, ...conversations]);
      setCurrentConversation(newConversation);
      setMessages([]);
      setSidebarOpen(false);
    } catch (error) {
      toast.error("Failed to create new chat");
    }
  };

  const handleSelectConversation = async (conversation) => {
    setCurrentConversation(conversation);
    await fetchMessages(conversation.id);
    setSidebarOpen(false);
  };

  const handleDeleteConversation = async (conversationId) => {
    try {
      await axios.delete(`${API}/conversations/${conversationId}`);
      setConversations(conversations.filter((c) => c.id !== conversationId));
      if (currentConversation?.id === conversationId) {
        setCurrentConversation(null);
        setMessages([]);
      }
      toast.success("Conversation deleted");
    } catch (error) {
      toast.error("Failed to delete conversation");
    }
  };

  const handleSendMessage = async () => {
    if (!inputValue.trim() || isLoading) return;

    let conversationId = currentConversation?.id;

    // Create new conversation if none exists
    if (!conversationId) {
      try {
        const response = await axios.post(`${API}/conversations`, {
          title: "New Chat",
        });
        const newConversation = response.data;
        setConversations([newConversation, ...conversations]);
        setCurrentConversation(newConversation);
        conversationId = newConversation.id;
      } catch (error) {
        toast.error("Failed to create conversation");
        return;
      }
    }

    const userMessage = inputValue;
    setInputValue("");
    setIsLoading(true);

    // Optimistically add user message
    const tempUserMessage = {
      id: `temp-${Date.now()}`,
      conversation_id: conversationId,
      role: "user",
      content: userMessage,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, tempUserMessage]);

    try {
      const response = await axios.post(`${API}/chat`, {
        conversation_id: conversationId,
        message: userMessage,
        model: selectedModel,
      });

      // Replace temp message with actual and add assistant response
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== tempUserMessage.id),
        response.data.user_message,
        response.data.assistant_message,
      ]);

      // Refresh conversations to get updated title
      fetchConversations();
    } catch (error) {
      toast.error("Failed to send message. Please try again.");
      setMessages((prev) => prev.filter((m) => m.id !== tempUserMessage.id));
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="flex h-screen bg-[#050505]" data-testid="chat-interface">
      <Sidebar
        conversations={conversations}
        currentConversation={currentConversation}
        onSelectConversation={handleSelectConversation}
        onNewChat={handleNewChat}
        onDeleteConversation={handleDeleteConversation}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      {/* Main Content */}
      <main className="flex-1 flex flex-col md:ml-[280px]">
        {/* Header */}
        <header className="h-14 border-b border-white/5 flex items-center justify-between px-4 glass">
          <div className="flex items-center gap-3">
            <button
              className="md:hidden p-2 hover:bg-white/10 rounded"
              onClick={() => setSidebarOpen(true)}
              data-testid="mobile-menu-btn"
            >
              <Menu className="w-5 h-5 text-gray-400" />
            </button>
            <h2 className="text-sm font-medium text-gray-300 truncate max-w-[200px]">
              {currentConversation?.title || "New Chat"}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <Select value={selectedModel} onValueChange={setSelectedModel}>
              <SelectTrigger
                className="w-[180px] bg-black/50 border-white/10 text-gray-300 rounded-none h-9"
                data-testid="model-selector"
              >
                <SelectValue placeholder="Select model" />
              </SelectTrigger>
              <SelectContent className="bg-[#0a0a0a] border-white/10">
                {models.map((model) => (
                  <SelectItem
                    key={model.id}
                    value={model.id}
                    className="text-gray-300 focus:bg-cyan-500/10 focus:text-cyan-400"
                  >
                    <div className="flex items-center gap-2">
                      {model.premium && (
                        <Crown className="w-3 h-3 text-cyan-400" />
                      )}
                      {model.name}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </header>

        {/* Messages Area */}
        <ScrollArea className="flex-1 p-4 md:p-6">
          <div className="max-w-3xl mx-auto space-y-6">
            {messages.length === 0 && !isLoading && (
              <div className="flex flex-col items-center justify-center h-[60vh] text-center">
                <div className="w-16 h-16 rounded-none bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mb-6 neon-glow">
                  <Sparkles className="w-8 h-8 text-cyan-400" />
                </div>
                <h2 className="font-heading text-2xl font-semibold text-white mb-2">
                  Welcome to Nexus AI
                </h2>
                <p className="text-gray-400 max-w-md mb-6">
                  Premium mode unlocked. Access GPT-5.1, Claude Sonnet 4, and more.
                  Start a conversation below.
                </p>
                <div className="flex flex-wrap gap-2 justify-center">
                  {[
                    "Write code",
                    "Explain concepts",
                    "Generate ideas",
                    "Debug issues",
                  ].map((suggestion) => (
                    <button
                      key={suggestion}
                      onClick={() => setInputValue(`Help me ${suggestion.toLowerCase()}`)}
                      className="px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 text-sm transition-colors"
                      data-testid={`suggestion-${suggestion.toLowerCase().replace(" ", "-")}`}
                    >
                      {suggestion}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message) => (
              <ChatMessage
                key={message.id}
                message={message}
                isUser={message.role === "user"}
              />
            ))}

            {isLoading && <TypingIndicator />}

            <div ref={messagesEndRef} />
          </div>
        </ScrollArea>

        {/* Input Area */}
        <div className="border-t border-white/5 p-4 glass">
          <div className="max-w-3xl mx-auto">
            <div className="relative flex items-end gap-2">
              <Textarea
                ref={textareaRef}
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Message Nexus AI..."
                className="flex-1 min-h-[52px] max-h-[200px] bg-black/50 border-white/10 focus:border-cyan-400 focus:ring-1 focus:ring-cyan-400/50 rounded-none resize-none text-white placeholder:text-white/20 py-3 px-4 pr-12"
                data-testid="message-input"
              />
              <Button
                onClick={handleSendMessage}
                disabled={!inputValue.trim() || isLoading}
                className="absolute right-2 bottom-2 h-9 w-9 p-0 bg-cyan-500 hover:bg-cyan-400 text-black rounded-none disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 active:scale-95 neon-glow-hover"
                data-testid="send-btn"
              >
                <Send className="w-4 h-4" />
              </Button>
            </div>
            <p className="text-xs text-gray-500 mt-2 text-center">
              Nexus AI can make mistakes. Verify important information.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};

function App() {
  return (
    <div className="App">
      <Toaster
        position="top-right"
        toastOptions={{
          style: {
            background: "#0a0a0a",
            border: "1px solid rgba(255,255,255,0.1)",
            color: "#fff",
          },
        }}
      />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<ChatInterface />} />
        </Routes>
      </BrowserRouter>
    </div>
  );
}

export default App;
