import apiClient from './apiClient'
import authService from './authService'

class ChatService {
  async getConversations() {
    // Fetch chat history from API for the current user
    try {
      const user = authService.getUser()
      if (!user?.id) {
        // Fallback to local storage if no user ID
        const stored = localStorage.getItem('fcmb_conversations')
        return stored ? JSON.parse(stored) : []
      }

      const response = await apiClient.get(`/Main/chat-history/${user.id}`)
      
      // Transform API response to match our conversation format
      if (response.data && Array.isArray(response.data)) {
        const conversations = response.data.map(chat => ({
          id: chat.sessionId || chat.id || `chat_${Date.now()}`,
          sessionId: chat.sessionId,
          title: chat.title || chat.firstMessage || 'New Conversation',
          preview: chat.preview || chat.lastMessage || '',
          messages: chat.messages || [],
          created_at: chat.createdAt || chat.created_at || new Date().toISOString(),
          updated_at: chat.updatedAt || chat.updated_at || new Date().toISOString(),
        }))
        
        // Merge with local conversations (in case some aren't synced)
        const stored = localStorage.getItem('fcmb_conversations')
        const localConvos = stored ? JSON.parse(stored) : []
        
        // Combine and deduplicate by sessionId
        const combined = [...conversations]
        localConvos.forEach(local => {
          if (!combined.find(c => c.sessionId === local.sessionId)) {
            combined.push(local)
          }
        })
        
        // Sort by updated_at
        combined.sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at))
        
        return combined
      }
      
      // Fallback to local storage
      const stored = localStorage.getItem('fcmb_conversations')
      return stored ? JSON.parse(stored) : []
    } catch (error) {
      console.error('Failed to fetch chat history from API:', error)
      // Fallback to local storage
      const stored = localStorage.getItem('fcmb_conversations')
      return stored ? JSON.parse(stored) : []
    }
  }

  async getConversation(conversationId) {
    const conversations = await this.getConversations()
    const conv = conversations.find(c => c.id === conversationId || c.sessionId === conversationId)
    return conv || { id: conversationId, messages: [], sessionId: null }
  }

  async sendMessage(conversationId, message) {
    try {
      // Get user email from auth service
      const user = authService.getUser()
      const userEmail = user?.email || 'unknown@fcmb.com'

      // Get sessionId from existing conversation or null for new conversations
      const conversation = await this.getConversation(conversationId)
      const sessionId = conversation.sessionId || null

      const response = await apiClient.post('/Main/natural-query', {
        query: message,
        userEmail: userEmail,
        sessionId: sessionId,
      })
      
      // Extract the actual data from the axios response
      const responseData = response.data
      
      // Log for debugging
      console.log('API Response Data:', responseData)
      
      // Parse and generate charts from response data
      const charts = this.generateChartsFromResponse(responseData, message)
      
      // Get the sessionId from response (if API returns it)
      const newSessionId = responseData.sessionId || sessionId || `session_${Date.now()}`
      
      // Build the message content: extract conversationalResponse properly
      // Handle different possible response structures
      let mainContent = ''
      
      if (typeof responseData === 'string') {
        // Response is already a string
        mainContent = responseData
      } else if (responseData.conversationalResponse) {
        // Standard response format
        mainContent = responseData.conversationalResponse
      } else if (responseData.response) {
        mainContent = responseData.response
      } else if (responseData.message) {
        mainContent = responseData.message
      } else if (responseData.data && responseData.data.conversationalResponse) {
        // Nested data structure
        mainContent = responseData.data.conversationalResponse
      } else {
        // Fallback: try to extract any text content, otherwise show a generic message
        const textFields = ['text', 'content', 'answer', 'reply']
        for (const field of textFields) {
          if (responseData[field]) {
            mainContent = responseData[field]
            break
          }
        }
        if (!mainContent) {
          mainContent = 'I received your message but could not parse the response properly.'
          console.warn('Could not extract message content from response:', responseData)
        }
      }
      
      // Normalize line endings and bullet characters for proper markdown rendering
      mainContent = mainContent
        .replace(/\r\n/g, '\n')  // Convert Windows line endings to Unix
        .replace(/\r/g, '\n')    // Convert old Mac line endings to Unix
        .replace(/•/g, '- ')     // Convert bullet character to markdown list

      // If excelFile.url is present, append the full download link
      if (responseData.excelFile && responseData.excelFile.url) {
        const apiBase = import.meta.env.VITE_API_BASE_URL || 'https://sathinnovation-b4e2ehf0g3djg9ej.canadacentral-01.azurewebsites.net/api'
        // Remove trailing slash if present
        const base = apiBase.replace(/\/$/, '')
          let fileUrl = responseData.excelFile.url
          // Remove any leading '/api' from fileUrl, and strip HTML tags (e.g. <em>)
          let cleanUrl = fileUrl.replace(/^\/api/, '')
          // Remove any HTML tags
          cleanUrl = cleanUrl.replace(/<[^>]*>/g, '')
          if (!cleanUrl.startsWith('/')) cleanUrl = '/' + cleanUrl
          // Just join base and cleanUrl
          const fullUrl = base + cleanUrl
          mainContent += `<br><br><a href="${fullUrl}" target="_blank" rel="noopener">Download Excel file</a>`
      }

      const result = {
        response: mainContent,
        conversation_id: conversationId,
        sessionId: newSessionId,
        charts: charts,
      }

      // Save to local storage
      await this.saveMessage(conversationId, message, result.response, result.charts, newSessionId)

      return result
    } catch (error) {
      console.error('Failed to send message:', error)
      throw error
    }
  }

  generateChartsFromResponse(data, query) {
    const charts = []
    const lowerQuery = query.toLowerCase()
    
    // Check if response has explicit charts data
    if (data.charts && Array.isArray(data.charts) && data.charts.length > 0) {
      return data.charts
    }

    // Auto-generate charts based on data structure
    if (data.data || data.result || data.statistics || data.report) {
      const dataToAnalyze = data.data || data.result || data.statistics || data.report

      // Handle array of objects (common for statistics)
      if (Array.isArray(dataToAnalyze) && dataToAnalyze.length > 0) {
        const firstItem = dataToAnalyze[0]
        const keys = Object.keys(firstItem)
        
        // Find potential label and value fields
        const labelField = keys.find(k => 
          k.toLowerCase().includes('name') || 
          k.toLowerCase().includes('label') ||
          k.toLowerCase().includes('category') ||
          k.toLowerCase().includes('status') ||
          k.toLowerCase().includes('agent') ||
          k.toLowerCase().includes('technician') ||
          k.toLowerCase().includes('priority')
        )
        
        const valueField = keys.find(k => 
          k.toLowerCase().includes('count') || 
          k.toLowerCase().includes('total') ||
          k.toLowerCase().includes('number') ||
          k.toLowerCase().includes('value') ||
          k.toLowerCase().includes('tickets')
        )

        if (labelField && valueField) {
          const labels = dataToAnalyze.map(item => String(item[labelField]))
          const values = dataToAnalyze.map(item => Number(item[valueField]) || 0)

          // Determine chart type based on query
          let chartType = 'bar'
          if (lowerQuery.includes('distribution') || lowerQuery.includes('breakdown')) {
            chartType = 'pie'
          } else if (lowerQuery.includes('trend') || lowerQuery.includes('over time')) {
            chartType = 'line'
          }

          charts.push({
            id: 'chart_' + Date.now(),
            type: chartType,
            title: this.generateChartTitle(query, labelField),
            subtitle: `Based on ${dataToAnalyze.length} records`,
            data: {
              labels: labels,
              values: values,
              backgroundColor: this.generateColors(labels.length)
            }
          })
        }
      }

      // Handle object with multiple numeric properties (summary statistics)
      else if (typeof dataToAnalyze === 'object' && !Array.isArray(dataToAnalyze)) {
        const numericEntries = Object.entries(dataToAnalyze).filter(([key, value]) => 
          typeof value === 'number' || !isNaN(Number(value))
        )

        if (numericEntries.length > 0) {
          const labels = numericEntries.map(([key]) => this.formatLabel(key))
          const values = numericEntries.map(([, value]) => Number(value))

          charts.push({
            id: 'chart_' + Date.now(),
            type: 'bar',
            title: this.generateChartTitle(query, 'Statistics'),
            subtitle: 'Summary Overview',
            data: {
              labels: labels,
              values: values,
              backgroundColor: this.generateColors(labels.length)
            }
          })
        }
      }
    }

    // Check for specific patterns in the response data
    if (data.agent_performance || data.agents) {
      const agentData = data.agent_performance || data.agents
      if (Array.isArray(agentData)) {
        charts.push(this.createAgentChart(agentData))
      }
    }

    if (data.ticket_status || data.status) {
      const statusData = data.ticket_status || data.status
      if (Array.isArray(statusData) || typeof statusData === 'object') {
        charts.push(this.createStatusChart(statusData))
      }
    }

    if (data.priority || data.priorities) {
      const priorityData = data.priority || data.priorities
      if (Array.isArray(priorityData) || typeof priorityData === 'object') {
        charts.push(this.createPriorityChart(priorityData))
      }
    }

    return charts
  }

  generateChartTitle(query, dataField) {
    if (query.toLowerCase().includes('agent')) return 'Agent Performance'
    if (query.toLowerCase().includes('status')) return 'Ticket Status Distribution'
    if (query.toLowerCase().includes('priority')) return 'Priority Distribution'
    if (query.toLowerCase().includes('workload')) return 'Workload Analysis'
    if (query.toLowerCase().includes('trend')) return 'Trend Analysis'
    return `${dataField} Overview`
  }

  formatLabel(key) {
    // Convert camelCase or snake_case to Title Case
    return key
      .replace(/([A-Z])/g, ' $1')
      .replace(/_/g, ' ')
      .split(' ')
      .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ')
      .trim()
  }

  generateColors(count) {
    const baseColors = [
      '#642192', '#e74c3c', '#27ae60', '#f39c12', '#3498db',
      '#9b59b6', '#1abc9c', '#e67e22', '#34495e', '#16a085'
    ]
    
    const colors = []
    for (let i = 0; i < count; i++) {
      colors.push(baseColors[i % baseColors.length])
    }
    return colors
  }

  createAgentChart(agentData) {
    const labels = agentData.map(a => a.name || a.agent || a.technician || 'Unknown')
    const values = agentData.map(a => a.tickets || a.count || a.total || 0)
    
    return {
      id: 'agent_chart_' + Date.now(),
      type: 'bar',
      title: 'Agent Performance',
      subtitle: 'Tickets per agent',
      data: {
        labels: labels,
        values: values,
        backgroundColor: this.generateColors(labels.length)
      }
    }
  }

  createStatusChart(statusData) {
    let labels, values
    
    if (Array.isArray(statusData)) {
      labels = statusData.map(s => s.status || s.name || 'Unknown')
      values = statusData.map(s => s.count || s.total || 0)
    } else {
      labels = Object.keys(statusData)
      values = Object.values(statusData).map(v => Number(v) || 0)
    }
    
    return {
      id: 'status_chart_' + Date.now(),
      type: 'pie',
      title: 'Ticket Status Distribution',
      subtitle: 'Current status breakdown',
      data: {
        labels: labels,
        values: values,
        backgroundColor: this.generateColors(labels.length)
      }
    }
  }

  createPriorityChart(priorityData) {
    let labels, values
    
    if (Array.isArray(priorityData)) {
      labels = priorityData.map(p => p.priority || p.name || 'Unknown')
      values = priorityData.map(p => p.count || p.total || 0)
    } else {
      labels = Object.keys(priorityData)
      values = Object.values(priorityData).map(v => Number(v) || 0)
    }
    
    return {
      id: 'priority_chart_' + Date.now(),
      type: 'doughnut',
      title: 'Priority Distribution',
      subtitle: 'Tickets by priority level',
      data: {
        labels: labels,
        values: values,
        backgroundColor: this.generateColors(labels.length)
      }
    }
  }

  async saveMessage(conversationId, userMessage, aiResponse, charts, sessionId) {
    const conversations = await this.getConversations()
    let conv = conversations.find(c => c.id === conversationId)

    if (!conv) {
      conv = {
        id: conversationId,
        title: userMessage.substring(0, 50),
        preview: userMessage.substring(0, 100),
        messages: [],
        sessionId: sessionId,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }
      conversations.unshift(conv)
    } else {
      // Update sessionId for existing conversation
      conv.sessionId = sessionId
    }

    conv.messages.push(
      {
        type: 'user',
        content: userMessage,
        timestamp: new Date().toISOString(),
      },
      {
        type: 'ai',
        content: aiResponse,
        timestamp: new Date().toISOString(),
        charts: charts || [],
      }
    )

    conv.updated_at = new Date().toISOString()
    conv.preview = userMessage.substring(0, 100)

    localStorage.setItem('fcmb_conversations', JSON.stringify(conversations))
  }

  async deleteConversation(conversationId) {
    const conversations = await this.getConversations()
    const filtered = conversations.filter(c => c.id !== conversationId)
    localStorage.setItem('fcmb_conversations', JSON.stringify(filtered))
    return { success: true }
  }

  async createConversation() {
    const newId = 'conv_' + Date.now()
    return { id: newId, messages: [] }
  }
}

export default new ChatService()
