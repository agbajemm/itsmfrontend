import React, { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import authService from '../services/authService'
import chatService from '../services/chatService'
import ChartContainer from '../components/ChartContainer'
import { createBarChartConfig, createPieChartConfig, createLineChartConfig, createDoughnutChartConfig } from '../utils/chartConfigs'
import { format } from 'date-fns'
import './Chat.css'

const Chat = () => {
  const navigate = useNavigate()
  const [user, setUser] = useState(null)
  const [conversations, setConversations] = useState([])
  const [currentConversationId, setCurrentConversationId] = useState(`new_${Date.now()}`)
  const [messages, setMessages] = useState([])
  const [inputMessage, setInputMessage] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const [isSidebarOpen, setIsSidebarOpen] = useState(false)
  const messagesEndRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    const userData = authService.getUser()
    setUser(userData)
    loadConversations()
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages])

  const loadConversations = async () => {
    try {
      const convos = await chatService.getConversations()
      setConversations(convos)
    } catch (error) {
      console.error('Failed to load conversations:', error)
    }
  }

  const loadConversation = async (conversationId) => {
    setCurrentConversationId(conversationId)
    setIsSidebarOpen(false)

    try {
      const conversation = await chatService.getConversation(conversationId)
      setMessages(conversation.messages || [])
      
      // Update to use sessionId if available
      if (conversation.sessionId) {
        setCurrentConversationId(conversation.sessionId)
      }
    } catch (error) {
      console.error('Failed to load conversation:', error)
      setMessages([])
    }
  }

  const startNewConversation = () => {
    const newId = `new_${Date.now()}`
    setCurrentConversationId(newId)
    setMessages([])
    setIsSidebarOpen(false)
    inputRef.current?.focus()
  }

  const sendMessage = async () => {
    if (!inputMessage.trim() || isTyping) return

    const userMessage = {
      type: 'user',
      content: inputMessage,
      timestamp: new Date().toISOString(),
    }

    setMessages((prev) => [...prev, userMessage])
    setInputMessage('')
    setIsTyping(true)

    try {
      const response = await chatService.sendMessage(currentConversationId, inputMessage)
      
      setIsTyping(false)

      const aiMessage = {
        type: 'ai',
        content: response.response,
        timestamp: new Date().toISOString(),
        charts: response.charts || [],
      }

      setMessages((prev) => [...prev, aiMessage])

      // Update conversation ID if it was a new conversation
      if (currentConversationId.startsWith('new_')) {
        // Use sessionId from response as the new conversation ID
        const newConvId = response.sessionId || response.conversation_id || currentConversationId
        setCurrentConversationId(newConvId)
      }

      // Reload conversations to update sidebar with API data
      setTimeout(() => loadConversations(), 500)
    } catch (error) {
      setIsTyping(false)
      console.error('Failed to send message:', error)

      const errorMessage = {
        type: 'ai',
        content: 'Sorry, I encountered an error processing your request. Please try again.',
        timestamp: new Date().toISOString(),
      }

      setMessages((prev) => [...prev, errorMessage])
    }
  }

  const deleteConversation = async (e, conversationId) => {
    e.stopPropagation()

    if (!confirm('Are you sure you want to delete this conversation?')) return

    try {
      await chatService.deleteConversation(conversationId)
      setConversations((prev) => prev.filter((c) => c.id !== conversationId))

      if (currentConversationId === conversationId) {
        startNewConversation()
      }
    } catch (error) {
      console.error('Failed to delete conversation:', error)
      alert('Failed to delete conversation. Please try again.')
    }
  }

  const handleLogout = () => {
    authService.logout()
    navigate('/')
  }

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      sendMessage()
    }
  }

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }

  const formatMessage = (text) => {
    if (!text) return ''

    let formatted = text
    
    // Normalize line endings and bullet characters first
    formatted = formatted
      .replace(/\r\n/g, '\n')  // Convert Windows line endings to Unix
      .replace(/\r/g, '\n')    // Convert old Mac line endings to Unix
      .replace(/•/g, '- ')     // Convert bullet character to markdown list

    // Escape HTML to prevent XSS
    const escapeHtml = (str) => {
      const div = document.createElement('div')
      div.textContent = str
      return div.innerHTML
    }

    // Check if the text looks like a raw API JSON response - extract conversationalResponse if so
    try {
      const parsed = JSON.parse(text)
      if (typeof parsed === 'object') {
        // If it has conversationalResponse, extract and format that instead
        if (parsed.conversationalResponse) {
          formatted = parsed.conversationalResponse
            .replace(/\r\n/g, '\n')
            .replace(/\r/g, '\n')
            .replace(/•/g, '- ')
          // Continue with markdown formatting below
        } else {
          // Only show as JSON if it doesn't have conversationalResponse
          formatted = `<pre class="json-response">${JSON.stringify(parsed, null, 2)}</pre>`
          return formatted
        }
      }
    } catch (e) {
      // Not JSON, continue with markdown formatting
    }

    // Code blocks (triple backticks)
    formatted = formatted.replace(/```(\w+)?\n([\s\S]*?)```/g, (match, lang, code) => {
      return `<pre><code class="language-${lang || 'text'}">${escapeHtml(code.trim())}</code></pre>`
    })

    // Headers
    formatted = formatted.replace(/^#### (.+)$/gim, '<h4>$1</h4>')
    formatted = formatted.replace(/^### (.+)$/gim, '<h3>$1</h3>')
    formatted = formatted.replace(/^## (.+)$/gim, '<h2>$1</h2>')
    formatted = formatted.replace(/^# (.+)$/gim, '<h1>$1</h1>')

    // Bold and italic
    formatted = formatted.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>')
    formatted = formatted.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    formatted = formatted.replace(/\*(.+?)\*/g, '<em>$1</em>')
    formatted = formatted.replace(/___(.+?)___/g, '<strong><em>$1</em></strong>')
    formatted = formatted.replace(/__(.+?)__/g, '<strong>$1</strong>')
    formatted = formatted.replace(/_(.+?)_/g, '<em>$1</em>')

    // Inline code
    formatted = formatted.replace(/`([^`]+)`/g, '<code>$1</code>')

    // Links
    formatted = formatted.replace(/\[([^\]]+)\]\(([^\)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')

    // Tables
    const tableRegex = /(\|[^\n]+\|\n)(\|[-:\s|]+\|\n)((?:\|[^\n]+\|\n?)+)/g
    formatted = formatted.replace(tableRegex, (match, header, separator, rows) => {
      const headerCells = header.split('|').filter(cell => cell.trim()).map(cell => `<th>${cell.trim()}</th>`).join('')
      const rowsHtml = rows.trim().split('\n').map(row => {
        const cells = row.split('|').filter(cell => cell.trim()).map(cell => `<td>${cell.trim()}</td>`).join('')
        return `<tr>${cells}</tr>`
      }).join('')
      return `<table class="response-table"><thead><tr>${headerCells}</tr></thead><tbody>${rowsHtml}</tbody></table>`
    })

    // Lists
    const lines = formatted.split('\n')
    const processedLines = []
    let inList = false
    let listType = null

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i]
      const ulMatch = line.match(/^[\s]*[-*+]\s+(.+)$/)
      const olMatch = line.match(/^[\s]*(\d+)\.\s+(.+)$/)

      if (ulMatch) {
        if (!inList || listType !== 'ul') {
          if (inList) processedLines.push(`</${listType}>`)
          processedLines.push('<ul>')
          listType = 'ul'
          inList = true
        }
        processedLines.push(`<li>${ulMatch[1]}</li>`)
      } else if (olMatch) {
        if (!inList || listType !== 'ol') {
          if (inList) processedLines.push(`</${listType}>`)
          processedLines.push('<ol>')
          listType = 'ol'
          inList = true
        }
        processedLines.push(`<li>${olMatch[2]}</li>`)
      } else {
        if (inList) {
          processedLines.push(`</${listType}>`)
          inList = false
          listType = null
        }
        processedLines.push(line)
      }
    }

    if (inList) {
      processedLines.push(`</${listType}>`)
    }

    formatted = processedLines.join('\n')

    // Blockquotes
    formatted = formatted.replace(/^&gt;\s+(.+)$/gim, '<blockquote>$1</blockquote>')

    // Horizontal rules
    formatted = formatted.replace(/^([-*_]){3,}$/gim, '<hr>')

    // Paragraphs - improved handling
    const paragraphs = formatted.split('\n\n')
    formatted = paragraphs
      .map((para) => {
        const trimmed = para.trim()
        // Don't wrap if already wrapped in HTML tags
        if (!trimmed || trimmed.startsWith('<') || trimmed.includes('<table') || trimmed.includes('<pre>')) {
          return trimmed
        }
        return `<p>${trimmed}</p>`
      })
      .join('\n\n')

    // Line breaks within paragraphs
    formatted = formatted.replace(/([^>])\n([^<\n])/g, '$1<br>$2')

    // Clean up extra spacing
    formatted = formatted.replace(/<\/p>\n\n<p>/g, '</p><p>')
    formatted = formatted.replace(/<br>\s*<br>/g, '<br>')

    return formatted
  }

  const renderChart = (chart) => {
    if (!chart || !chart.type) return null

    let chartConfig = null

    switch (chart.type) {
      case 'bar':
        chartConfig = createBarChartConfig(
          chart.data.labels,
          chart.data.values,
          chart.data.label || 'Data',
          chart.data.backgroundColor
        )
        break
      case 'pie':
        chartConfig = createPieChartConfig(
          chart.data.labels,
          chart.data.values,
          chart.data.backgroundColor
        )
        break
      case 'line':
        chartConfig = createLineChartConfig(chart.data.labels, chart.data.datasets)
        break
      case 'doughnut':
        chartConfig = createDoughnutChartConfig(
          chart.data.labels,
          chart.data.values,
          chart.data.backgroundColor
        )
        break
      default:
        return null
    }

    return (
      <ChartContainer
        key={chart.id || Math.random()}
        chartData={chartConfig}
        title={chart.title}
        subtitle={chart.subtitle}
        size={chart.size || 'normal'}
      />
    )
  }

  const getUserInitials = (name) => {
    if (!name) return 'U'
    const parts = name.split(' ')
    if (parts.length >= 2) {
      return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
    }
    return name.substring(0, 2).toUpperCase()
  }

  return (
    <div className="chat-container">
      {/* Sidebar */}
      <div className={`sidebar ${isSidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-header">
          <div className="user-info">
            <div className="user-avatar">
              {user ? getUserInitials(user.name) : 'U'}
            </div>
            <div className="user-details">
              <h3>{user?.name || 'User'}</h3>
              <p>{user?.email || ''}</p>
            </div>
          </div>
          <button className="new-chat-btn" onClick={startNewConversation}>
            <i className="fas fa-plus"></i> New Chat
          </button>
        </div>

        <div className="conversations-section">
          <div className="section-title">Recent Conversations</div>
          <div className="conversations-list">
            {conversations.length === 0 ? (
              <div className="no-conversations">
                <i className="fas fa-comments"></i>
                <p>No conversations yet</p>
                <small>Start a new chat to begin</small>
              </div>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={`conversation-item ${
                    currentConversationId === conv.id || currentConversationId === conv.sessionId ? 'active' : ''
                  }`}
                  onClick={() => loadConversation(conv.sessionId || conv.id)}
                >
                  <div className="conversation-content">
                    <div className="conversation-title">{conv.title || 'New Conversation'}</div>
                    <div className="conversation-preview">
                      {conv.preview || 'No messages yet'}
                    </div>
                    {conv.updated_at && (
                      <div className="conversation-time">
                        {format(new Date(conv.updated_at), 'MMM d, h:mm a')}
                      </div>
                    )}
                  </div>
                  <button
                    className="conversation-delete"
                    onClick={(e) => deleteConversation(e, conv.id)}
                    title="Delete conversation"
                  >
                    <i className="fas fa-trash"></i>
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="sidebar-footer">
          <button className="logout-btn" onClick={handleLogout}>
            <i className="fas fa-sign-out-alt"></i> Logout
          </button>
        </div>
      </div>

      {/* Main Chat Area */}
      <div
        className="chat-main"
        onClick={() => {
          if (isSidebarOpen) setIsSidebarOpen(false)
        }}
        style={isSidebarOpen ? { pointerEvents: 'auto', cursor: 'pointer' } : {}}
      >
        <div className="chat-header">
          <button className="mobile-menu-btn" onClick={() => setIsSidebarOpen(!isSidebarOpen)}>
            <i className="fas fa-bars"></i>
          </button>
          <div className="chat-title">
            <i className="fas fa-robot" style={{ fontSize: '24px', color: '#642192' }}></i>
            <h2>Kira Copilot</h2>
          </div>
          <div className="chat-status">
            <span className="status-dot"></span>
            Online
          </div>
        </div>

        <div className="chat-messages">
          {messages.length === 0 ? (
            <div className="welcome-message">
              <div className="welcome-icon">
                <i className="fas fa-robot"></i>
              </div>
              <h2>Welcome to Kira Copilot!</h2>
              <p>Your intelligent ITSM assistant for FCMB ServiceDesk</p>
              <div className="welcome-features">
                <div className="welcome-feature">
                  <i className="fas fa-search"></i>
                  <span>Search tickets</span>
                </div>
                <div className="welcome-feature">
                  <i className="fas fa-chart-bar"></i>
                  <span>View analytics</span>
                </div>
                <div className="welcome-feature">
                  <i className="fas fa-users"></i>
                  <span>Track workload</span>
                </div>
              </div>
            </div>
          ) : (
            messages.map((msg, index) => (
              <div key={index} className={`message ${msg.type}`}>
                <div className="message-avatar">
                  {msg.type === 'user' ? (
                    user ? getUserInitials(user.name) : 'U'
                  ) : (
                    'K'
                  )}
                </div>
                <div className="message-content">
                  <div
                    className="message-text"
                    dangerouslySetInnerHTML={{ __html: formatMessage(msg.content) }}
                  />
                  {msg.timestamp && (
                    <div className="message-time">
                      {format(new Date(msg.timestamp), 'h:mm a')}
                    </div>
                  )}
                  {msg.charts && msg.charts.length > 0 && (
                    <div className="message-charts">
                      {msg.charts.map((chart, chartIndex) => (
                        <div key={chartIndex}>{renderChart(chart)}</div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            ))
          )}

          {isTyping && (
            <div className="message ai typing-indicator">
              <div className="message-avatar">K</div>
              <div className="message-content">
                <div className="typing-dots">
                  <span className="typing-dot"></span>
                  <span className="typing-dot"></span>
                  <span className="typing-dot"></span>
                </div>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <div className="chat-input-area">
          <div className="input-container">
            <textarea
              ref={inputRef}
              className="chat-input"
              placeholder="Ask me anything about your tickets..."
              value={inputMessage}
              onChange={(e) => setInputMessage(e.target.value)}
              onKeyPress={handleKeyPress}
              rows={1}
            />
            <button
              className="send-btn"
              onClick={sendMessage}
              disabled={!inputMessage.trim() || isTyping}
            >
              <i className="fas fa-paper-plane"></i>
            </button>
          </div>

        </div>
      </div>
    </div>
  )
}

export default Chat
