import { PublicClientApplication, LogLevel } from '@azure/msal-browser'

// Dynamically determine redirect URI based on current origin
const getRedirectUri = () => {
  // If environment variable is set, use it
  if (import.meta.env.VITE_ENTRA_REDIRECT_URI) {
    return import.meta.env.VITE_ENTRA_REDIRECT_URI
  }
  // Otherwise, use current origin + auth callback path
  return `${window.location.origin}/auth/callback`
}

// MSAL configuration for Microsoft Entra (Azure AD)
export const msalConfig = {
  auth: {
    clientId: import.meta.env.VITE_ENTRA_CLIENT_ID || '',
    authority: `https://login.microsoftonline.com/${import.meta.env.VITE_ENTRA_TENANT_ID || 'common'}`,
    redirectUri: getRedirectUri(),
    navigateToLoginRequestUrl: false,
  },
  cache: {
    cacheLocation: 'localStorage',
    storeAuthStateInCookie: true, // Set to true to help with CORS
  },
  system: {
    loggerOptions: {
      loggerCallback: (level, message, containsPii) => {
        if (containsPii) return
        switch (level) {
          case LogLevel.Error:
            console.error(message)
            return
          case LogLevel.Warning:
            console.warn(message)
            return
          default:
            return
        }
      },
    },
    allowNativeBroker: false,
    windowHashTimeout: 60000,
    iframeHashTimeout: 6000,
    loadFrameTimeout: 0,
  },
}

// Create MSAL instance
export const msalInstance = new PublicClientApplication(msalConfig)

// Login request scopes
export const loginRequest = {
  scopes: ['User.Read', 'openid', 'profile', 'email'],
  prompt: 'select_account', // Force account selection
}
