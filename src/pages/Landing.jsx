import React, { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import authService from '../services/authService'
import './Landing.css'

const Landing = () => {
  const navigate = useNavigate()
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    // Check if user is already authenticated
    if (authService.isAuthenticated()) {
      navigate('/chat')
    }
  }, [navigate])

  const handleLogin = async () => {
    setIsLoading(true)
    
    try {
      // Check if environment variables are set
      const clientId = import.meta.env.VITE_ENTRA_CLIENT_ID
      const tenantId = import.meta.env.VITE_ENTRA_TENANT_ID
      
      if (!clientId || !tenantId || clientId === 'your_client_id_here' || tenantId === 'your_tenant_id_here') {
        alert('Please configure your Microsoft Entra credentials in the .env file')
        setIsLoading(false)
        return
      }
      
      // Microsoft Entra login with REDIRECT (more reliable, avoids CORS/popup issues)
      await authService.loginWithRedirect()
      // Note: redirect will navigate away from this page
    } catch (error) {
      console.error('Login error:', error)
      
      // Show specific error messages
      let errorMessage = 'Login failed. Please try again.'
      
      if (error.message) {
        errorMessage = `Login failed: ${error.message}`
      }
      
      alert(errorMessage)
      setIsLoading(false)
    }
  }

  return (
    <div className="landing-body">
      <div className="container">
        <div className="left-panel">
          <div className="fcmb-logo">FCMB</div>
          <h1>ITSM AI Assistant</h1>
          <p>
            Intelligent Service Desk Management powered by AI. Get instant insights to tickets, and workload analysis.
          </p>

          <ul className="features">
            <li>
              <i className="fas fa-robot"></i> AI-Powered Support
            </li>
            <li>
              <i className="fas fa-chart-line"></i> Workload Analytics
            </li>
            <li>
              <i className="fas fa-clock"></i> Real-time Updates
            </li>
            <li>
              <i className="fas fa-shield-alt"></i> Secure Access
            </li>
          </ul>

          <div className="stats">
            <div className="stat">
              <div className="stat-number">24/7</div>
              <div className="stat-label">Available</div>
            </div>
          </div>
        </div>

        <div className="right-panel">
          <div className="login-box">
            <h2>Welcome Back</h2>
            <p>Sign in with your Microsoft account to access the AI assistant</p>

            <button 
              onClick={handleLogin}
              className="login-btn"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <i className="fas fa-spinner fa-spin"></i>
                  Connecting...
                </>
              ) : (
                <>
                  <i className="fab fa-microsoft"></i>
                  Sign in with Microsoft
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default Landing
