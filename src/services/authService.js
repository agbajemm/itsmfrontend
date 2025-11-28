import { msalInstance, loginRequest } from '../config/authConfig'

class AuthService {
  constructor() {
    this.TOKEN_KEY = 'fcmb_access_token'
    this.USER_KEY = 'fcmb_user_info'
  }

  // Initialize MSAL
  async initialize() {
    await msalInstance.initialize()
  }

  // Microsoft Entra login with popup
  async loginWithPopup() {
    try {
      await this.initialize()
      const response = await msalInstance.loginPopup(loginRequest)
      
      if (response && response.account) {
        const token = response.accessToken
        const user = {
          name: response.account.name,
          email: response.account.username,
          id: response.account.homeAccountId,
        }

        this.setToken(token)
        this.setUser(user)

        return { success: true, user }
      }
    } catch (error) {
      console.error('Login failed:', error)
      throw error
    }
  }

  // Microsoft Entra login with redirect
  async loginWithRedirect() {
    try {
      await this.initialize()
      await msalInstance.loginRedirect(loginRequest)
    } catch (error) {
      console.error('Login redirect failed:', error)
      throw error
    }
  }

  // Handle redirect response
  async handleRedirectResponse() {
    try {
      await this.initialize()
      const response = await msalInstance.handleRedirectPromise()
      
      if (response && response.account) {
        const token = response.accessToken
        const user = {
          name: response.account.name,
          email: response.account.username,
          id: response.account.homeAccountId,
        }

        this.setToken(token)
        this.setUser(user)

        return { success: true, user }
      }

      return null
    } catch (error) {
      console.error('Handle redirect failed:', error)
      throw error
    }
  }

  // Get current account from MSAL
  getCurrentAccount() {
    const accounts = msalInstance.getAllAccounts()
    return accounts.length > 0 ? accounts[0] : null
  }

  // Silent token acquisition
  async acquireTokenSilent() {
    try {
      const account = this.getCurrentAccount()
      if (!account) return null

      const response = await msalInstance.acquireTokenSilent({
        ...loginRequest,
        account: account,
      })

      if (response && response.accessToken) {
        this.setToken(response.accessToken)
        return response.accessToken
      }

      return null
    } catch (error) {
      console.error('Silent token acquisition failed:', error)
      // If silent acquisition fails, try interactive login
      return null
    }
  }

  setToken(token) {
    localStorage.setItem(this.TOKEN_KEY, token)
  }

  getToken() {
    return localStorage.getItem(this.TOKEN_KEY)
  }

  setUser(user) {
    localStorage.setItem(this.USER_KEY, JSON.stringify(user))
  }

  getUser() {
    const user = localStorage.getItem(this.USER_KEY)
    if (user) return JSON.parse(user)

    // Try to get from MSAL
    const account = this.getCurrentAccount()
    if (account) {
      return {
        name: account.name,
        email: account.username,
        id: account.homeAccountId,
      }
    }

    return null
  }

  isAuthenticated() {
    const hasToken = !!this.getToken()
    const hasAccount = !!this.getCurrentAccount()
    return hasToken || hasAccount
  }

  async logout() {
    localStorage.removeItem(this.TOKEN_KEY)
    localStorage.removeItem(this.USER_KEY)
    
    try {
      await this.initialize()
      const account = this.getCurrentAccount()
      if (account) {
        await msalInstance.logoutPopup({ account })
      }
    } catch (error) {
      console.error('Logout failed:', error)
    }
  }

  getAuthHeader() {
    const token = this.getToken()
    return token ? { Authorization: `Bearer ${token}` } : {}
  }
}

export default new AuthService()
